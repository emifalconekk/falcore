import type { MouseEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon, type IconName } from './Icon';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Hoy', icon: 'sun' },
  { to: '/calendario', label: 'Calendario', icon: 'cal' },
  { to: '/chat', label: 'Chat', icon: 'chat' },
  { to: '/progreso', label: 'Progreso', icon: 'chart' },
  { to: '/sueno', label: 'Sueño', icon: 'moon' },
];

/** Inner screens belong to a tab, so you always see which section you are in. */
const PARENT_TAB: Record<string, string> = { '/actividades': '/progreso', '/ajustes': '/' };

export function tabOf(pathname: string): string {
  const root = `/${pathname.split('/')[1] ?? ''}`;
  if (PARENT_TAB[root]) return PARENT_TAB[root];
  return TABS.some((t) => t.to === root) ? root : '/';
}

export function TabBar() {
  const { pathname, search } = useLocation();
  const section = tabOf(pathname);
  return (
    <nav className="tabbar" aria-label="Secciones">
      {TABS.map((tab) => {
        const atRoot = pathname === tab.to && !search;
        // Tapping the tab you are on goes back to the top, like iOS.
        const onClick = (e: MouseEvent) => {
          if (!atRoot) return;
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        };
        return (
          <Link key={tab.to} to={tab.to} onClick={onClick} className={section === tab.to ? 'on' : undefined}
            aria-current={pathname === tab.to ? 'page' : section === tab.to ? 'true' : undefined}>
            <Icon name={tab.icon} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
