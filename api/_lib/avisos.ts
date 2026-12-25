/**
 * Avisos da pessoa: ficam em "Minha Conta → Notificações" e também chegam no celular
 * de quem autorizou. Falha no envio ao celular nunca derruba a ação principal.
 */
import crypto from 'node:crypto';
import { adminDb } from './firebase-admin.js';
import { nextSeqId } from './firestore-helpers.js';
import { siteUrl } from './seo.js';
import { gerarChavesVapid, mandar, type ChavesVapid, type Inscricao } from './webpush.js';

const APARELHOS = 'push_subscriptions';
const MAX_APARELHOS = 10;
let guardadas: ChavesVapid | null = null;

/** Chaves do envio: criadas sozinhas na primeira vez e guardadas no banco, que é fechado para o navegador. */
export async function chavesVapid(): Promise<ChavesVapid> {
  if (guardadas) return guardadas;
  const ref = adminDb.collection('site_secrets').doc('webpush');
  guardadas = await adminDb.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.data() as Partial<ChavesVapid> | undefined;
    if (d?.publicKey && d.privateKey) return { publicKey: d.publicKey, privateKey: d.privateKey };
    const novas = gerarChavesVapid();
    tx.set(ref, { ...novas, createdAt: new Date().toISOString() });
    return novas;
  });
  return guardadas;
}

const idDoAparelho = (endpoint: string) => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 40);

/** Um aparelho pertence a uma conta só: quem entrou por último nele. */
export async function salvarAparelho(uid: string, ins: Inscricao): Promise<void> {
  await adminDb.collection(APARELHOS).doc(idDoAparelho(ins.endpoint)).set({ uid, ...ins, updatedAt: new Date().toISOString() });
  const meus = await adminDb.collection(APARELHOS).where('uid', '==', uid).get();
  if (meus.size > MAX_APARELHOS) {
    const antigos = meus.docs
      .sort((a, b) => String(a.data().updatedAt).localeCompare(String(b.data().updatedAt)))
      .slice(0, meus.size - MAX_APARELHOS);
    await Promise.all(antigos.map((d) => d.ref.delete()));
  }
}

export async function tirarAparelho(uid: string, endpoint: string): Promise<void> {
  const ref = adminDb.collection(APARELHOS).doc(idDoAparelho(endpoint));
  const s = await ref.get();
  if (s.exists && s.data()?.uid === uid) await ref.delete();
}

/** Manda para todos os aparelhos da pessoa. Devolve em quantos chegou. */
export async function avisarNoCelular(uid: string | null | undefined, a: { titulo: string; texto: string; url?: string; tag?: string }): Promise<number> {
  if (!uid) return 0;
  try {
    const aparelhos = await adminDb.collection(APARELHOS).where('uid', '==', uid).get();
    if (aparelhos.empty) return 0;
    const chaves = await chavesVapid();
    const texto = JSON.stringify({
      titulo: a.titulo.slice(0, 120),
      texto: a.texto.slice(0, 400),
      url: (a.url || '/?abrir=avisos').slice(0, 900),
      tag: a.tag,
    });
    const r = await Promise.all(
      aparelhos.docs.map(async (d) => {
        const res = await mandar(d.data() as Inscricao, texto, chaves, siteUrl());
        if (res === 'sumiu') await d.ref.delete().catch(() => undefined);
        return res;
      })
    );
    return r.filter((x) => x === 'ok').length;
  } catch (e) {
    console.error('aviso no celular:', e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Grava o aviso em Minha Conta e manda para o celular. */
export async function criarAviso(p: {
  uid: string;
  numericUserId?: number | null;
  title: string;
  body: string;
  kind: string;
  link?: string;
  createdAt?: string;
}): Promise<void> {
  const id = await nextSeqId('notifications');
  await adminDb.collection('notifications').doc(String(id)).set({
    id,
    userId: p.uid,
    numericUserId: p.numericUserId ?? null,
    title: p.title,
    body: p.body,
    ...(p.link ? { link: p.link } : {}),
    kind: p.kind,
    category: p.kind,
    read: false,
    createdAt: p.createdAt ?? new Date().toISOString(),
  });
  await avisarNoCelular(p.uid, { titulo: p.title, texto: p.body, url: p.link, tag: `aviso-${id}` });
}
