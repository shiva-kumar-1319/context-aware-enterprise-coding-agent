'use client';

import { useState, type FormEvent } from 'react';
import { Thinking } from '@/components/thinking';
import type { AgentIteration, AgentResponse, AgentSource } from '@/lib/agent/types';

type Message = { role: 'user' | 'assistant'; content: string; sources?: AgentSource[]; code?: string; rounds?: AgentIteration[] };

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
      const res = await fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      });
      const data = (await res.json()) as AgentResponse;
      if (!res.ok) throw new Error(data.error ?? 'Agent request failed.');
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.answer ?? '', sources: data.sources ?? [], code: data.code, rounds: data.iterations ?? [] },
      ]);
    } catch (error) {
      const content = error instanceof Error ? error.message : 'Agent request failed.';
      setMessages((prev) => [...prev, { role: 'assistant', content }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat">
      <div className="messages">
        {messages.length === 0 && (
          <p className="empty">
            Upload a pdf, then ask a question or request code. Open Thinking to see the planner steps and tool use.
          </p>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`bubble ${message.role}`}>
            {message.rounds && <Thinking rounds={message.rounds} />}
            <p>{message.content}</p>
            {message.code && <pre className="code"><code>{message.code}</code></pre>}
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
          <div className="bubble assistant loading" role="status" aria-live="polite">
            <span className="spinner" aria-hidden="true" />
            <span>Planning and running tools…</span>
          </div>
        )}
      </div>

      <form onSubmit={ask} aria-busy={busy}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about the documents or request code"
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
