import { startAuthentication, startRegistration, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/browser';
import { api } from './api';

const post = <T,>(path: string, body?: unknown) => api<T>(`/auth/passkey${path}`, { method: 'POST', ...(body !== undefined && { body: JSON.stringify(body) }) });

export async function signInWithPasskey(): Promise<void> {
  const optionsJSON = await post<PublicKeyCredentialRequestOptionsJSON>('/login/options');
  await post('/login', await startAuthentication({ optionsJSON }));
}

export async function registerPasskey(): Promise<void> {
  const optionsJSON = await post<PublicKeyCredentialCreationOptionsJSON>('/register/options');
  await post('/register', await startRegistration({ optionsJSON }));
}

/** Closing the Face ID prompt is a choice, not an error to show. */
export const wasCancelled = (error: unknown) => error instanceof Error && error.name === 'NotAllowedError';
