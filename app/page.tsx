import { Chat } from '@/components/chat';
import { Upload } from '@/components/upload';

export default function Home() {
  return (
    <main>
      <header>
        <p className="eyebrow">Day 1 · Document Q&amp;A</p>
        <h1>Context-Aware Enterprise Coding Agent</h1>
        <p>Upload a company pdf, ask a question, and get an answer that cites the page it came from.</p>
      </header>

      <section>
        <h2>1. Add a document</h2>
        <Upload />
      </section>

      <section>
        <h2>2. Ask the documents</h2>
        <Chat />
      </section>
    </main>
  );
}
