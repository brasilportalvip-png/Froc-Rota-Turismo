import { Type } from '@google/genai';
import { dispatchAgentTask } from './agents.js';
import { adminDb } from './firebase-admin.js';
import { nextSeqId } from './firestore-helpers.js';
import { generateResilientJson, resolveGeminiKeySlots } from './gemini-resilience.js';
import { liberarReservasVencidas } from './reservas.js';
import { isPlanActive, MerchantLike, refreshMerchantListingsVisibility, verifyMerchantWithAI } from './merchant-status.js';
import { getSiteKnowledgeText } from './site-knowledge.js';
import { aplicarCorrecaoAnuncio, REVISAO_ANUNCIO_SYSTEM, type RevisaoAnuncio } from './anuncio-revisao.js';

/**
 * Trabalho real dos agentes, por função, disparado por evento ou pelo cron diário.
 * Cada função faz a tarefa de verdade e registra a execução no agente do departamento (agent_tasks).
 */

// ---------- Eventos ----------

/** Parceiro cadastrado (ou reenviou dados): a IA verifica e aprova, reprova ou manda para o Admin. */
export async function agentVerifyMerchant(merchantId: number) {
  let result = { status: 'manual_review', reason: '' };
  await dispatchAgentTask({
    department: 'Anunciantes e Anúncios',
    triggerType: 'event',
    eventName: 'MERCHANT_VERIFICATION',
    title: `Verificar parceiro #${merchantId}`,
    input: { merchantId },
    executor: async () => {
      result = await verifyMerchantWithAI(merchantId);
      return `Parceiro #${merchantId}: ${result.status} — ${result.reason}`;
    },
  });
  return result;
}

interface ModerationVerdict {
  publicar: boolean;
  motivo: string;
}

/** Avaliação nova: a IA esconde ofensa, spam, dado pessoal ou propaganda; o resto fica publicado. */
export async function agentModerateReview(reviewId: number, comment: string) {
  await dispatchAgentTask({
    department: 'Atendimento e Chat',
    triggerType: 'event',
    eventName: 'REVIEW_MODERATION',
    title: `Moderar avaliação #${reviewId}`,
    input: { reviewId },
    executor: async () => {
      if (resolveGeminiKeySlots().length === 0) return 'IA indisponível: avaliação mantida.';
      const { data } = await generateResilientJson<ModerationVerdict>({
        contents: comment.slice(0, 800),
        config: {
          systemInstruction:
            'Você modera avaliações de clientes da Froc Rota Turismo. publicar=false só para: ofensa/discurso de ódio, spam ou propaganda de outro site, telefone/e-mail/documento pessoal, conteúdo sexual, ameaça. Crítica negativa honesta deve ser publicada. Responda só o JSON.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: { publicar: { type: Type.BOOLEAN }, motivo: { type: Type.STRING } },
            required: ['publicar', 'motivo'],
          },
        },
        timeoutMs: 12_000,
        validate: (p) => typeof p?.publicar === 'boolean',
      });
      if (!data.publicar) {
        await adminDb
          .collection('reviews')
          .doc(String(reviewId))
          .set({ hidden: true, hiddenReason: String(data.motivo).slice(0, 200), hiddenBy: 'ia' }, { merge: true });
        return `Avaliação #${reviewId} ocultada: ${data.motivo}`;
      }
      return `Avaliação #${reviewId} aprovada.`;
    },
  });
}

/** Anúncio novo/editado: a IA CORRIGE o texto sozinha e libera. Só segura o que for grave
 * (golpe, drogas, armas, conteúdo adulto) — nada fica esperando a equipe. */
