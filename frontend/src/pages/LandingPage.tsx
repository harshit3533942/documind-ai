import type { ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { TryDemoButton } from "../components/TryDemoButton";

const GITHUB = "https://github.com/harshit3533942/documind-ai";

// ------------------------------------------------------------------ icons (inline SVG, 24x24 outline)
function Icon({ children, className = "h-5 w-5" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"
      strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}
const icons = {
  upload: <Icon><path d="M12 16V4m0 0-4 4m4-4 4 4" /><path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></Icon>,
  chat: <Icon><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" /></Icon>,
  check: <Icon><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="9" /></Icon>,
  page: <Icon><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h4" /></Icon>,
  split: <Icon><path d="M4 6h16M4 12h7M15 12h5M4 18h16" /></Icon>,
  search: <Icon><circle cx="11" cy="11" r="6" /><path d="m20 20-4.3-4.3" /></Icon>,
  lock: <Icon><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icon>,
  bolt: <Icon><path d="M13 3 5 13h6l-1 8 8-10h-6z" /></Icon>,
  history: <Icon><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></Icon>,
  tick: <Icon className="h-4 w-4"><path d="m5 12 4 4 10-10" /></Icon>,
};

const STEPS = [
  { icon: icons.upload, title: "Upload", text: "PDF, Word, text or Markdown. Scanned pages are read with OCR and indexed in the background." },
  { icon: icons.chat, title: "Ask", text: "Ask in plain language. Follow-up questions keep the context of the conversation." },
  { icon: icons.check, title: "Verify", text: "Every fact carries a citation that opens the exact page of your file." },
];

const FEATURES = [
  { icon: icons.page, title: "Exact page citations", text: "Answers cite [1], [2]… and open the cited page in the built-in PDF viewer." },
  { icon: icons.split, title: "Facts vs. explanation", text: "What your document says is kept apart from the AI's own explanation - clearly labelled." },
  { icon: icons.search, title: "Hybrid search", text: "Vector search plus keyword search, fused and re-ranked by a cross-encoder." },
  { icon: icons.lock, title: "Private by design", text: "Every query is filtered by owner. Nobody else can search or read your files." },
  { icon: icons.bolt, title: "Fast answers", text: "Answers stream word by word; repeated and paraphrased questions come from a cache." },
  { icon: icons.history, title: "Your history", text: "Search, rename and export conversations as Markdown or JSON." },
];

const STATS = [
  { value: "506", label: "automated tests" },
  { value: "99%", label: "code coverage" },
  { value: "~40 ms", label: "cached answers" },
  { value: "4 formats", label: "PDF, Word, text, Markdown + OCR" },
];

const STACK = ["FastAPI", "PostgreSQL + pgvector", "Celery + Redis", "Sentence Transformers", "Gemini", "React + TypeScript", "Docker + Caddy", "Google Cloud"];

// ------------------------------------------------------------------ product preview (static, matches the real chat UI)
function Cite({ n }: { n: number }) {
  return <span className="ml-0.5 rounded border border-brand-300 bg-brand-50 px-1 text-[10px] font-semibold text-brand-800">{n}</span>;
}

function AnswerPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-3xl bg-gradient-to-br from-brand-100 via-white to-brand-50" aria-hidden="true" />
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xl shadow-brand-100/60">
        <div className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-200" /><span className="h-2.5 w-2.5 rounded-full bg-slate-200" /><span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
          <span className="ml-3 text-xs text-ink-soft">DocuMind AI · Ask AI</span>
        </div>
        <div className="space-y-3 p-4 text-[13px] leading-relaxed sm:p-5">
          <div className="flex justify-end">
            <span className="rounded-2xl rounded-br-sm border border-brand-200 bg-brand-50 px-3 py-1.5 text-ink">What is a tuple in Python?</span>
          </div>
          <div className="rounded-2xl rounded-bl-sm border border-slate-200 p-3">
            <p className="font-semibold text-ink">From your documents</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted">
              <li>A tuple is ordered and immutable <Cite n={1} /></li>
              <li>A one-item tuple needs a trailing comma: <code className="rounded bg-slate-100 px-1 text-ink">("ECE",)</code> <Cite n={1} /></li>
            </ul>
            <p className="mt-2.5 font-semibold text-ink">Explanation <span className="font-normal text-ink-soft">(outside the PDF)</span></p>
            <p className="mt-1 text-ink-muted">Think of a tuple as a read-only list - perfect for fixed data such as coordinates.</p>
            <pre className="mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11.5px] text-ink">point = (26.0, 85.0){"\n"}point[0] = 1  # TypeError</pre>
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 border-l-brand-600 border-l-[3px] bg-page px-2.5 py-1.5">
              <span className="rounded border border-brand-300 bg-white px-1.5 text-[10px] font-semibold text-brand-800">1</span>
              <span className="truncate font-medium text-ink">Python_Notes.pdf</span>
              <span className="text-ink-soft">· p. 10</span>
              <span className="ml-auto rounded-md border border-brand-300 px-2 py-0.5 text-[11px] font-medium text-brand-800">View page</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ page
export function LandingPage() {
  const { user } = useAuth();
  if (user) return <Navigate to={user.is_demo ? "/upload" : "/"} replace />;

  const primary = "inline-flex items-center justify-center rounded-lg border border-brand-600 bg-brand-50 px-5 py-2 text-sm font-semibold text-brand-800 transition hover:bg-brand-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";

  return (
    <div className="min-h-screen bg-white text-ink">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 font-semibold">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            DocuMind <span className="text-brand-600">AI</span>
          </span>
          <nav className="hidden items-center gap-1 text-sm md:flex" aria-label="Sections">
            <a href="#how" className="rounded-lg px-3 py-1.5 text-ink-muted hover:bg-slate-100 hover:text-ink">How it works</a>
            <a href="#features" className="rounded-lg px-3 py-1.5 text-ink-muted hover:bg-slate-100 hover:text-ink">Features</a>
            <a href={GITHUB} className="rounded-lg px-3 py-1.5 text-ink-muted hover:bg-slate-100 hover:text-ink">GitHub</a>
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <Link to="/login" className="rounded-lg px-3 py-1.5 font-medium text-ink-muted hover:bg-slate-100 hover:text-ink">Log in</Link>
            <Link to="/register" className="rounded-lg border border-brand-600 bg-brand-50 px-3.5 py-1.5 font-semibold text-brand-800 hover:bg-brand-100">Sign up free</Link>
          </div>
        </div>
      </header>

      <main>
        {/* hero */}
        <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-brand-50 via-white to-white">
          <div className="absolute inset-0 -z-0 bg-[radial-gradient(circle_at_1px_1px,#DCE7FE_1px,transparent_0)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:py-20">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-800 shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> Retrieval-augmented answers with page citations
              </span>
              <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">
                Ask your documents.{" "}
                <span className="relative whitespace-nowrap text-brand-700">
                  Check every answer.
                  <svg className="absolute -bottom-1.5 left-0 h-2 w-full text-brand-300" viewBox="0 0 200 8" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M2 6c50-5 146-5 196 0" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted">
                DocuMind AI reads your PDFs and notes, answers in plain language, and links every fact to the
                exact page - then explains the topic in simple words.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link to="/register" className={primary}>Create a free account</Link>
                <TryDemoButton className="sm:w-56" label="Try the demo - no sign-up" />
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-muted">
                {["No credit card", "Demo saves nothing", "Your files stay private"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5"><span className="text-brand-600">{icons.tick}</span>{t}</li>
                ))}
              </ul>
            </div>
            <AnswerPreview />
          </div>
        </section>

        {/* stats */}
        <section aria-label="Project in numbers" className="border-b border-slate-200 bg-white">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 divide-slate-200 px-4 sm:px-6 md:grid-cols-4 md:divide-x">
            {STATS.map((s) => (
              <div key={s.label} className="px-4 py-7 text-center">
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-2xl font-bold text-ink">{s.value}</dd>
                <dd className="mt-0.5 text-sm text-ink-muted">{s.label}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* how it works */}
        <section id="how" className="scroll-mt-16 bg-page">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <p className="text-center text-sm font-semibold uppercase tracking-wider text-brand-700">How it works</p>
            <h2 className="mt-2 text-center text-3xl font-bold tracking-tight">From a file to a verified answer in three steps</h2>
            <div className="relative mt-12">
            <div className="absolute left-[16%] right-[16%] top-7 hidden border-t-2 border-dashed border-brand-200 md:block" aria-hidden="true" />
            <ol className="relative grid gap-6 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-200 bg-brand-50 text-brand-700">{s.icon}</span>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-ink-soft">Step {i + 1}</p>
                  <h3 className="mt-1 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.text}</p>
                </li>
              ))}
            </ol>
            </div>
          </div>
        </section>

        {/* features */}
        <section id="features" className="scroll-mt-16 border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <p className="text-center text-sm font-semibold uppercase tracking-wider text-brand-700">Features</p>
            <h2 className="mt-2 text-center text-3xl font-bold tracking-tight">Built for answers you can trust</h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-ink-muted">
              Retrieval, citations and access control are designed so an answer never claims more than your documents say.
            </p>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="group rounded-2xl border border-slate-200 p-6 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md hover:shadow-brand-100/60">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-200 bg-brand-50 text-brand-700">{f.icon}</span>
                  <h3 className="mt-4 font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* call to action */}
        <section className="bg-page">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <div className="flex flex-col items-center gap-6 rounded-3xl border border-brand-200 bg-brand-50 px-6 py-10 text-center md:flex-row md:text-left">
              <div className="flex-1">
                <h2 className="text-2xl font-bold tracking-tight">Try it on your own PDF - nothing is saved</h2>
                <p className="mt-2 text-ink-muted">The demo starts empty and is not linked to any account. What you upload is deleted when you log out or close the tab.</p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <TryDemoButton className="sm:w-48" label="Try the demo" />
                <Link to="/register" className={primary}>Create an account</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <span className="flex items-center gap-2 font-semibold">
              <img src="/favicon.svg" alt="" className="h-6 w-6" />
              DocuMind <span className="text-brand-600">AI</span>
            </span>
            <p className="mt-3 max-w-sm text-sm text-ink-muted">Retrieval-augmented question answering over your own documents, with exact page citations.</p>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {STACK.map((t) => (
                <li key={t} className="rounded-full border border-slate-200 bg-page px-2.5 py-0.5 text-xs text-ink-muted">{t}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Product</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li><a href="#how" className="hover:text-ink">How it works</a></li>
              <li><a href="#features" className="hover:text-ink">Features</a></li>
              <li><Link to="/register" className="hover:text-ink">Create an account</Link></li>
              <li><Link to="/login" className="hover:text-ink">Log in</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Project</h3>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li><a href={GITHUB} className="hover:text-ink">Source code</a></li>
              <li><a href={`${GITHUB}/blob/main/docs/architecture.md`} className="hover:text-ink">Architecture</a></li>
              <li><a href={`${GITHUB}/blob/main/docs/rag-pipeline.md`} className="hover:text-ink">RAG pipeline</a></li>
              <li><a href={`${GITHUB}/blob/main/docs/security.md`} className="hover:text-ink">Security</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-200 py-4 text-center text-xs text-ink-soft">DocuMind AI · built with FastAPI, pgvector and React</div>
      </footer>
    </div>
  );
}
