/**
 * Radar de tarifas (rotina diária): para cada alerta ativo, consulta o preço REAL no Skyscanner
 * (menor preço por pessoa, só ida, nos próximos 60 dias) e avisa o cliente quando fica abaixo do valor salvo.
 * Aviso: notificação em "Minha Conta" e, se o e-mail estiver configurado (RESEND_API_KEY + EMAIL_FROM), por e-mail.
 * Sem a chave do Skyscanner a rotina não faz nada (não inventa preço).
 */
import { adminDb } from './firebase-admin.js';
import { nextSeqId } from './firestore-helpers.js';
import { buscarVoosSkyscanner, precosIndicativosSkyscanner, skyscannerConfigurado } from './skyscanner.js';
import { isMadrugada } from './duffel.js';
import { linkSkyscanner, urlSkyscannerVoos } from './skyscanner-link.js';

export interface AlertaRadar {
  id: number;
  userId: string;
  numericUserId: number;
  originIata: string;
  destinationIata: string;
  targetPriceBrl: number;
  includeMadrugada: boolean;
  active: boolean;
  lastCheckedAt?: string;
  lastPriceCents?: number | null;
  lastPriceDate?: string | null;
  lastNotifiedCents?: number | null;
  lastNotifiedAt?: string | null;
}

/** Menor preço e o dia dele. Pura (testável). */
export function menorPreco(mapa: Map<string, number>): { date: string; cents: number } | null {
  let melhor: { date: string; cents: number } | null = null;
  for (const [date, cents] of mapa) if (cents > 0 && (!melhor || cents < melhor.cents)) melhor = { date, cents };
  return melhor;
}

/**
 * Avisa quando o preço está no alvo ou abaixo, e só de novo se cair mais ou se o último aviso tiver mais de 3 dias.
 * Pura (testável).
 */
export function deveAvisar(alerta: Pick<AlertaRadar, 'targetPriceBrl' | 'lastNotifiedCents' | 'lastNotifiedAt'>, cents: number, agora = Date.now()): boolean {
  if (!(cents > 0) || cents > alerta.targetPriceBrl * 100) return false;
  if (alerta.lastNotifiedCents == null || !alerta.lastNotifiedAt) return true;
  if (cents < alerta.lastNotifiedCents) return true;
  return agora - Date.parse(alerta.lastNotifiedAt) > 3 * 86400000;
}

const reais = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso: string) => iso.split('-').reverse().join('/');

/** Data local (Brasil) de hoje + n dias, AAAA-MM-DD. */
const diaMais = (n: number) => new Date(Date.now() - 3 * 3600000 + n * 86400000).toISOString().slice(0, 10);

