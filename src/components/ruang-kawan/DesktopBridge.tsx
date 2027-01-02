'use client';

import { useEffect } from 'react';

declare global {
  interface Window {
    ruangKawanDesktop?: {
      isDesktop: boolean;
      platform: string;
      chooseFile: () => Promise<string | null>;
      revealFile: (filePath: string) => Promise<boolean>;
      openExternal: (url: string) => Promise<boolean>;
      notify: (title: string, body?: string, url?: string | null) => Promise<boolean>;
      setBadge?: (count: number) => Promise<boolean>;
      openInventory?: (path?: string) => Promise<boolean>;
      openKawanAi?: (key?: string) => Promise<'opened' | 'missing'>;
    };
  }
}

/** Bridges explicit app events to the sandboxed macOS shell when installed. */
export default function DesktopBridge() {
  useEffect(() => {
    if (!window.ruangKawanDesktop) return;
    document.documentElement.dataset.desktopApp = 'true';
    const notify = (event: Event) => {
      const detail = (event as CustomEvent<{ title?: string; body?: string; url?: string | null }>).detail;
      if (detail?.title) void window.ruangKawanDesktop?.notify(detail.title, detail.body ?? '', detail.url ?? null);
    };
    const badge = (event: Event) => void window.ruangKawanDesktop?.setBadge?.((event as CustomEvent<{ count?: number }>).detail?.count ?? 0);
    window.addEventListener('ruang-kawan-desktop-notification', notify);
    window.addEventListener('kawan-notification-unread', badge);
    return () => {
      window.removeEventListener('kawan-notification-unread', badge);
      delete document.documentElement.dataset.desktopApp;
      window.removeEventListener('ruang-kawan-desktop-notification', notify);
    };
  }, []);
  return null;
}
