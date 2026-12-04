# Deployment

## Container architecture

```mermaid
flowchart LR
    U[Browser] -->|:8080| N[frontend<br/>nginx: React build + reverse proxy]
    N -->|/api, /health| A[api<br/>FastAPI / uvicorn]
    A --> P[(postgres<br/>PostgreSQL 16 + pgvector)]
    A --> R[(redis<br/>broker · cache · rate limits)]
    A -->|enqueue| R
    R -->|jobs| W[worker<br/>Celery: extract → chunk → embed]
    B[beat<br/>Celery beat: sweeper every 5 min] -->|re-enqueue stuck docs| R
    W --> P
    A ---|uploads_data volume| W
    M[migrate<br/>alembic upgrade head<br/>one-off] --> P
```

| Service | Image | Purpose | Health check | Restart |
|---|---|---|---|---|
| `postgres` | `pgvector/pgvector:pg16` | Relational data + vectors | `pg_isready` | unless-stopped |
| `redis` | `redis:7-alpine` (AOF on) | Celery broker, cache, rate limits | `redis-cli ping` | unless-stopped |
| `migrate` | `documind-backend` | `alembic upgrade head`, then exits | – | no |
| `api` | `documind-backend` | FastAPI (non-root, model baked in) | `GET /health/ready` (DB + Redis) | unless-stopped |
| `worker` | `documind-backend` | Celery document processing | `celery inspect ping` | unless-stopped |
| `beat` | `documind-backend` | Periodic sweeper for stuck documents | – | unless-stopped |
| `frontend` | `documind-frontend` | nginx: static React app + `/api` proxy | `wget /` | unless-stopped |

Start order is enforced with `depends_on` conditions:
`postgres, redis (healthy)` → `migrate (completed)` → `api, worker, beat` → `api (healthy)` → `frontend`.

Volumes: `postgres_data` (database), `redis_data` (queue persistence),
`uploads_data` (PDFs, shared by `api` and `worker`).

## Run locally with Docker

Prerequisites: Docker Desktop (4 GB RAM is enough with the defaults).

```powershell
copy .env.example .env      # then set JWT_SECRET_KEY (see below)
python -c "import secrets; print(secrets.token_urlsafe(64))"   # paste into JWT_SECRET_KEY
docker compose up -d --build
docker compose ps           # wait until api/frontend are "healthy"
```

Open **http://localhost:8080**, register, upload a PDF, ask questions.

Create an admin (for `/api/v1/admin/*`):

```powershell
docker compose exec api python -m scripts.create_admin --email admin@example.com --name "Admin"
```

Useful commands:

```powershell
docker compose logs -f api worker          # follow logs
docker compose exec postgres psql -U documind -d documind
docker compose up -d --build api worker    # redeploy after code changes
docker compose down                        # stop (data kept)
docker compose down -v                     # stop and DELETE all data
```

## Configuration

Set in `.env` (Compose reads it automatically). See `.env.example` for all options.

| Variable | Default | Notes |
|---|---|---|
| `JWT_SECRET_KEY` | **required** | ≥ 32 random characters |
| `POSTGRES_PASSWORD` | **none — required** | Random value (`python -c "import secrets; print(secrets.token_urlsafe(32))"`), also inside `DATABASE_URL` for local runs. docker-compose refuses to start without it; with `ENVIRONMENT=production` the app also refuses any password published in this repo (dev/CI) or a well-known default |
| `GRAFANA_ADMIN_PASSWORD` | **none — required** | Random value; Grafana keeps the first one in its volume, so to change it later run `docker compose exec grafana grafana cli admin reset-admin-password --password-from-stdin` |
| `ENVIRONMENT` | `development` | `production` enables startup safety checks and hides `/docs` |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | empty | Enable LLM answers; without a key, answers are extractive |
| `WORKER_CONCURRENCY` | `1` | Each worker process loads the model (~0.7 GB RAM) |
| `FRONTEND_PORT` | `8080` | Public port |
| `HSTS_ENABLED` | `false` | Set `true` only behind HTTPS |

## Image details

- **Backend:** `python:3.13-slim`, CPU-only PyTorch (avoids ~2 GB of CUDA libraries),
  embedding model downloaded **at build time** into `/models` (`HF_HUB_OFFLINE=1`
  at runtime → no network needed, identical model everywhere), runs as uid 10001,
  only `/app/storage` writable. One image for api / worker / beat / migrate.
- **Frontend:** multi-stage — Node 22 builds the bundle, the final image is
  nginx + static files only (no Node). nginx adds CSP and security headers,
  long-term caching for fingerprinted assets, SPA fallback, 25 MB upload limit,
  and forwards the client IP (`X-Forwarded-For`) for rate limiting.
- Postgres/Redis/API ports are bound to `127.0.0.1` — only nginx is public.

## Production checklist

1. `ENVIRONMENT=production`, strong `POSTGRES_PASSWORD` and `JWT_SECRET_KEY` (the app refuses to start otherwise).
2. TLS in front (load balancer, Caddy, Traefik or nginx with certificates), then `HSTS_ENABLED=true`.
3. Use managed PostgreSQL (with pgvector) and Redis, automated backups, and store uploads in object storage (S3/GCS) — `LocalStorage` has the same small interface an S3 class would implement.
4. Scale: more `api` replicas behind the load balancer (stateless: JWT + DB + Redis), more `worker` replicas for processing throughput; each process holds its own model copy.
5. Monitoring: `/health/ready` for the load balancer, `/api/v1/admin/metrics` for dashboards, ship logs (they contain request IDs, never personal data).
6. Run `bandit`, `pip-audit` and `npm audit` in CI before each release.

