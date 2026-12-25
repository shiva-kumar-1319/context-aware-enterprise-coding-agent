import { Chat } from '@/components/chat';
import { Upload } from '@/components/upload';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-semibold text-slate-950">Context-Aware Enterprise Coding Agent</h1>
        <p className="mt-2 text-slate-600">Upload company PDFs and ask document-grounded questions.</p>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">1. Add a document</h2>
            <Upload />
          </section>
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500">2. Ask with the documents</h2>
            <Chat />
          </section>
        </div>
      </div>
    </main>
  );
}
