/**
 * Aviso no celular (Web Push) sem serviço pago nem biblioteca extra: só o crypto do Node.
 * RFC 8291 (cifra aes128gcm) e RFC 8292 (assinatura VAPID).
 */
import crypto from 'node:crypto';

export interface Inscricao {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export interface ChavesVapid {
  publicKey: string;
  privateKey: string;
}

const b64u = (b: Buffer) => b.toString('base64url');
const deB64u = (s: string) => Buffer.from(String(s || ''), 'base64url');

export function gerarChavesVapid(): ChavesVapid {
  const e = crypto.createECDH('prime256v1');
  e.generateKeys();
  // A chave privada pode sair com menos de 32 bytes: completa com zeros à esquerda.
  const priv = e.getPrivateKey();
  return { publicKey: b64u(e.getPublicKey()), privateKey: b64u(Buffer.concat([Buffer.alloc(32 - priv.length), priv])) };
}

/** Só os serviços de aviso dos navegadores: o servidor nunca chama um endereço qualquer mandado de fora. */
export function enderecoDeAvisoValido(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:' || u.port || u.username || u.password || endpoint.length > 1000) return false;
    return (
      u.hostname === 'fcm.googleapis.com' ||
      u.hostname === 'updates.push.services.mozilla.com' ||
      u.hostname === 'web.push.apple.com' ||
      u.hostname.endsWith('.push.apple.com') ||
      u.hostname.endsWith('.notify.windows.com')
    );
  } catch {
    return false;
  }
}

export function lerInscricao(v: unknown): Inscricao | null {
  const s = v as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = typeof s?.endpoint === 'string' ? s.endpoint : '';
  const p256dh = typeof s?.keys?.p256dh === 'string' ? s.keys.p256dh : '';
  const auth = typeof s?.keys?.auth === 'string' ? s.keys.auth : '';
  if (!enderecoDeAvisoValido(endpoint)) return null;
  const pub = deB64u(p256dh);
  if (pub.length !== 65 || pub[0] !== 4 || deB64u(auth).length !== 16) return null;
  return { endpoint, p256dh, auth };
}

const hkdf = (salt: Buffer, ikm: Buffer, info: Buffer, n: number) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n));

/** Cifra o texto para um aparelho. `fixo` existe só para conferir com o exemplo oficial da RFC 8291. */
export function cifrar(texto: string, ins: Inscricao, fixo?: { salt: Buffer; privateKey: Buffer }): Buffer {
  const e = crypto.createECDH('prime256v1');
  if (fixo) e.setPrivateKey(fixo.privateKey);
  else e.generateKeys();
  const servidor = e.getPublicKey();
  const aparelho = deB64u(ins.p256dh);
  const salt = fixo?.salt ?? crypto.randomBytes(16);
  const ikm = hkdf(deB64u(ins.auth), e.computeSecret(aparelho), Buffer.concat([Buffer.from('WebPush: info\0'), aparelho, servidor]), 32);
  const chave = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', chave, nonce);
  const corpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([servidor.length]), servidor, corpo]);
}

export function autorizacaoVapid(endpoint: string, chaves: ChavesVapid, assunto: string, agora = Date.now()): string {
  const pub = deB64u(chaves.publicKey);
  const key = crypto.createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)), d: chaves.privateKey },
  });
  const parte = (o: object) => b64u(Buffer.from(JSON.stringify(o)));
  const dados = `${parte({ typ: 'JWT', alg: 'ES256' })}.${parte({ aud: new URL(endpoint).origin, exp: Math.floor(agora / 1000) + 12 * 3600, sub: assunto })}`;
  const assinatura = crypto.sign('sha256', Buffer.from(dados), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${dados}.${b64u(assinatura)}, k=${chaves.publicKey}`;
}

/** 'ok' = entregue ao navegador; 'sumiu' = aparelho não existe mais (apagar); 'falhou' = tentar outra vez. */
export async function mandar(
  ins: Inscricao,
  texto: string,
  chaves: ChavesVapid,
  assunto: string,
  buscar: typeof fetch = fetch
): Promise<'ok' | 'sumiu' | 'falhou'> {
  if (!enderecoDeAvisoValido(ins.endpoint)) return 'sumiu';
  try {
    const r = await buscar(ins.endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: autorizacaoVapid(ins.endpoint, chaves, assunto),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high',
      },
      body: new Uint8Array(cifrar(texto, ins)),
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) return 'ok';
    return r.status === 404 || r.status === 410 ? 'sumiu' : 'falhou';
  } catch {
    return 'falhou';
  }
}
