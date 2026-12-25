'use client';

import { useState, type FormEvent } from 'react';

type Source = { documentId: string; documentName: string; page: number };
type Message = { role: 'user' | 'assistant'; content: string; sources?: Source[] };
type ChatResponse = { answer?: string; sources?: Source[]; error?: string };

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;

    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setQuestion('');
    setBusy(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      });
      const data = (await res.json()) as ChatResponse;
      if (!res.ok) throw new Error(data.error ?? 'Chat request failed.');
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer ?? '', sources: data.sources ?? [] },
      ]);
    } catch (error) {
      const content = error instanceof Error ? error.message : 'Chat request failed.';
      setMessages((prev) => [...prev, { role: 'assistant', content }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat">
      <div className="messages">
        {messages.length === 0 && (
          <p className="empty">Upload a pdf, then ask anything about it. Answers cite the page they came from.</p>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`bubble ${message.role}`}>
            <p>{message.content}</p>
            {message.sources && message.sources.length > 0 && (
              <ul className="sources">
                {message.sources.map((source) => (
                  <li key={`${source.documentId}-${source.page}`}>
                    {source.documentName} · p. {source.page}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
        {busy && (
          <div className="bubble assistant">
            <p>Searching the documents…</p>
          </div>
        )}
      </div>

      <form onSubmit={ask}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a question about your documents"
          aria-label="Question"
          maxLength={2000}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !question.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
