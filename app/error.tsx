'use client';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="fatal" role="alert">
      <h1>Something went wrong</h1>
      <p>{error.message || 'The page failed to load.'}</p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
