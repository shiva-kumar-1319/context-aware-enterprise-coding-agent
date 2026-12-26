import { Workspace } from '@/components/workspace';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-10">
      <div className="mx-auto max-w-6xl">
        <h1 className="text-3xl font-semibold text-slate-950">Context-Aware Enterprise Coding Agent</h1>
        <p className="mt-2 text-slate-600">Sign in, upload company PDFs, and ask document-grounded questions.</p>
        <Workspace />
      </div>
    </main>
  );
}
