// Where the runs were: a card with the world, and a sheet with the map to walk through.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  evenOut, heatLevel, heatOf, mapSummary, measureOf, measureScale, periodStart, unpackTrack,
  type MapMeasure, type MapSummary, type MeasureScale, type Period, type RunMapView, type RunPlace, type TrackPoint,
} from '@panel/core';
import { api, useApi } from '../lib/api';
import { km, num, pace, shortDate, whole } from '../lib/format';
import { HEAT_RAMP, streetsOf, type Spot } from '../map/draw';
import { HeatMap } from '../map/HeatMap';
import { Chevron } from '../ui/Icon';
import { Pending } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { Section, Stats } from '../ui/SheetParts';

const PERIODS: { value: Period; label: string }[] = [{ value: 'month', label: 'Mes' }, { value: 'year', label: 'Año' }, { value: 'all', label: 'Histórico' }];
const MEASURES: { value: MapMeasure; label: string }[] = [{ value: 'km', label: 'Kilómetros' }, { value: 'pace', label: 'Ritmo' }, { value: 'hr', label: 'Pulso' }];

const lpm = (v: number) => `${whole(v)} lpm`;
const runsText = (n: number) => (n === 1 ? '1 corrida' : `${n} corridas`);
const nameOf = (p: RunPlace) => p.name ?? 'Sin nombre';

/** The same numbers the colors show, for a whole place. */
function placeValue(p: RunPlace, measure: MapMeasure): string {
  const value = measureOf({ km: p.km, seconds: p.seconds, hr: p.avgHr }, measure);
  return value === null ? '—' : measure === 'km' ? km(value) : measure === 'pace' ? pace(value) : lpm(value);
}

function spotsOf(places: RunPlace[], measure: MapMeasure, scale: MeasureScale | null): Spot[] {
  const most = Math.max(...places.map((p) => p.km));
  return places.map((p) => {
    const size = heatLevel(p.km, most);
    return { lat: p.lat, lon: p.lon, name: p.name, size, level: measure === 'km' ? size : scale?.level(measureOf({ km: p.km, seconds: p.seconds, hr: p.avgHr }, measure)) ?? null };
  });
}

/** What the map shows, for someone who cannot see it. */
const inWords = (s: MapSummary) => `Mapa de ${s.places.length === 1 ? '1 lugar' : `${s.places.length} lugares`}: ${s.places.map((p) => `${nameOf(p)}, ${km(p.km)}`).join('; ')}`;
const totals = (s: MapSummary): [string, string][] => [['Lugares', num(s.places.length)], ['En la calle', km(s.km)], ['Corridas', num(s.runs)]];

/** `covered` while the map is open over it: it asks again after, because the map may have brought more routes. */
export function RunMapCard({ covered, onOpen }: { covered: boolean; onOpen: () => void }) {
  const { data } = useApi<RunMapView>(covered ? null : '/map');
  const summary = useMemo(() => data && mapSummary(data.runs, ''), [data]);
  const spots = useMemo(() => (summary?.places.length ? spotsOf(summary.places, 'km', null) : []), [summary]);
  if (!data || !summary || data.runs.length === 0) return null;
  return (
    <div className="card">
      <button type="button" className="card-open" aria-haspopup="dialog" aria-label="Mapa de calor" onClick={onOpen}>
        <div className="card-title">Mapa de calor<Chevron /></div>
        {spots.length > 0
          ? <><Stats items={totals(summary)} /><HeatMap still label={inWords(summary)} spots={spots} /></>
          : <div className="mut">{data.pending > 0 ? 'Se están cargando los recorridos. Abrí el mapa para traerlos ahora.' : 'Cuando corras en la calle con GPS, el lugar aparece acá.'}</div>}
      </button>
    </div>
  );
}

function Ramp({ measure, scale }: { measure: MapMeasure; scale: MeasureScale | null }) {
  if (!scale) return <p className="mut" style={{ marginTop: 12 }}>Estas corridas no tienen pulso guardado.</p>;
  const [low, high] = measure === 'km' ? ['Menos km', 'Más km'] : measure === 'pace' ? [pace(scale.low), pace(scale.high)] : [lpm(scale.low), lpm(scale.high)];
  return <div className="map-ramp num"><span>{low}</span><i style={{ background: `linear-gradient(90deg,${HEAT_RAMP.join(',')})` }} /><span>{high}</span></div>;
}

/** What is not on the map, so its km do not look lost. */
function LeftOut({ summary, pending }: { summary: MapSummary; pending: number }) {
  const notes = [
    summary.treadmillKm > 0 && `En cinta corriste ${km(summary.treadmillKm)}, que no van al mapa.`,
    summary.withoutRoute > 0 && (pending > 0 ? 'Faltan recorridos de corridas viejas. Se cargan de a poco.' : `${runsText(summary.withoutRoute)} en la calle sin GPS.`),
  ].filter(Boolean);
  return notes.length ? <p className="mut" style={{ marginTop: 16 }}>{notes.join(' ')}</p> : null;
}

