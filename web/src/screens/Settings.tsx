import { Link } from 'react-router';
import { WIDGETS, type GoalView, type MemoryItem, type SleepGoal } from '@panel/core';
import { useApi } from '../lib/api';
import { num, shortDate } from '../lib/format';
import { SLEEP_GOALS } from '../lib/sleepGoals';
import { Icon } from '../ui/Icon';
import { Screen } from '../ui/Screen';
import { PasskeySetting } from './PasskeySetting';
import { PushSetting } from './PushSetting';
import { Sheet, useSheetParam } from '../ui/Sheet';
import { AiSpendSheet } from './AiSpend';

type SettingsData = { aiUsdThisMonth: number; aiConfigured: boolean };

const memoryCount = (n: number) => (n === 0 ? 'Todavía nada' : n === 1 ? '1 dato' : `${n} datos`);

export function Settings() {
  const { data } = useApi<SettingsData>('/settings');
  const { data: goals } = useApi<GoalView[]>('/goals');
  const { data: sleepGoals } = useApi<SleepGoal[]>('/sleep-goals');
  const { data: memory } = useApi<MemoryItem[]>('/memory');
  const [detail, openDetail, closeDetail] = useSheetParam();
  return (
    <Screen title="Ajustes" back="/">
      <div className="card list">
        <Link to="/ajustes/metas" className="act linkcard">
          <div className="aico"><Icon name="flag" /></div>
          <div className="ab"><div className="an">Metas de carrera</div><div className="am">{goals ? goals.map((g) => g.label).join(' · ') || 'Sin metas' : '…'}</div></div>
          <Icon name="chev" small />
        </Link>
        <Link to="/ajustes/metas-sueno" className="act linkcard">
          <div className="aico"><Icon name="moon" /></div>
          <div className="ab"><div className="an">Metas de sueño</div><div className="am">{sleepGoals ? sleepGoals.map((g) => SLEEP_GOALS[g.kind].text(g.target)).join(' · ') || 'Sin metas' : '…'}</div></div>
          <Icon name="chev" small />
        </Link>
        <Link to="/ajustes/memoria" className="act linkcard">
          <div className="aico"><Icon name="brain" /></div>
          <div className="ab"><div className="an">Lo que el coach sabe de vos</div><div className="am">{memory ? memoryCount(memory.length) : '…'}</div></div>
          <Icon name="chev" small />
        </Link>
        <Link to="/ajustes/widgets" className="act linkcard">
          <div className="aico"><Icon name="phone" /></div>
          <div className="ab"><div className="an">Widgets del iPhone</div><div className="am">{WIDGETS.length} para elegir</div></div>
          <Icon name="chev" small />
        </Link>
      </div>
      <PushSetting />
      <PasskeySetting />
      {data && (
        <button type="button" className="card tap" aria-haspopup="dialog" aria-label="Gasto de IA del mes" onClick={() => openDetail('ia')} style={{ display: 'block', width: '100%', textAlign: 'left' }}>
          <div className="kicker"><Icon name="spark" small />IA<Icon name="chev" small style={{ marginLeft: 'auto', opacity: 0.5 }} /></div>
          <div className="kv"><span>Gasto del mes</span><b className="num">US$ {num(data.aiUsdThisMonth, 2)}</b></div>
          <div className="mut3">{data.aiConfigured ? 'Pasa al modelo más barato desde US$ 4 en el mes.' : 'Falta la clave de la IA: las charlas quedan apagadas.'}</div>
        </button>
      )}
      <Sheet open={detail === 'ia'} title="Gasto de IA" onClose={closeDetail}>
        {detail === 'ia' && <AiSpendSheet />}
      </Sheet>
      <div className="mut3" style={{ textAlign: 'center', margin: '8px 0 24px' }}>Falcore · {shortDate(new Date().toISOString().slice(0, 10))}</div>
    </Screen>
  );
}
