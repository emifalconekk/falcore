// A software authenticator, so the server verifies real signatures. One ES256 key, attestation "none".
const b64url = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(b)));
const concat = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));
const utf8 = (s: string) => new TextEncoder().encode(s);

type Cbor = number | string | Uint8Array | Map<number | string, Cbor>;
function head(major: number, n: number): Uint8Array {
  if (n < 24) return Uint8Array.of((major << 5) | n);
  return n < 256 ? Uint8Array.of((major << 5) | 24, n) : Uint8Array.of((major << 5) | 25, n >> 8, n & 255);
}
function cbor(value: Cbor): Uint8Array {
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (typeof value === 'string') return concat(head(3, utf8(value).length), utf8(value));
  if (value instanceof Uint8Array) return concat(head(2, value.length), value);
  return concat(head(5, value.size), ...[...value].flatMap(([k, v]) => [cbor(k), cbor(v)]));
}

/** WebCrypto signs as r‖s; WebAuthn wants DER. */
function der(signature: Uint8Array): Uint8Array {
  const integer = (bytes: Uint8Array) => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start += 1;
    const trimmed = bytes.slice(start);
    const body = trimmed[0]! & 0x80 ? concat(Uint8Array.of(0), trimmed) : trimmed;
    return concat(Uint8Array.of(2, body.length), body);
  };
  const body = concat(integer(signature.slice(0, 32)), integer(signature.slice(32)));
  return concat(Uint8Array.of(0x30, body.length), body);
}

const PRESENT_AND_VERIFIED = 0x05;
const HAS_CREDENTIAL = 0x40;

export async function softwareAuthenticator(origin: string) {
  const rpHash = await sha256(utf8(new URL(origin).hostname));
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const id = crypto.getRandomValues(new Uint8Array(16));
  let counter = 0;
  const authData = (flags: number, extra = new Uint8Array()) => {
    counter += 1;
    return concat(rpHash, Uint8Array.of(flags, 0, 0, 0, counter), extra);
  };
  const client = (type: string, challenge: string, from: string) => utf8(JSON.stringify({ type, challenge, origin: from, crossOrigin: false }));
  const base = { id: b64url(id), rawId: b64url(id), type: 'public-key' as const, clientExtensionResults: {} };

  return {
    register(challenge: string) {
      const key = cbor(new Map<number, Cbor>([[1, 2], [3, -7], [-1, 1], [-2, raw.slice(1, 33)], [-3, raw.slice(33)]]));
      const data = authData(PRESENT_AND_VERIFIED | HAS_CREDENTIAL, concat(new Uint8Array(16), Uint8Array.of(0, id.length), id, key));
      const attestation = cbor(new Map<string, Cbor>([['fmt', 'none'], ['attStmt', new Map()], ['authData', data]]));
      return { ...base, response: { clientDataJSON: b64url(client('webauthn.create', challenge, origin)), attestationObject: b64url(attestation), transports: ['internal'] } };
    },
    async signIn(challenge: string, { from = origin, flags = PRESENT_AND_VERIFIED } = {}) {
      const data = authData(flags);
      const clientData = client('webauthn.get', challenge, from);
      const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, concat(data, await sha256(clientData))));
      return { ...base, response: { clientDataJSON: b64url(clientData), authenticatorData: b64url(data), signature: b64url(der(signature)) } };
    },
  };
}