export async function agentReviewListing(listingId: number) {
  await dispatchAgentTask({
    department: 'Anunciantes e Anúncios',
    triggerType: 'event',
    eventName: 'LISTING_QUALITY_CHECK',
    title: `Conferir e corrigir anúncio #${listingId}`,
    input: { listingId },
    executor: async () => {
      const ref = adminDb.collection('listings').doc(String(listingId));
      const snap = await ref.get();
      if (!snap.exists) return 'Anúncio inexistente.';
      const l = snap.data() as Record<string, unknown>;
      // Anúncio retirado pela equipe (denúncia): fica como está até a equipe liberar.
      if (l.flaggedBy === 'admin') return `Anúncio #${listingId} retido pela equipe: sem revisão automática.`;
      const liberar = async (extra: Record<string, unknown> = {}) => {
        await ref.set({ ...extra, flaggedBy: null, pendingReason: null }, { merge: true });
        // Sem bloqueio da IA: plano/verificação decidem se vai ao ar (na hora).
        const merchantId = Number(l.merchantId);
        if (merchantId) await refreshMerchantListingsVisibility(merchantId).catch(() => null);
      };
      if (resolveGeminiKeySlots().length === 0) {
        if (l.flaggedBy === 'ia') await liberar();
        return 'IA indisponível: anúncio liberado pela regra normal.';
      }
      const { data } = await generateResilientJson<RevisaoAnuncio>({
        contents: JSON.stringify({
          titulo: l.title,
          resumo: l.summary,
          descricao: l.description,
          tipo: l.moduleType,
          precoCentavos: l.priceCents,
          endereco: l.address,
        }),
        config: {
          systemInstruction: REVISAO_ANUNCIO_SYSTEM,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              grave: { type: Type.BOOLEAN },
              motivo: { type: Type.STRING },
              titulo: { type: Type.STRING },
              resumo: { type: Type.STRING },
              descricao: { type: Type.STRING },
            },
            required: ['grave', 'motivo', 'titulo', 'resumo', 'descricao'],
          },
        },
        timeoutMs: 15_000,
        validate: (p) => typeof p?.grave === 'boolean',
      });
      if (data.grave) {
        await ref.set(
          {
            status: 'pending',
            pendingReason: `Bloqueado pela IA: ${String(data.motivo || 'conteúdo proibido').slice(0, 160)}`,
            flaggedBy: 'ia',
          },
          { merge: true }
        );
        return `Anúncio #${listingId} bloqueado (grave): ${data.motivo}`;
      }
      const corrigido = aplicarCorrecaoAnuncio(
        { title: String(l.title || ''), summary: String(l.summary || ''), description: String(l.description || '') },
        data
      );
      await liberar(corrigido);
      const mudou = Object.keys(corrigido).length;
      return mudou ? `Anúncio #${listingId} corrigido pela IA (${Object.keys(corrigido).join(', ')}) e liberado.` : `Anúncio #${listingId} aprovado.`;
    },
  });
}

// ---------- Rotina diária ----------

async function notifyUser(uid: string | undefined, numericUserId: number | undefined, title: string, body: string, kind = 'system') {
  if (!uid) return;
  const id = await nextSeqId('notifications');
  await adminDb.collection('notifications').doc(String(id)).set({
    id,
    userId: uid,
    numericUserId: numericUserId ?? null,
    title,
    body,
    kind,
    category: kind,
    read: false,
    createdAt: new Date().toISOString(),
  });
}

/** Planos: avisa quem vence em até 3 dias / cobrança recusada, e tira do ar anúncio de quem venceu. */
export async function dailyPlanAndListingsJob() {
  let warned = 0;
  let suspended = 0;
  let activated = 0;
  await dispatchAgentTask({
    department: 'Anunciantes e Anúncios',
    triggerType: 'schedule',
    eventName: 'DAILY_PLAN_EXPIRY',
    title: 'Vencimento de planos e anúncios no ar',
    executor: async () => {
      // Reservas não pagas no prazo, de qualquer oferta, devolvem as vagas para venda todo dia.
      const vencidas = await liberarReservasVencidas().catch(() => 0);
      const merchants = await adminDb.collection('merchants').get();
      const now = Date.now();
      for (const d of merchants.docs) {
        const m = d.data() as MerchantLike & { userId?: number; planExpiresAt?: string | null };
        if (!m.userUid) continue; // exemplos de catálogo
        const exp = m.planExpiresAt ? Date.parse(m.planExpiresAt) : NaN;
        if (Number.isFinite(exp) && exp > now && exp - now < 3 * 86400000) {
          // Quem cancelou a cobrança automática recebe o aviso certo: o plano vence (não renova sozinho).
          const subs = await adminDb.collection('merchant_subscriptions').where('merchantId', '==', m.id).get();
          const renovaSozinho = subs.docs.some((s) => {
            const sd = s.data() as { status?: string; autoRenew?: boolean };
            return sd.status === 'active' && sd.autoRenew !== false;
          });
          await notifyUser(
            m.userUid,
            m.userId,
            renovaSozinho ? 'Seu plano renova em breve' : 'Seu plano vence em breve',
            renovaSozinho
              ? 'A cobrança automática no cartão acontece nos próximos dias. Se o cartão mudou, atualize no Mercado Pago para seus anúncios não saírem do ar.'
              : 'A cobrança automática está desligada. Para seus anúncios continuarem no ar, assine o plano de novo no Painel do Anunciante antes do vencimento.',
            'plan'
          );
          warned += 1;
        }
        const r = await refreshMerchantListingsVisibility(m.id);
        suspended += r.suspended;
        activated += r.activated;
        if (r.suspended > 0 && !isPlanActive(m)) {
          await notifyUser(m.userUid, m.userId, 'Anúncios fora do ar', `Falta: ${r.blockers.join(', ')}.`, 'plan');
        }
      }
      return `Reservas vencidas liberadas: ${vencidas}. Avisos de vencimento: ${warned}. Anúncios retirados: ${suspended}. Anúncios liberados: ${activated}.`;
    },
  });
  return { warned, suspended, activated };
}

