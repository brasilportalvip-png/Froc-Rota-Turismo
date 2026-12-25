import crypto from 'node:crypto';
import { runDailyAgentRoutine } from './_lib/agent-jobs.js';
import { runDailyFivePostsBatch } from './_lib/editorial.js';
import { ApiRequest, ApiResponse, enforceApiSecurity, getHeader, getQuery, sendJson } from './_lib/http.js';
import { ensureSeeded } from './_lib/seed.js';
import { adminDb } from './_lib/firebase-admin.js';
import { listarParaAdmin, statusPagamentoMercadoPago, type Db as IndicacaoDb } from './_lib/indicacao.js';
import { pingIndexNow } from './_lib/seo.js';
import { fotosDosDestinos, TODOS_OS_SLUGS } from './_lib/fotos.js';
import { rodarRadar } from './_lib/radar.js';

/**
 * Rotinas automáticas diárias (Vercel Cron, ver vercel.json):
 *  - /api/cron/jornal  → jornal diário (5 matérias originais); as outras duas rotinas completam o que faltou
 *  - /api/cron/agentes → agentes: planos/anúncios, financeiro, anti-fraude, relatório executivo
 *  - /api/cron/radar   → Radar de tarifas: confere o preço real de cada alerta e avisa o cliente
 * A Vercel manda "Authorization: Bearer <CRON_SECRET>". Sem esse segredo ninguém de fora dispara.
 */
export function isAuthorizedCron(authHeader: string | undefined, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !authHeader) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(authHeader);
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

/** Segunda e terceira chance do dia: se faltou matéria de manhã, tenta de novo. Com as 5 no ar, não faz nada. */
async function completarJornal(): Promise<number> {
  try {
    const r = await runDailyFivePostsBatch();
    const novas = r.created.filter((p) => p.status === 'published');
    if (novas.length) await pingIndexNow(['/blog', '/sitemap.xml', ...novas.map((p) => `/blog/${p.slug}`)]);
    return novas.length;
  } catch (e) {
    console.error('cron completar jornal:', e);
    return 0;
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!enforceApiSecurity(req, res, { allowThirdPartyWebhook: true })) return;
  if (!isAuthorizedCron(getHeader(req, 'authorization'), process.env.CRON_SECRET)) {
    sendJson(res, 401, { error: 'Não autorizado.' });
    return;
  }
  try {
    await ensureSeeded();
    const job = getQuery(req).job || 'agentes';
    if (job === 'jornal') {
      const r = await runDailyFivePostsBatch();
      if ('desligado' in r && r.desligado) {
        sendJson(res, 200, { ok: true, job, skipped: r.skipped });
        return;
      }
      // Avisa o Bing (IndexNow) das matérias novas; o Google acha pelo sitemap.
      const pinged = await pingIndexNow(['/blog', '/sitemap.xml', ...r.created.map((p) => `/blog/${p.slug}`)]);
      sendJson(res, 200, { ok: true, job, date: r.date, created: r.created.length, indexNow: pinged });
      return;
    }
    if (job === 'agentes') {
      const jornal = completarJornal();
      const r = await runDailyAgentRoutine();
      // Indique e Ganhe: comissões com 7 dias vencidos ficam "a pagar" mesmo sem ninguém abrir o painel.
      const indicacoes = await listarParaAdmin(adminDb as unknown as IndicacaoDb, statusPagamentoMercadoPago)
        .then((x) => x.resumo)
        .catch((e) => {
          console.error('cron indicacoes:', e);
          return null;
        });
      // Deixa as fotos reais dos 100 destinos prontas (cache de 30 dias), sem segurar a rotina mais de 25 s.
      const fotos = await fotosDosDestinos(TODOS_OS_SLUGS, 15000)
        .then((f) => Object.values(f).filter(Boolean).length)
        .catch(() => -1);
      sendJson(res, 200, { ok: true, job, result: r, fotosProntas: fotos, indicacoes, jornalCompletado: await jornal });
      return;
    }
    if (job === 'radar') {
      const [r, jornalCompletado] = await Promise.all([rodarRadar(45_000), completarJornal()]);
      sendJson(res, 200, { ok: true, job, ...r, jornalCompletado });
      return;
    }
    sendJson(res, 400, { error: 'Rotina desconhecida.' });
  } catch (error) {
    console.error('cron error:', error);
    sendJson(res, 500, { error: 'Falha na rotina diária.' });
  }
}
