import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { FAST_MS, reducedMotion } from '../lib/durations';
import { Icon } from './Icon';
import { OfflineNotice } from './OfflineNotice';

/** `pinned` keeps the back button and title on a bar while the content scrolls, as in iOS chats. */
type Props = { title: string; subtitle?: string; back?: string; action?: ReactNode; pinned?: boolean; children?: ReactNode };

/** `back` is the parent screen: used when there is nothing to go back to, like after a deep link. */
export function Screen({ title, subtitle, back, action, pinned, children }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => (location.key === 'default' ? navigate(back!, { replace: true }) : navigate(-1));
  if (pinned) {
    return (
      <section className="pinned-screen">
        <div className="pinned-bar">
          <OfflineNotice />
          <header className="pinned-head">
            <button type="button" className="back" aria-label="Atrás" onClick={goBack}><Icon name="chev" /></button>
            <h1 tabIndex={-1}>{title}</h1>
          </header>
        </div>
        {children}
      </section>
    );
  }
  return (
    <section>
      <OfflineNotice />
      {back && (
        <button type="button" className="back" onClick={goBack}>
          <Icon name="chev" /> Atrás
        </button>
      )}
      <header className="top">
        <div>
          <h1 tabIndex={-1}>{title}</h1>
          {subtitle && <div className="d">{subtitle}</div>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card mut">{children}</div>;
}

/** Fades in what takes the skeleton's place. Only opacity: moving them too would make the screen jump. */
function useRevealAfter() {
  const skeleton = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slot = skeleton.current!.parentElement!;
    // On the way out the new content is not in the page yet: what is there now was there before.
    return () => {
      const before = new Set(slot.children);
      queueMicrotask(() => {
        if (reducedMotion()) return;
        for (const el of slot.children) if (!before.has(el)) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FAST_MS, easing: 'ease-out' });
      });
    };
  }, []);
  return skeleton;
}

/** Placeholder cards while a screen loads for the first time. */
export function Loading() {
  const skeleton = useRevealAfter();
  return (
    <div ref={skeleton} role="status" aria-label="Cargando">
      <div className="card skel" style={{ height: 150 }} />
      <div className="card skel" style={{ height: 110 }} />
      <div className="grid2"><div className="card skel" style={{ height: 96 }} /><div className="card skel" style={{ height: 96 }} /></div>
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="card" role="alert">
      <div className="h3">No se pudo cargar</div>
      <div className="mut" style={{ marginTop: 4 }}>Sin conexión o el servidor no responde, y no hay datos guardados.</div>
      <div className="btns"><button type="button" className="btn" onClick={onRetry}><Icon name="sync" />Reintentar</button></div>
    </div>
  );
}

/** What a screen shows before its data: the skeleton, or the error with a retry. */
export function Pending({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return error ? <LoadError onRetry={onRetry} /> : <Loading />;
}