function Place({ place, measure, chosen, onChoose }: { place: RunPlace; measure: MapMeasure; chosen: boolean; onChoose: () => void }) {
  return (
    <>
      <button type="button" className="act place" aria-expanded={chosen} onClick={onChoose}>
        <span className="ab"><span className="an" style={{ display: 'block' }}>{nameOf(place)}</span><span className="am" style={{ display: 'block' }}>{runsText(place.runs)} · última {shortDate(place.last)}</span></span>
        <b className="num">{placeValue(place, measure)}</b>
      </button>
      {chosen && <div className="place-stats"><Stats items={[['Ritmo medio', placeValue(place, 'pace')], ['Más larga', km(place.longestKm)], ['Desnivel', `${whole(place.gain)} m`]]} /></div>}
    </>
  );
}

function Explorer({ view, tracks }: { view: RunMapView; tracks: Record<string, number[]> }) {
  const [period, setPeriod] = useState<Period>('all');
  const [measure, setMeasure] = useState<MapMeasure>('km');
  const [chosen, setChosen] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const routes = useMemo(() => new Map<string, TrackPoint[]>(Object.entries(tracks).map(([id, packed]) => [id, unpackTrack(packed)])), [tracks]);
  const summary = useMemo(() => mapSummary(view.runs, periodStart(period, view.today, '')), [view, period]);
  const heat = useMemo(() => heatOf(summary.places.flatMap((p) => p.runIds).flatMap((id) => routes.get(id) ? [routes.get(id)!] : [])), [summary, routes]);
  const blocks = useMemo(() => evenOut(heat), [heat]);
  const scale = useMemo(() => measureScale(blocks, measure), [blocks, measure]);
  const streets = useMemo(() => streetsOf(heat, blocks.map((n) => scale?.level(measureOf(n, measure)) ?? null)), [heat, blocks, scale, measure]);
  const spots = useMemo(() => spotsOf(summary.places, measure, scale), [summary, measure, scale]);
  const place = summary.places.find((p) => p.id === chosen) ?? null;
  const target = useMemo(() => (place ? place.runIds.flatMap((id) => routes.get(id) ?? []) : summary.places), [place, routes, summary]);

  function choose(id: string) {
    setChosen(id === chosen ? null : id);
    top.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  return (
    <>
      <div ref={top}><Segmented label="Período" kind="radio" value={period} onChange={setPeriod} options={PERIODS} /></div>
      {summary.places.length === 0 ? <p className="mut" style={{ marginTop: 16 }}>Ninguna corrida en la calle en este período.</p> : (
        <>
          <HeatMap label={inWords(summary)} spots={spots} streets={streets} target={target} />
          <Segmented label="Qué muestra el color" kind="radio" value={measure} onChange={setMeasure} options={MEASURES} />
          <Ramp measure={measure} scale={scale} />
          <Section title="Lugares">
            {summary.places.map((p) => <Place key={p.id} place={p} measure={measure} chosen={p === place} onChoose={() => choose(p.id)} />)}
          </Section>
        </>
      )}
      <LeftOut summary={summary} pending={view.pending} />
      <p className="mut" style={{ marginTop: 16 }}>Calles de OpenFreeMap © OpenMapTiles, con datos de OpenStreetMap.</p>
    </>
  );
}

/** The open map asks for the routes still missing, a few at a time. Returns how many are left while it does. */
function useMissingRoutes(pending: number, onArrived: () => void): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (pending === 0) return;
    let open = true;
    void (async () => {
      let [before, now] = [Infinity, pending];
      // An answer with no fewer routes missing means Garmin is not giving more for now.
      while (open && now > 0 && now < before) {
        setLeft(now);
        before = now;
        now = await api<{ pending: number }>('/map/tracks', { method: 'POST' }).then((r) => r.pending, () => before);
      }
      if (!open) return;
      setLeft(null);
      if (now < pending) onArrived();
    })();
    return () => {
      open = false;
    };
  }, [pending, onArrived]);
  return left;
}

export function RunMapDetail() {
  const map = useApi<RunMapView>('/map');
  const tracks = useApi<Record<string, number[]>>('/map/tracks');
  const { reload: reloadMap } = map;
  const { reload: reloadTracks } = tracks;
  const reload = useCallback(() => {
    reloadMap();
    reloadTracks();
  }, [reloadMap, reloadTracks]);
  // The copy on the phone can be old: only the server knows what is missing.
  const left = useMissingRoutes(map.data && !map.stale ? map.data.pending : 0, reload);
  if (!map.data || !tracks.data) return <Pending error={map.error ?? tracks.error} onRetry={reload} />;
  return (
    <>
      {left !== null && <p role="status" className="mut" style={{ marginBottom: 12 }}>Trayendo recorridos de Garmin. Faltan {left}.</p>}
      <Explorer view={map.data} tracks={tracks.data} />
    </>
  );
}
