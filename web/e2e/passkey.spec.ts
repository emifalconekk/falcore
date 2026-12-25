import { expect, test, type Page } from '@playwright/test';
import { mockApi } from './fixtures';

/** A virtual Face ID that always accepts. */
async function faceId(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
}
const challenge = 'aW52ZW50ZWQtY2hhbGxlbmdl';
const registerOptions = {
  challenge, rp: { name: 'Falcore', id: 'localhost' }, user: { id: 'dXNlcg', name: 'Falcore', displayName: '' },
  pubKeyCredParams: [{ alg: -7, type: 'public-key' }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
};

test('Face ID is turned on in Settings and then signs in', async ({ page }) => {
  await faceId(page);
  let registered = false;
  let signedIn = true;
  await mockApi(page, {
    'GET /auth/me': () => ({ signedIn, passkey: registered }),
    'GET /auth/passkey': () => ({ registered }),
    'POST /auth/passkey/register/options': () => registerOptions,
    'POST /auth/passkey/register': (_r, body) => { registered = (body as { type: string }).type === 'public-key'; return { ok: true }; },
    'POST /auth/passkey/login/options': () => ({ challenge, rpId: 'localhost', userVerification: 'required' }),
    'POST /auth/passkey/login': () => { signedIn = true; return { ok: true }; },
  });
  await page.goto('/ajustes');
  await page.getByRole('button', { name: 'Activar Face ID' }).click();
  await expect(page.getByText('Activado. Si se cierra la sesión, entrás con Face ID.')).toBeVisible();

  signedIn = false;
  await page.goto('/');
  await page.getByRole('button', { name: 'Usar Face ID' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hoy');
});

test('without a passkey the sign-in screen asks only for the code', async ({ page }) => {
  await mockApi(page, { 'GET /auth/me': () => ({ signedIn: false, passkey: false }) });
  await page.goto('/');
  await expect(page.getByLabel('Código')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar Face ID' })).toHaveCount(0);
});

test('a refused passkey says so and leaves the code', async ({ page }) => {
  await faceId(page);
  await mockApi(page, {
    'GET /auth/me': () => ({ signedIn: false, passkey: true }),
    'POST /auth/passkey/login/options': (route) => route.fulfill({ status: 500, json: {} }),
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Usar Face ID' }).click();
  await expect(page.getByRole('alert')).toHaveText('No se pudo entrar con Face ID. Probá de nuevo o usá el código.');
  await expect(page.getByLabel('Código')).toBeVisible();
});
