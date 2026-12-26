'use client';

import { useState, type FormEvent } from 'react';
import { MessageBubble, type Message } from '@/components/message';
import { readSse } from '@/lib/http/sse';
import type { Source } from '@/lib/rag/retriever';

type TokenEvent = { token: string };
type FinalEvent = { sources?: Source[] };
type ErrorEvent = { error?: string };

export function Chat({ token }: { token: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);

  function patchLast(patch: (message: Message) => Message) {
    setMessages((prev) => {
      if (!prev.length || prev[prev.length - 1].role !== 'assistant') return prev;
      const next = [...prev];
      next[next.length - 1] = patch(next[next.length - 1]);
      return next;
    });
  }

  async function ask(event: FormEvent) {
    event.preventDefault();
    const text = question.trim();
    if (!text || busy) return;
    setQuestion('');
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: text },
      { role: 'assistant', content: '', sources: [], streaming: true },
    ]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ question: text }),
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as ErrorEvent;
        throw new Error(data.error ?? 'Chat request failed.');
      }
      await readSse<TokenEvent | FinalEvent | ErrorEvent>(res, (type, data) => {
        if (type === 'token') {
          patchLast((message) => ({ ...message, content: message.content + (data as TokenEvent).token }));
        } else if (type === 'final') {
          patchLast((message) => ({ ...message, sources: (data as FinalEvent).sources ?? [], streaming: false }));
        } else if (type === 'error') {
          throw new Error((data as ErrorEvent).error ?? 'Chat stream failed.');
        }
      });
      patchLast((message) => ({ ...message, streaming: false }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Chat request failed.';
      patchLast((last) => ({
        ...last,
        content: last.content ? `${last.content}\n\n${message}` : message,
        streaming: false,
      }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat">
      <div className="messages" aria-live="polite">
        {messages.length === 0 && (
          <p className="empty">Upload a pdf, then ask a question about the documents.</p>
        )}
        {messages.map((message, index) => (
          <MessageBubble key={index} message={message} />
        ))}
      </div>

      <form onSubmit={ask} aria-busy={busy}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about the documents"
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
