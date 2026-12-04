import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { TryDemoButton } from "../components/TryDemoButton";

const STEPS = [
  { title: "Upload", text: "PDF, Word, text or Markdown. Scanned PDFs are read with OCR." },
  { title: "Ask", text: "Ask in plain language - follow-up questions keep the context." },
  { title: "Verify", text: "Every fact links to the exact page, so you can check it in one click." },
];

const FEATURES = [
  { title: "Exact page citations", text: "Answers cite [1], [2]… and open the cited page of your file." },
  { title: "Facts vs. explanation", text: "What your document says is kept apart from the AI's own explanation." },
  { title: "Hybrid search", text: "Meaning-based vector search plus keyword search, re-ranked for relevance." },
  { title: "Private by design", text: "Every query is filtered by owner - nobody else can search your files." },
  { title: "Fast answers", text: "Answers stream word by word; repeated questions come from a cache." },
  { title: "Your history", text: "Search, rename and export conversations as Markdown or JSON." },
];

const STACK = ["FastAPI", "PostgreSQL + pgvector", "Celery + Redis", "Sentence Transformers", "React + TypeScript", "Docker + Caddy"];

export function LandingPage() {
  const { user } = useAuth();
  if (user) return <Navigate to={user.is_demo ? "/chat" : "/"} replace />;

  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 font-semibold">
            <img src="/favicon.svg" alt="" className="h-7 w-7" />
            DocuMind <span className="text-brand-600">AI</span>
          </span>
          <nav className="ml-auto flex items-center gap-2 text-sm">
            <Link to="/login" className="rounded-lg px-3 py-1.5 font-medium text-ink-muted hover:bg-slate-100 hover:text-ink">Log in</Link>
            <Link to="/register" className="rounded-lg border border-brand-600 bg-brand-50 px-3 py-1.5 font-medium text-brand-800 hover:bg-brand-100">Sign up free</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="bg-gradient-to-b from-brand-50 to-page">
          <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-24">
            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Ask your documents. Get answers you can check.</h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-ink-muted">
              DocuMind AI answers questions about your PDFs and notes, cites the exact page for every fact,
              and explains the topic in simple words.
            </p>
            <div className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row">
              <Link to="/register" className="flex-1 rounded-lg border border-brand-600 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-100">
                Create a free account
              </Link>
              <TryDemoButton className="flex-1" label="Try the demo - no sign-up" />
            </div>
            <p className="mt-3 text-xs text-ink-soft">The demo opens a temporary account with sample Python notes. It is deleted after 24 hours.</p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6" aria-labelledby="how">
          <h2 id="how" className="text-center text-2xl font-semibold">How it works</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800 ring-1 ring-brand-200">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-y border-slate-200 bg-white" aria-labelledby="features">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 id="features" className="text-center text-2xl font-semibold">Built for answers you can trust</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="rounded-xl border border-slate-200 p-5">
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm text-ink-muted">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 text-center sm:px-6" aria-labelledby="stack">
          <h2 id="stack" className="text-sm font-semibold uppercase tracking-wide text-ink-soft">Under the hood</h2>
          <ul className="mt-4 flex flex-wrap justify-center gap-2">
            {STACK.map((t) => (
              <li key={t} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-ink-muted">{t}</li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-sm text-ink-soft sm:px-6">
          <span>DocuMind AI - retrieval-augmented question answering with page citations.</span>
          <a href="https://github.com/harshit3533942/documind-ai" className="text-brand-700 underline-offset-2 hover:underline">Source code on GitHub</a>
        </div>
      </footer>
    </div>
  );
}
