import { expect, it } from 'vitest';
import { WIDGETS } from '@panel/core';
import { invented } from '../../core/test/helpers/today-view';
import { run } from '../src/widget';
import { fakePhone, type Phone } from './fake-scriptable';

const ORIGIN = 'https://panel.example';
const TODAY = `${ORIGIN}/api/native/today`;
const online = () => ({ [TODAY]: { status: 200, body: JSON.stringify(invented()) } });
const said = (phone: Phone) => [...phone.drawn, ...(phone.widget?.texts ?? [])].join(' ');
const FAMILY = { small: 'small', medium: 'medium', large: 'large', wide: 'accessoryRectangular', round: 'accessoryCircular', line: 'accessoryInline' } as const;

it.each(WIDGETS.map((w) => [w.id, FAMILY[w.size]] as const))('%s draws in its size and opens the panel', async (id, family) => {
  const phone = fakePhone({ answers: online(), parameter: id, family });
  await run(ORIGIN, 'key');
  expect(phone.widget!.url).toBe(`${ORIGIN.replace('https:', 'webapp:')}/`);
  expect(phone.widget!.images + phone.widget!.texts.length).toBe(1);
  expect(phone.requests).toEqual([{ url: TODAY, headers: { Authorization: 'Bearer key' } }]);
  expect(phone.widget!.refreshAfterDate!.getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);
});

it('takes the style after the name, however it is typed', async () => {
  const phone = fakePhone({ answers: online(), parameter: '  Sueño   Océano ' });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('84');
  expect(phone.widget!.backgroundGradient!.colors).toHaveLength(2);
});

it('without a name it shows a widget of the right size', async () => {
  for (const family of Object.values(FAMILY)) {
    const phone = fakePhone({ answers: online(), family });
    await run(ORIGIN, 'key');
    expect(said(phone), family).not.toMatch(/tamaño|No conozco/);
  }
});

it('offline it shows the last answer with its date', async () => {
  const files = new Map<string, string>();
  fakePhone({ answers: online(), parameter: 'sueno', files });
  await run(ORIGIN, 'key');
  const phone = fakePhone({ parameter: 'sueno', files });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('6 mar');
  expect(said(phone)).toContain('84');
});

it('offline with nothing saved it says so', async () => {
  const phone = fakePhone({ parameter: 'sueno' });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('Sin conexión');
});

it('a server error also falls back to the last answer', async () => {
  const phone = fakePhone({ answers: { [TODAY]: { status: 500, body: 'oops' } }, parameter: 'sueno', files: new Map([['/local/falcore-today.json', JSON.stringify(invented())]]) });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('6 mar');
});

it('a disconnected key asks for the script again and forgets nothing else', async () => {
  const phone = fakePhone({ answers: { [TODAY]: { status: 401, body: '{}' } }, parameter: 'sueno', files: new Map([['/local/falcore-today.json', JSON.stringify(invented())]]) });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('Copiá de nuevo su script');
});

it('explains a wrong name and a wrong size', async () => {
  let phone = fakePhone({ answers: online(), parameter: 'suenio' });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('No conozco');
  phone = fakePhone({ answers: online(), parameter: 'tendencias', family: 'small' });
  await run(ORIGIN, 'key');
  expect(said(phone)).toContain('tamaño grande');
});

it('opened inside Scriptable it shows a sample, so you know it works', async () => {
  const phone = fakePhone({ answers: online(), family: null });
  await run(ORIGIN, 'key');
  expect(phone.presented).toBe('large');
});

it('draws the widget its script was copied for, without a parameter', async () => {
  const phone = fakePhone({ answers: online(), family: 'medium' });
  await run(ORIGIN, 'key', 'sueno-fases-mediano negro');
  const named = fakePhone({ answers: online(), family: 'medium', parameter: 'sueno-fases-mediano negro' });
  await run(ORIGIN, 'key');
  expect(phone.drawn).toEqual(named.drawn);
  expect(phone.drawn.length).toBeGreaterThan(0);
});

it('a parameter typed by hand wins over the script', async () => {
  const phone = fakePhone({ answers: online(), family: 'large', parameter: 'tendencias' });
  await run(ORIGIN, 'key', 'sueno');
  expect(said(phone)).not.toMatch(/tamaño|No conozco/);
});

it.each([['sueno', 'small'], ['sueno-fases-mediano', 'medium'], ['tendencias', 'large'], ['bloqueo-sueno', 'small']])('opened inside Scriptable, %s shows in its size', async (id, size) => {
  const phone = fakePhone({ answers: online(), family: null });
  await run(ORIGIN, 'key', id);
  expect(phone.presented).toBe(size);
  expect(said(phone)).not.toMatch(/tamaño|No conozco/);
});
