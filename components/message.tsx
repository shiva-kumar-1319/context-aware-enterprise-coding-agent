import type { Source } from '@/lib/rag/retriever';

export type Message = {
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  streaming?: boolean;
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
      {message.streaming && message.content && <span className="spinner" aria-hidden="true" />}
      {!message.streaming && message.sources && message.sources.length > 0 && (
        <ul className="sources">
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