async function enviarEmail(para: string, assunto: string, html: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from || !para || para.endsWith('@froc.local')) return false;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [para], subject: assunto, html }),
      signal: AbortSignal.timeout(10_000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Preço do trecho para o alerta: sem madrugada, confere os horários na busca ao vivo do dia mais barato. */
async function precoParaAlerta(
  a: AlertaRadar,
  mapa: Map<string, number>
): Promise<{ date: string; cents: number; link?: string } | null> {
  const m = menorPreco(mapa);
  if (!m) return null;
  if (a.includeMadrugada) return m;
  const voos = await buscarVoosSkyscanner({ originIata: a.originIata, destinationIata: a.destinationIata, departureDate: m.date, adults: 1 });
  const fora = voos.filter((v) => !isMadrugada(v.departureAt));
  if (!fora.length) return null;
  const v = fora[0]; // já vem do mais barato ao mais caro
  return { date: m.date, cents: v.finalClientCents ?? v.totalCents, link: v.deepLink };
}

export async function rodarRadar(limiteMs = 40_000): Promise<{ ativo: boolean; trechos: number; alertas: number; avisos: number; emails: number }> {
  if (!skyscannerConfigurado()) return { ativo: false, trechos: 0, alertas: 0, avisos: 0, emails: 0 };
  const inicio = Date.now();
  const snap = await adminDb.collection('flight_alerts').where('active', '==', true).get();
  const alertas = snap.docs.map((d) => d.data() as AlertaRadar);

  // Agrupa por trecho (uma consulta serve todos os alertas do mesmo trecho); os verificados há mais tempo primeiro.
  const porTrecho = new Map<string, AlertaRadar[]>();
  for (const a of alertas) {
    const k = `${a.originIata}-${a.destinationIata}`;
    porTrecho.set(k, [...(porTrecho.get(k) ?? []), a]);
  }
  const trechos = [...porTrecho.entries()].sort(
    (x, y) => Math.min(...x[1].map((a) => Date.parse(a.lastCheckedAt || '1970'))) - Math.min(...y[1].map((a) => Date.parse(a.lastCheckedAt || '1970')))
  );

  let feitos = 0;
  let verificados = 0;
  let avisos = 0;
  let emails = 0;
  const de = diaMais(1);
  const ate = diaMais(60);
  for (const [, lista] of trechos) {
    if (Date.now() - inicio > limiteMs) break;
    const { originIata: o, destinationIata: d } = lista[0];
    let mapa: Map<string, number>;
    try {
      mapa = await precosIndicativosSkyscanner(o, d, de, ate);
      for (const k of [...mapa.keys()]) if (k < de || k > ate) mapa.delete(k);
    } catch (e) {
      console.error('radar', o, d, e);
      continue;
    }
    feitos++;
    for (const a of lista) {
      if (Date.now() - inicio > limiteMs) break;
      let p: Awaited<ReturnType<typeof precoParaAlerta>> = null;
      try {
        p = await precoParaAlerta(a, mapa);
      } catch (e) {
        console.error('radar alerta', a.id, e);
      }
      verificados++;
      const agora = new Date().toISOString();
      const atualiza: Partial<AlertaRadar> = { lastCheckedAt: agora, lastPriceCents: p?.cents ?? null, lastPriceDate: p?.date ?? null };
      if (p && deveAvisar(a, p.cents)) {
        const link = p.link || linkSkyscanner(urlSkyscannerVoos(o, d, p.date, undefined, 1), `froc-radar-${a.id}`);
        const titulo = `Preço caiu: ${o} → ${d} por ${reais(p.cents)}`;
        const corpo = `Encontramos ${o} → ${d} a partir de ${reais(p.cents)} por pessoa, só ida, em ${dataBr(p.date)} (preço do Skyscanner agora; pode mudar). Seu alerta: até ${reais(a.targetPriceBrl * 100)}.${a.includeMadrugada ? '' : ' Só voos fora da madrugada.'}`;
        const notifId = await nextSeqId('notifications');
        await adminDb.collection('notifications').doc(String(notifId)).set({
          id: notifId,
          userId: a.userId,
          numericUserId: a.numericUserId,
          title: titulo,
          body: corpo,
          link,
          kind: 'flight_alert',
          category: 'flight_alert',
          read: false,
          createdAt: agora,
        });
        avisos++;
        try {
          const u = await adminDb.collection('users').doc(a.userId).get();
          const email = String((u.data() as { email?: string } | undefined)?.email || '');
          const ok = await enviarEmail(
            email,
            titulo,
            `<p>${corpo}</p><p><a href="${link}">Ver e comprar no site parceiro</a></p><p style="color:#666;font-size:12px">Froc Rota Turismo. A compra é feita no site do parceiro. Para parar estes avisos, remova o alerta em Minha Conta → Voos &amp; Alertas.</p>`
          );
          if (ok) emails++;
        } catch {
          // segue: o aviso no site já foi gravado
        }
        atualiza.lastNotifiedCents = p.cents;
        atualiza.lastNotifiedAt = agora;
      }
      await adminDb.collection('flight_alerts').doc(String(a.id)).set(atualiza, { merge: true });
    }
  }
  return { ativo: true, trechos: feitos, alertas: verificados, avisos, emails };
}
