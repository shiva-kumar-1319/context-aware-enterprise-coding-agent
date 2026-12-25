import { Chat } from '@/components/chat';
import { ErrorBoundary } from '@/components/error-boundary';
import { Upload } from '@/components/upload';

export default function Home() {
  return (
    <main>
      <header>
        <p className="eyebrow">Day 2 · Planner-Executor Agent</p>
        <h1>Context-Aware Enterprise Coding Agent</h1>
        <p>
          Upload a company pdf, ask a question, or request code. A planner breaks down the work, an executor runs
          tools, and answers cite the page they came from.
        </p>
      </header>

      <section>
        <h2>1. Add a document</h2>
        <ErrorBoundary name="Upload">
          <Upload />
        </ErrorBoundary>
      </section>

      <section>
        <h2>2. Ask or build with the documents</h2>
        <ErrorBoundary name="Chat">
          <Chat />
        </ErrorBoundary>
      </section>
    </main>
  );
}
