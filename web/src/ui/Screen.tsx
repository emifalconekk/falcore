import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Icon } from './Icon';

/** `pinned` keeps the back button and title on a translucent bar while the content scrolls, as in iOS chats. */
type Props = { title: string; kicker?: string; subtitle?: string; back?: string; action?: ReactNode; pinned?: boolean; children?: ReactNode };

/** `back` is the parent screen: used when there is nothing to go back to, like after a deep link. */
export function Screen({ title, kicker, subtitle, back, action, pinned, children }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => (location.key === 'default' ? navigate(back!, { replace: true }) : navigate(-1));
  const head = (
    <>
      {back && (
        <button type="button" className="back" onClick={goBack}>
          <Icon name="chev" /> Atrás
        </button>
      )}
      <header className="top">
        <div>
          {kicker && <div className="d">{kicker}</div>}
          <h1 tabIndex={-1}>{title}</h1>
          {subtitle && <div className="d">{subtitle}</div>}
        </div>
        {action}
      </header>
    </>
  );
  return (
    <section className={pinned ? 'pinned-screen' : undefined}>
      {pinned ? <div className="pinned-bar">{head}</div> : head}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="card mut">{children}</div>;
}

/** Placeholder cards while a screen loads for the first time. */
export function Loading() {
  return (
    <div role="status" aria-label="Cargando">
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
