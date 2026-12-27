import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { writeSetting } from '../src/db/profile';
import { latestNotice, saveSubscription } from '../src/db/push';
import { weatherNotice, sendWeatherNotice, type VapidKeys } from '../src/sync/notify';
import { freshDb } from './helpers/db';
import { seedPlan, seedProfile } from './helpers/seed';

const TODAY = '2030-03-06';
const TOMORROW = '2030-03-07';
const hours = (date: string, storm: number[]) =>
  [8, 14, 18, 22].map((h) => ({ time: `${date}T${String(h).padStart(2, '0')}:00`, tempC: 20, precipProb: 0, dewC: 12, feelsC: 20, gustKmh: 20, precipMm: 0, storm: storm.includes(h) }));

const b64url = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function testKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
  return { publicKey: b64url(raw), privateKey: jwk.d!, subject: 'mailto:test@example.com' };
}

let ctx: Awaited<ReturnType<typeof freshDb>>;
let keys: VapidKeys;
beforeAll(async () => {
  ctx = await freshDb();
  keys = await testKeys();
  await seedProfile(ctx.db);
  await seedPlan(ctx.db, [{ id: 'q', date: TOMORROW, kind: 'quality', title: 'Series', main: [] }]);
});
beforeEach(async () => {
  await ctx.db.prepare('DELETE FROM push_subscriptions').run();
  await ctx.db.prepare('DELETE FROM notices_sent').run();
  await saveSubscription(ctx.db, { endpoint: 'https://push.example/abc', keys: { p256dh: 'p', auth: 'a' } });
});
afterAll(async () => { await ctx.dispose(); });

describe('weather notice', () => {
  it('says the cause and its hours for tomorrow, and how to act on it', async () => {
    await writeSetting(ctx.db, 'forecast', [...hours(TODAY, []), ...hours(TOMORROW, [14, 18, 22])]);
    expect(await weatherNotice(ctx.db, TODAY)).toEqual({
      title: 'Mañana: tormenta eléctrica',
      body: 'Tormenta eléctrica de 14 a 22 h. Tocá para pasarlo a cinta o moverlo.',
      url: '/',
    });
  });

  it('with no alert tomorrow there is no notice', async () => {
    await writeSetting(ctx.db, 'forecast', [...hours(TODAY, [14]), ...hours(TOMORROW, [])]);
    expect(await weatherNotice(ctx.db, TODAY)).toBeNull();
  });

  it('pushes once to each phone with a VAPID signature, keeps the text for the phone to read, and not twice a day', async () => {
    await writeSetting(ctx.db, 'forecast', [...hours(TODAY, []), ...hours(TOMORROW, [14])]);
    const calls: { url: string; init: RequestInit }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(null, { status: 201 }); }) as unknown as typeof fetch;
    expect(await sendWeatherNotice(ctx.db, keys, TODAY, fetcher)).toBe(1);
    expect(calls[0]!.url).toBe('https://push.example/abc');
    const headers = new Headers(calls[0]!.init.headers);
    expect(headers.get('Authorization')).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${keys.publicKey}$`));
    expect(headers.get('TTL')).toBeTruthy();
    expect(await latestNotice(ctx.db)).toMatchObject({ title: 'Mañana: tormenta eléctrica' });
    expect(await sendWeatherNotice(ctx.db, keys, TODAY, fetcher)).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it('a phone that cannot be reached does not leave the others without the notice', async () => {
    await saveSubscription(ctx.db, { endpoint: 'https://push.example/def', keys: { p256dh: 'p', auth: 'a' } });
    await writeSetting(ctx.db, 'forecast', [...hours(TODAY, []), ...hours(TOMORROW, [14])]);
    const asked: string[] = [];
    const firstDown = (async (url: string) => {
      asked.push(url);
      if (asked.length === 1) throw new TypeError('network');
      return new Response(null, { status: 201 });
    }) as unknown as typeof fetch;
    expect(await sendWeatherNotice(ctx.db, keys, TODAY, firstDown)).toBe(1);
    expect(asked).toHaveLength(2);
  });

  it('forgets a phone the push service says is gone', async () => {
    await writeSetting(ctx.db, 'forecast', [...hours(TODAY, []), ...hours(TOMORROW, [14])]);
    const gone = (async () => new Response(null, { status: 410 })) as unknown as typeof fetch;
    await sendWeatherNotice(ctx.db, keys, TODAY, gone);
    expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').first<{ n: number }>())!.n).toBe(0);
  });
});
