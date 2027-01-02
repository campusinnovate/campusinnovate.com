import type { Metadata } from 'next';
import WorkspaceMiniNav from '@/components/ruang-kawan/WorkspaceMiniNav';
import KawanAiLauncher from '@/components/ruang-kawan/KawanAiLauncher';
import RouteProgress from '@/components/ruang-kawan/RouteProgress';
import RuangKawanNotificationProvider from '@/components/ruang-kawan/RuangKawanNotificationProvider';
import BootScreen from '@/components/ruang-kawan/BootScreen';
import DesktopBridge from '@/components/ruang-kawan/DesktopBridge';
import './theme.css';
import './refresh.css';
import './chat-refresh.css';

export const metadata: Metadata = {
  title: 'Ruang Kawan',
  icons: { icon: [{ url: '/assets/brand/ruang-kawan.svg', type: 'image/svg+xml' }, { url: '/assets/brand/ruang-kawan-192.png', sizes: '192x192', type: 'image/png' }], apple: '/assets/brand/ruang-kawan-180.png' },
};

export default function RuangKawanLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><BootScreen /><DesktopBridge/><RuangKawanNotificationProvider/><RouteProgress /><WorkspaceMiniNav />{children}<KawanAiLauncher /></>;
}
