export default function Loading() {
  return (
    <main aria-busy="true">
      <p className="loading" role="status">
        <span className="spinner" aria-hidden="true" />
        Loading…
      </p>
    </main>
  );
}
