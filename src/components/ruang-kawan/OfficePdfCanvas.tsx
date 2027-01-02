'use client';

import { useEffect, useRef, useState } from 'react';

export type CanvasMark = { id: string; page: number; x: number; y: number; width: number; height: number; label: string; image?: string };
type Patch = Partial<Pick<CanvasMark, 'x' | 'y' | 'width' | 'height'>>;
type Gesture = { id: string; mode: 'move' | 'resize'; dx: number; dy: number };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Pratinjau satu halaman PDF dengan kotak tanda tangan yang bisa digeser dan diubah ukurannya. */
export default function OfficePdfCanvas({ bytes, page, marks, selected, onSelect, onChange, onPages }: {
  bytes: ArrayBuffer; page: number; marks: CanvasMark[]; selected?: string;
  onSelect?: (id: string) => void; onChange?: (id: string, patch: Patch) => void; onPages?: (count: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [ratio, setRatio] = useState(0.707);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let task: import('pdfjs-dist/legacy/build/pdf.mjs').PDFDocumentLoadingTask | undefined;
    setState('loading'); setError('');
    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
        task = pdfjs.getDocument({ data: bytes.slice(0) });
        const pdf = await task.promise;
        if (cancelled) return;
        onPages?.(pdf.numPages);
        const current = await pdf.getPage(clamp(page, 1, pdf.numPages));
        const viewport = current.getViewport({ scale: 1.6 });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        canvas.width = viewport.width; canvas.height = viewport.height;
        setRatio(viewport.width / viewport.height);
        await current.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
        if (!cancelled) setState('ready');
      } catch (cause) {
        if (cancelled) return;
        const message = cause instanceof Error ? cause.message : '';
        setError(/password|encrypt/i.test(message) ? 'PDF ini dilindungi kata sandi dan tidak dapat ditampilkan.' : 'Halaman PDF tidak dapat ditampilkan.');
        setState('error');
      }
    })();
    return () => { cancelled = true; void task?.destroy(); };
    // onPages sengaja tidak menjadi dependensi: hanya dipanggil saat dokumen atau halaman berganti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bytes, page]);

  function start(event: React.PointerEvent<HTMLElement>, mark: CanvasMark, mode: Gesture['mode']) {
    if (!onChange || !wrapRef.current) return;
    event.stopPropagation();
    const rect = wrapRef.current.getBoundingClientRect();
    gesture.current = { id: mark.id, mode, dx: event.clientX - rect.left - mark.x * rect.width, dy: event.clientY - rect.top - mark.y * rect.height };
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect?.(mark.id);
  }
  function move(event: React.PointerEvent<HTMLElement>, mark: CanvasMark) {
    const active = gesture.current;
    if (!active || active.id !== mark.id || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width, py = (event.clientY - rect.top) / rect.height;
    if (active.mode === 'move') onChange?.(mark.id, { x: clamp((event.clientX - rect.left - active.dx) / rect.width, 0, 1 - mark.width), y: clamp((event.clientY - rect.top - active.dy) / rect.height, 0, 1 - mark.height) });
    else onChange?.(mark.id, { width: clamp(px - mark.x, 0.05, 1 - mark.x), height: clamp(py - mark.y, 0.03, 1 - mark.y) });
  }
  function nudge(event: React.KeyboardEvent, mark: CanvasMark) {
    if (!onChange) return;
    const step = event.shiftKey ? 0.02 : 0.005;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const change = delta[event.key];
    if (!change) return;
    event.preventDefault();
    onChange(mark.id, { x: clamp(mark.x + change[0], 0, 1 - mark.width), y: clamp(mark.y + change[1], 0, 1 - mark.height) });
  }
  const end = () => { gesture.current = null; };

  return <>
    <div ref={wrapRef} className="kx-paper" data-state={state} style={{ aspectRatio: ratio }}>
      <canvas ref={canvasRef} />
      {state === 'loading' ? <p className="kx-paper-wait">Menampilkan halaman…</p> : null}
      {marks.filter((mark) => mark.page === page).map((mark) => <div key={mark.id} role="button" tabIndex={0} className="kx-place" data-selected={selected === mark.id} data-editable={Boolean(onChange)}
        style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%`, width: `${mark.width * 100}%`, height: `${mark.height * 100}%`, touchAction: onChange ? 'none' : 'auto' }}
        aria-label={`Posisi tanda tangan ${mark.label}${onChange ? '. Geser dengan tombol panah.' : ''}`}
        onClick={() => onSelect?.(mark.id)} onKeyDown={(event) => nudge(event, mark)}
        onPointerDown={(event) => start(event, mark, 'move')} onPointerMove={(event) => move(event, mark)} onPointerUp={end} onPointerCancel={end}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {mark.image ? <img src={mark.image} alt="" draggable={false} /> : <span>{mark.label}</span>}
        {onChange ? <i aria-hidden="true" onPointerDown={(event) => start(event, mark, 'resize')} onPointerMove={(event) => move(event, mark)} onPointerUp={end} onPointerCancel={end} /> : null}
      </div>)}
    </div>
    {error ? <p className="kx-alert" role="alert">{error}</p> : null}
  </>;
}