interface DailyNumbers {
  date: string;
  bookingsConfirmed: number;
  gmvCents: number;
  commissionCents: number;
  bookingsPendingOver24h: number;
  planChargesCents: number;
  planCharges: number;
  identityPendingReview: number;
  identityRejected24h: number;
  merchantsPendingReview: number;
  newUsers24h: number;
  reviewsHiddenTotal: number;
}

async function collectDailyNumbers(): Promise<DailyNumbers> {
  const since = new Date(Date.now() - 86400000).toISOString();
  const [bookings, ledger, idReview, idRejected, merchReview, users, hiddenReviews] = await Promise.all([
    adminDb.collection('bookings').where('updatedAt', '>=', since).get(),
    adminDb.collection('payment_events').where('createdAt', '>=', since).get(),
    adminDb.collection('identity_checks').where('status', '==', 'manual_review').get(),
    adminDb.collection('identity_checks').where('status', '==', 'rejected').get(),
    adminDb.collection('merchants').where('verificationStatus', '==', 'manual_review').get(),
    adminDb.collection('users').where('createdAt', '>=', since).get(),
    adminDb.collection('reviews').where('hidden', '==', true).get(),
  ]);
  const confirmed = bookings.docs.map((d) => d.data()).filter((b) => b.status === 'confirmed');
  const pendingOld = await adminDb.collection('bookings').where('status', '==', 'pending_payment').get();
  const charges = ledger.docs.map((d) => d.data()).filter((e) => e.kind === 'subscription_charge');
  return {
    date: new Date().toISOString().slice(0, 10),
    bookingsConfirmed: confirmed.length,
    gmvCents: confirmed.reduce((a, b) => a + Number(b.grossAmountCents || 0), 0),
    commissionCents: confirmed.reduce((a, b) => a + Number(b.commissionCents || 0), 0),
    bookingsPendingOver24h: pendingOld.docs.filter((d) => String(d.data().createdAt) < since).length,
    planCharges: charges.length,
    planChargesCents: charges.reduce((a, e) => a + Number(e.amountCents || 0), 0),
    identityPendingReview: idReview.size,
    identityRejected24h: idRejected.docs.filter((d) => String(d.data().decidedAt || '') >= since).length,
    merchantsPendingReview: merchReview.size,
    newUsers24h: users.size,
    reviewsHiddenTotal: hiddenReviews.size,
  };
}

