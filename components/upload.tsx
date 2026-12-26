'use client';

import { useRef, useState, type DragEvent, type KeyboardEvent } from 'react';

type Status = { tone: 'ok' | 'error'; text: string };
type UploadResponse = { name?: string; pages?: number; chunks?: number; error?: string };

export function Upload({ token }: { token: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);

  async function upload(file?: File) {
    if (busy) return;
    if (file && file.size > 4 * 1024 * 1024) {
      setStatus({ tone: 'error', text: 'Choose a PDF of 4 MB or less.' });
      return;
    }
    if (file && file.type !== 'application/pdf') {
      setStatus({ tone: 'error', text: 'Only pdf files are supported.' });
      return;
    }

    setBusy(true);
    setStatus(null);
    try {
      if (!file) {
        const sample = await fetch('/orion-release-policy.pdf');
        if (!sample.ok) throw new Error('Could not load the example PDF.');
        file = new File([await sample.blob()], 'orion-release-policy.pdf', { type: 'application/pdf' });
      }
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const data = (await res.json()) as UploadResponse;
      if (!res.ok) throw new Error(data.error ?? 'Upload failed.');
      setStatus({ tone: 'ok', text: `${data.name} indexed: ${data.pages} pages, ${data.chunks} chunks.` });
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : 'Upload failed.' });
    } finally {
      setBusy(false);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void upload(file);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
  }

  return (
    <>
    <div
      className={`dropzone${dragging ? ' dragging' : ''}`}
      role="button"
      tabIndex={0}
      aria-disabled={busy}
      aria-busy={busy}
      onClick={() => !busy && inputRef.current?.click()}
      onKeyDown={onKeyDown}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = '';
        }}
      />
      <strong>
        {busy && <span className="spinner" aria-hidden="true" />}
        {busy ? 'Indexing pdf...' : 'Drop a pdf here, or click to browse'}
      </strong>
      <span>{(busy ? 'Extracting, chunking and embedding.' : 'It gets stored so chat can search it.') + ' Up to 4 MB.'}</span>
      {status && (
        <p className={`status ${status.tone}`} role={status.tone === 'error' ? 'alert' : 'status'}>
          {status.text}
        </p>
      )}
    </div>
    <div className="mt-5 rounded-xl bg-indigo-50 p-4 text-sm text-slate-700">
      <p className="font-semibold text-slate-900">Try a sample release policy</p>
      <p className="my-2">Add a fictional two-page PDF to your account, then ask “How many approvals does an Orion release need?”</p>
      <button type="button" disabled={busy || (status?.tone === 'ok' && status.text.startsWith('orion-release-policy.pdf'))}
        onClick={() => void upload()} className="rounded-lg bg-indigo-700 px-3 py-2 font-medium text-white disabled:opacity-50">
        Add sample PDF
      </button>
      <a href="/orion-release-policy.pdf" target="_blank" rel="noreferrer" className="ml-3 underline">Preview PDF</a>
    </div>
    </>
  );
}
