import type { Source } from '@/lib/rag/retriever';

export type Message = {
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  streaming?: boolean;
  code?: string;
  activity?: string;
};

export function MessageBubble({ message }: { message: Message }) {
  return (
    <div className={`bubble ${message.role}`}>
      {message.streaming && !message.content ? (
        <p className="loading" role="status">
          <span className="spinner" aria-hidden="true" />
          Answering...
        </p>
      ) : (
        <p>{message.content}</p>
      )}
      {message.code && <pre className="my-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-white"><code>{message.code}</code></pre>}
      {message.activity && <div className="mt-2 text-xs text-slate-600">{message.activity}</div>}
      {message.streaming && message.content && <span className="spinner" aria-hidden="true" />}
      {!message.streaming && message.sources && message.sources.length > 0 && (
        <ul className="sources" aria-label="Retrieved pages">
          <li>Retrieved pages</li>
          {message.sources.map((source) => (
            <li key={`${source.documentId}-${source.page}`}>
              {source.documentName} · p. {source.page}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
