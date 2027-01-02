'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/** Garis tipis di atas layar saat berpindah halaman di dalam Ruang Kawan. */
export default function RouteProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<'idle' | 'run' | 'done'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith('/ruang-kawan') || url.pathname.replace(/\/$/, '') === window.location.pathname.replace(/\/$/, '')) return;
      window.clearTimeout(timer.current);
      setState('idle'); requestAnimationFrame(() => setState('run'));
      timer.current = window.setTimeout(() => setState('idle'), 8000);
    };
    document.addEventListener('click', onClick);
    return () => { document.removeEventListener('click', onClick); window.clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    setState((current) => (current === 'run' ? 'done' : current));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState('idle'), 600);
  }, [pathname]);
  return <div className="kx-route" data-state={state} aria-hidden="true" />;
}