/** Financeiro + Segurança + Executivo: números do dia e um resumo da IA guardado para o Admin. */
export async function dailyReportsJob() {
  const numbers = await collectDailyNumbers();

  await dispatchAgentTask({
    department: 'Financeiro',
    triggerType: 'schedule',
    eventName: 'DAILY_FINANCE_REPORT',
    title: `Fechamento financeiro ${numbers.date}`,
    input: { ...numbers },
    executor: async () =>
      `Reservas confirmadas: ${numbers.bookingsConfirmed}; vendas R$ ${(numbers.gmvCents / 100).toFixed(2)}; comissão R$ ${(numbers.commissionCents / 100).toFixed(2)}; planos cobrados: ${numbers.planCharges} (R$ ${(numbers.planChargesCents / 100).toFixed(2)}).`,
  });

  await dispatchAgentTask({
    department: 'Segurança e Auditoria',
    triggerType: 'schedule',
    eventName: 'DAILY_FRAUD_SCAN',
    title: `Varredura anti-fraude ${numbers.date}`,
    input: { ...numbers },
    executor: async () =>
      `Identidades aguardando revisão humana: ${numbers.identityPendingReview}; reprovadas nas últimas 24h: ${numbers.identityRejected24h}; parceiros em revisão: ${numbers.merchantsPendingReview}; reservas sem pagamento há +24h: ${numbers.bookingsPendingOver24h}.`,
  });

  let summary: { resumo: string; alertas: string[]; acoes: string[] } = {
    resumo: 'IA indisponível: veja os números do dia.',
    alertas: [],
    acoes: [],
  };
  await dispatchAgentTask({
    department: 'Administração e Inteligência',
    triggerType: 'schedule',
    eventName: 'DAILY_EXECUTIVE_REPORT',
    title: `Relatório executivo ${numbers.date}`,
    input: { ...numbers },
    executor: async () => {
      if (resolveGeminiKeySlots().length > 0) {
        const knowledge = await getSiteKnowledgeText();
        const { data } = await generateResilientJson<typeof summary>({
          contents: JSON.stringify(numbers),
          config: {
            systemInstruction: `Você é o agente executivo da Froc Rota Turismo e escreve para o dono do site, em português simples, sem jargão.\nConhecimento do site:\n${knowledge}\nCom os números do dia: resumo (3 frases), alertas (o que precisa de atenção hoje) e acoes (o que o dono deve fazer, concreto). Não invente números.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                resumo: { type: Type.STRING },
                alertas: { type: Type.ARRAY, items: { type: Type.STRING } },
                acoes: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['resumo', 'alertas', 'acoes'],
            },
          },
          timeoutMs: 25_000,
          validate: (p) => typeof p?.resumo === 'string',
        });
        summary = {
          resumo: data.resumo,
          alertas: (data.alertas || []).slice(0, 6),
          acoes: (data.acoes || []).slice(0, 6),
        };
      }
      return summary.resumo;
    },
  });

  await adminDb
    .collection('agent_reports')
    .doc(numbers.date)
    .set({ date: numbers.date, numbers, ...summary, createdAt: new Date().toISOString() });
  return { numbers, summary };
}

/** Prazo para fotos de identidade de quem começou e não concluiu a verificação (LGPD: só o necessário). */
export const PRAZO_FOTOS_ABANDONADAS_MS = 7 * 86400000;

/** Decide se a foto de identidade pode ser apagada: velha e sem análise em andamento. */
export function fotoIdentidadeAbandonada(params: { createdAt?: string; statusVerificacao?: string | null; agora?: number }): boolean {
  const criada = Date.parse(String(params.createdAt || ''));
  if (!Number.isFinite(criada)) return true;
  if (params.statusVerificacao === 'manual_review' || params.statusVerificacao === 'pending') return false;
  return (params.agora ?? Date.now()) - criada > PRAZO_FOTOS_ABANDONADAS_MS;
}

/** Apaga documento e selfie de quem enviou as fotos e desistiu (não concluiu em 7 dias). */
export async function limparFotosIdentidadeAbandonadas(): Promise<number> {
  const snap = await adminDb.collection('kyc_images').get();
  let apagadas = 0;
  for (const d of snap.docs) {
    const img = d.data() as { uid?: string; kind?: string; createdAt?: string };
    if (!img.uid) continue;
    const check = await adminDb.collection('identity_checks').doc(img.uid).get();
    const status = check.exists ? String(check.data()?.status || '') : null;
    if (!fotoIdentidadeAbandonada({ createdAt: img.createdAt, statusVerificacao: status })) continue;
    await d.ref.delete();
    if (check.exists) {
      await check.ref.set({ [img.kind === 'selfie' ? 'hasSelfieImage' : 'hasDocumentImage']: false }, { merge: true });
    }
    apagadas += 1;
  }
  return apagadas;
}

/** Rotina diária dos agentes (o jornal tem cron próprio). Cada parte falha sozinha sem derrubar as outras. */
export async function runDailyAgentRoutine() {
  const out: Record<string, unknown> = {};
  const step = async (name: string, fn: () => Promise<unknown>) => {
    try {
      out[name] = await fn();
    } catch (err) {
      console.error(`daily step ${name} failed:`, err);
      out[name] = { error: err instanceof Error ? err.message : String(err) };
    }
  };
  await step('planos', dailyPlanAndListingsJob);
  await step('relatorios', async () => (await dailyReportsJob()).summary);
  await step('fotosIdentidadeApagadas', limparFotosIdentidadeAbandonadas);
  return out;
}
