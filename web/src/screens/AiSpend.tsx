// The month's AI spend in detail: against the cap, where it is heading, by day, by kind and by chat.
import { Link } from 'react-router';
import type { AiSpendView } from '@panel/core';
import { useApi } from '../lib/api';
import { num, shortDate } from '../lib/format';
import { Bars } from '../ui/charts';
import { Pending } from '../ui/Screen';
import { Kv, Section } from '../ui/SheetParts';

const usd = (v: number) => `US$ ${num(v, 2)}`;

function CapBar({ spent, cap, cheapFrom }: { spent: number; cap: number; cheapFrom: number }) {
  const pct = (v: number) => `${Math.min(v / cap, 1) * 100}%`;
  return (
    <div role="meter" aria-label="Gasto contra el tope" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={spent} aria-valuetext={`${usd(spent)} de ${cap}`}
      style={{ position: 'relative', height: 10, borderRadius: 5, background: 'rgba(255,255,255,.1)', margin: '10px 0 6px' }}>
      <div style={{ width: pct(spent), height: '100%', borderRadius: 5, background: spent >= cheapFrom ? '#ff9f0a' : '#0a84ff' }} />
      <div title="Desde acá, el modelo más barato" style={{ position: 'absolute', left: pct(cheapFrom), top: -3, bottom: -3, width: 2, background: 'rgba(255,255,255,.6)' }} />
    </div>
  );
}

function projectionNote(s: AiSpendView): string {
  if (s.projectedUsd >= s.capUsd) return 'A este ritmo llegaría al tope y las charlas se apagarían hasta el mes que viene.';
  if (s.projectedUsd >= s.cheapFromUsd) return `A este ritmo pasaría al modelo más barato al llegar a US$ ${s.cheapFromUsd}.`;
  return 'A este ritmo queda debajo del cambio al modelo más barato.';
}

export function AiSpendSheet() {
  const { data, error, reload } = useApi<AiSpendView>('/settings/ai');
  if (!data) return <Pending error={error} onRetry={reload} />;
  return (
    <>
      <div className="big num">{usd(data.spentUsd)}<small> de {data.capUsd}</small></div>
      <CapBar spent={data.spentUsd} cap={data.capUsd} cheapFrom={data.cheapFromUsd} />
      <div className="mut3">La raya marca US$ {data.cheapFromUsd}: desde ahí usa el modelo más barato. En US$ {data.capUsd} se apaga hasta fin de mes.</div>
      <Section title="Proyección a fin de mes">
        <Kv label="Si sigue igual">{usd(data.projectedUsd)}</Kv>
        <p className="mut3">{projectionNote(data)}</p>
      </Section>
      <Section title="Por día">
        <Bars label="Gasto por día" values={data.byDay.map((d) => d.usd)} labels={data.byDay.map((d) => String(Number(d.date.slice(8))))}
          tips={data.byDay.map((d) => shortDate(d.date))} format={usd} color="#0a84ff" />
      </Section>
      <Section title="Por tipo">
        <Kv label="Charlas">{usd(data.byKind.chats)}</Kv>
        <Kv label="Análisis automáticos">{usd(data.byKind.analyses)}</Kv>
      </Section>
      <Section title="Los chats que más gastaron">
        {data.topChats.length === 0 ? <p className="mut">Todavía ningún chat este mes.</p> : data.topChats.map((t) => (
          <Link key={t.threadId} to={`/chat/${t.threadId}`} className="kv rowbtn" style={{ minHeight: 44 }}>
            <span>{t.title}</span><b className="num">{usd(t.usd)}</b>
          </Link>
        ))}
      </Section>
    </>
  );
}
