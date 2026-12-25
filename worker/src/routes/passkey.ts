// Face ID sign-in. A device already signed in with the setup code registers its passkey; the code stays as the way back in.
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse, type AuthenticationResponseJSON, type RegistrationResponseJSON } from '@simplewebauthn/server';
import { Hono, type Context } from 'hono';
import { startSession } from '../auth';
import { countPasskeyUse, keepChallenge, passkeys, removePasskeys, savePasskey, spendChallenge, type ChallengePurpose } from '../db/passkeys';
import type { AppEnv } from '../env';

const NAME = 'Falcore';

/** The passkey belongs to the address the app is open at. */
function site(c: Context<AppEnv>) {
  const { origin, hostname } = new URL(c.req.url);
  return { expectedOrigin: origin, expectedRPID: hostname };
}

const spend = (c: Context<AppEnv>, purpose: ChallengePurpose) => (challenge: string) => spendChallenge(c.env.DB, challenge, purpose);
const refused = (c: Context<AppEnv>) => c.json({ error: 'passkey_refused' }, 401);

export const passkey = new Hono<AppEnv>()
  .get('/', async (c) => c.json({ registered: (await passkeys(c.env.DB)).length > 0 }))
  .delete('/', async (c) => {
    await removePasskeys(c.env.DB);
    return c.json({ ok: true });
  })
  .post('/register/options', async (c) => {
    const options = await generateRegistrationOptions({
      rpName: NAME, rpID: site(c).expectedRPID, userName: NAME, attestationType: 'none',
      excludeCredentials: (await passkeys(c.env.DB)).map(({ id, transports }) => ({ id, ...(transports && { transports }) })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    });
    await keepChallenge(c.env.DB, options.challenge, 'register');
    return c.json(options);
  })
  .post('/register', async (c) => {
    const response = await c.req.json<RegistrationResponseJSON>().catch(() => null);
    const result = response && await verifyRegistrationResponse({ response, expectedChallenge: spend(c, 'register'), ...site(c) }).catch(() => null);
    if (!result?.verified) return refused(c);
    await savePasskey(c.env.DB, result.registrationInfo.credential);
    return c.json({ ok: true });
  })
  .post('/login/options', async (c) => {
    const options = await generateAuthenticationOptions({ rpID: site(c).expectedRPID, userVerification: 'required' });
    await keepChallenge(c.env.DB, options.challenge, 'login');
    return c.json(options);
  })
  .post('/login', async (c) => {
    const response = await c.req.json<AuthenticationResponseJSON>().catch(() => null);
    const credential = response && (await passkeys(c.env.DB)).find((p) => p.id === response.id);
    if (!response || !credential) return refused(c);
    const result = await verifyAuthenticationResponse({ response, credential, expectedChallenge: spend(c, 'login'), ...site(c) }).catch(() => null);
    if (!result?.verified) return refused(c);
    await countPasskeyUse(c.env.DB, credential.id, result.authenticationInfo.newCounter);
    await startSession(c);
    return c.json({ ok: true });
  });