## Cloud options

| Option | How |
|---|---|
| Single VM (simplest) | Install Docker, copy the repo + `.env`, `docker compose up -d --build`, put Caddy in front for automatic HTTPS |
| Render / Railway / Fly.io | Deploy the backend image three times (api, worker, beat commands) + frontend image; use their managed PostgreSQL (pgvector enabled) and Redis |
| AWS | ECS Fargate services (api, worker, beat, frontend) · RDS PostgreSQL with pgvector · ElastiCache Redis · S3 for uploads · ALB with ACM certificate |

## Live deployment: Google Cloud VM

The public instance runs the same Docker Compose stack on one Compute Engine VM,
with Caddy in front for HTTPS (`docker-compose.prod.yml`).

```mermaid
flowchart LR
    U[Browser] -->|HTTPS 443| C[Caddy<br/>Let's Encrypt certificate]
    C --> N[nginx: React app + /api proxy]
    N --> A[api] & W[worker] & B[beat]
    A --> P[(PostgreSQL + pgvector)] & R[(Redis)]
    A -.-> G[[Gemini API<br/>OpenAI-compatible]]
    GH[GitHub main + CI] -.->|VM pulls every 5 min| VM((auto-deploy timer))
```

| Resource | Setting |
|---|---|
| VM | `e2-medium` (2 vCPU, 4 GB) **Spot**, Ubuntu 24.04, 30 GB disk, 4 GB swap file, no service account |
| Network | own VPC `documind-vpc`; firewall: TCP 80/443 from anywhere, TCP 22 only from Google's IAP range `35.235.240.0/20` |
| Address | static external IP; `SITE_DOMAIN=<ip-with-dashes>.sslip.io` (or your own domain) |
| Secrets | only in `~/documind-ai/.env` on the VM (`chmod 600`), never in git |

`.env` on the VM (generate each secret with `openssl rand -hex 32`):

```dotenv
COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml
ENVIRONMENT=production
SITE_DOMAIN=8-234-110-92.sslip.io
ACME_EMAIL=you@example.com
CORS_ORIGINS='["https://8-234-110-92.sslip.io"]'
FRONTEND_BASE_URL=https://8-234-110-92.sslip.io
HSTS_ENABLED=true
JWT_SECRET_KEY=…
POSTGRES_PASSWORD=…
GRAFANA_ADMIN_PASSWORD=…
# LLM (Gemini through its OpenAI-compatible endpoint)
OPENAI_API_KEY=…
OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
OPENAI_MODEL=gemini-flash-latest
```

Cost control: stop the VM when it is not needed (`Stop` in the console; the
containers start again by themselves on `Start`). A Spot VM can also be stopped
by Google at any time - just start it again.

### Automatic deployment (pull-based, CI-gated)

`scripts/deploy/auto_deploy.sh`, run every 5 minutes by a systemd timer on the VM:

1. `git fetch` - nothing new on `main` → done
2. **CI gate:** every GitHub check run on the new commit must have succeeded
   (still running → wait; failed → that commit is skipped and logged once)
3. fast-forward, `docker compose up -d --build` (volumes and `.env` are kept)
4. wait for `https://$SITE_DOMAIN/health/ready`; if it is not healthy within
   10 minutes → `git reset --hard` to the previous commit and rebuild (rollback)

Pull instead of push: GitHub needs no SSH key to the server and port 22 can stay
closed to the internet. Install once on the VM:

```bash
sudo usermod -aG docker "$USER"          # the timer runs docker without sudo (log out + in once)
sudo cp ~/documind-ai/scripts/deploy/documind-deploy@.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now "documind-deploy@$USER.timer"
systemctl list-timers 'documind-deploy*'           # next run
journalctl -u "documind-deploy@$USER" -f           # deploy log
```

Pause automatic deploys: `sudo systemctl stop "documind-deploy@$USER.timer"`.

### Real email (verification + password reset)

docker-compose defaults to Mailpit, which only *catches* mail. For real delivery add
SMTP settings to the VM's `.env` (port 587 + STARTTLS; Google Cloud blocks port 25).
Example with a Gmail account and an [app password](https://myaccount.google.com/apppasswords)
(needs 2-step verification):

```dotenv
EMAIL_BACKEND=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_STARTTLS=true
SMTP_USERNAME=you@gmail.com
SMTP_PASSWORD=<16-character app password>
EMAIL_FROM=DocuMind AI <you@gmail.com>
```

Any provider works the same way (Brevo, Resend, SendGrid, Amazon SES: their SMTP
host, port 587, an SMTP key). Then `docker compose up -d` and use "Send a new link".

### "Try the demo"

`DEMO_ENABLED` (on in docker-compose) shows a **Try the demo** button on the home
and login pages. A demo is a throw-away account for **one browser tab**:

- it starts **empty** - no sample data, no history - and, like every account, can
  only ever read what was uploaded in it, so it never sees anyone's documents;
- it is **not linked to any login**: the server returns only an access token
  (valid `DEMO_SESSION_MINUTES`, default 60) kept in the page's memory, and sets
  **no refresh cookie**, so it cannot affect, or be turned into, the browser's
  normal login session;
- it **ends** on log out, tab close or reload: the page calls `DELETE /auth/demo`
  and the account with its uploads, chunks, conversations and files is deleted
  at once. If that request never arrives, a Celery beat task (every 10 minutes)
  deletes demos whose session has expired.

Small quotas (`DEMO_QUOTA_*`) bound the LLM cost; starting a demo is limited to
10 per hour per IP. The uploaded file stays on the server only as long as the
demo (it must be stored to extract its text).
