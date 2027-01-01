import { expect, it } from 'vitest';
import { scriptableCode } from '../src/loader';
import { fakePhone } from './fake-scriptable';

const ORIGIN = 'https://panel.example';
const BUNDLE = `${ORIGIN}/widgets.js`;
const NEW = 'var falcoreWidgets = 1';
const FILE = '/local/falcore-widgets.js';
/** Scriptable runs a script as the body of an async function. */
const runPasted = () => (Object.getPrototypeOf(async () => {}).constructor as FunctionConstructor)(scriptableCode(ORIGIN, 'key', 'sueno claro'))();

it('downloads the drawings, keeps them and hands over the key and the widget', async () => {
  const phone = fakePhone({ answers: { [BUNDLE]: { status: 200, body: NEW } } });
  await runPasted();
  expect(phone.files.get(FILE)).toBe(NEW);
  expect(phone.imported).toBe(NEW);
  expect(phone.ran).toEqual([ORIGIN, 'key', 'sueno claro']);
});

it.each([['offline', 'offline'], ['a server error', { status: 500, body: 'falcoreWidgets' }], ['another page', { status: 200, body: '<!doctype html>' }]] as const)(
  'with %s it keeps using the last drawings', async (_, answer) => {
    const phone = fakePhone({ answers: { [BUNDLE]: answer }, files: new Map([[FILE, 'last']]) });
    await runPasted();
    expect(phone.imported).toBe('last');
    expect(phone.files.get(FILE)).toBe('last');
  });

it('the first time offline it says what is missing', async () => {
  const phone = fakePhone();
  await runPasted();
  expect(phone.widget!.texts.join(' ')).toContain('Sin conexión');
});
