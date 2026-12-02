import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import test from 'node:test';
import { verifyMercadoPagoWebhookSignature } from '../api/_lib/payment.ts';
import { isAllowedOrigin } from '../api/_lib/security.ts';

const read = (p: string) => fs.readFileSync(p, 'utf8');

function assinar(secret: string, manifest: string) {
  return crypto.createHmac('sha256', secret).update(manifest).digest('hex');
}

test('Webhook MP: aceita aviso sem x-request-id (manifesto sem o trecho) e id alfanumérico em minúsculas', () => {
  const prev = process.env.MERCADOPAGO_WEBHOOK_SECRET;
  process.env.MERCADOPAGO_WEBHOOK_SECRET = 'segredo_teste_auditoria_123';
  try {
    const ts = String(Math.floor(Date.now() / 1000));
    const semReq = assinar(process.env.MERCADOPAGO_WEBHOOK_SECRET, `id:998877;ts:${ts};`);
    assert.equal(
      verifyMercadoPagoWebhookSignature({ xSignatureHeader: `ts=${ts},v1=${semReq}`, dataId: '998877', enforceReplayWindow: true }),
      true
    );
    const alfa = assinar(process.env.MERCADOPAGO_WEBHOOK_SECRET, `id:2c93808abc;request-id:r1;ts:${ts};`);
    assert.equal(
      verifyMercadoPagoWebhookSignature({
        xSignatureHeader: `ts=${ts},v1=${alfa}`,
        xRequestIdHeader: 'r1',
        dataId: '2C93808ABC',
        enforceReplayWindow: true,
      }),
      true
    );
    // Assinatura errada continua recusada.
    assert.equal(
      verifyMercadoPagoWebhookSignature({ xSignatureHeader: `ts=${ts},v1=${'0'.repeat(64)}`, dataId: '998877', enforceReplayWindow: true }),
      false
    );
  } finally {
    if (prev === undefined) delete process.env.MERCADOPAGO_WEBHOOK_SECRET;
    else process.env.MERCADOPAGO_WEBHOOK_SECRET = prev;
  }
});

test('CORS: só o próprio projeto na Vercel (produção e prévias), não qualquer site .vercel.app', () => {
  assert.equal(isAllowedOrigin('https://froc-rota-turismo.vercel.app'), true);
  assert.equal(isAllowedOrigin('https://froc-rota-turismo-git-main-brasilportalvip.vercel.app'), true);
  assert.equal(isAllowedOrigin('https://site-malicioso.vercel.app'), false);
  assert.equal(isAllowedOrigin('https://example.com'), false);
});

test('Cancelamento: transação confere a situação antes de gravar (sem vagas/estorno em dobro)', () => {
  const b = read('api/bookings.ts');
  assert.match(b, /const fresh = await tx\.get\(bookingRef\)/);
  assert.match(b, /String\(fresh\.data\(\)\?\.status\) !== booking\.status/);
  assert.match(b, /BOOKING_CHANGED/);
  assert.match(b, /PAYMENT_DISPUTED/);
});

test('Reserva: horários vencidos não travam a oferta (só contam horários futuros com vaga)', () => {
  const b = read('api/bookings.ts');
  assert.match(b, /String\(d\.data\(\)\.date \?\? ''\) >= hojeBr/);
  assert.doesNotMatch(b, /where\('listingId', '==', Number\(listingId\)\)\.limit\(1\)\.get\(\)\)\.empty/);
});

test('Mercado Pago: toda chamada tem tempo-limite (a função não fica presa)', () => {
  const mp = read('api/_lib/mp-marketplace.ts');
  assert.equal((mp.match(/AbortSignal\.timeout\(MP_TIMEOUT_MS\)/g) || []).length, 4);
  assert.match(read('api/_lib/payment.ts'), /checkout\/preferences[\s\S]*AbortSignal\.timeout/);
  assert.match(read('api/_lib/oauth.ts'), /oauth\/token[\s\S]*AbortSignal\.timeout/);
});

test('Painel do anunciante: não carrega usuários, reservas e avaliações do site inteiro', () => {
  const m = read('api/merchant.ts');
  assert.doesNotMatch(m, /getAllDocs<[^>]*>\('users'\)/);
  assert.doesNotMatch(m, /getAllDocs<[^>]*>\('bookings'\)/);
  assert.doesNotMatch(m, /getAllDocs<[^>]*>\('reviews'\)/);
  assert.match(m, /where\('listingId', 'in'/);
});

test('Anunciante: horário com data válida e futura; preço mínimo, promoção menor e anúncio excluído travado', () => {
  const m = read('api/merchant.ts');
  assert.match(m, /dataValida\(dataSlot\) \|\| dataSlot < hojeBrasil\(\)/);
  assert.match(m, /O preço promocional precisa ser menor que o preço normal/);
  assert.match(m, /Number\(priceBrl\) >= 10/);
  assert.match(m, /Math\.min\(365, Math\.floor\(Number\(body\.renewDays\)/);
  assert.ok((m.match(/existing\.status === 'archived'/g) || []).length >= 2);
});

test('Excluir conta: pagamento pendente, contestado ou reembolso aberto bloqueiam a exclusão', () => {
  const t = read('api/tourist.ts');
  assert.match(t, /\['pending_payment', 'disputed', 'refund_requested'\]\.includes/);
});

test('Janela de reserva: data presa ao horário, pessoas no limite e total exato em reais', () => {
  const bm = read('src/components/BookingModal.tsx');
  assert.match(bm, /readOnly=\{temHorario\}/);
  assert.match(bm, /max=\{maxPessoas\}/);
  assert.match(bm, /formatBrlExato\(finalTotalCents\)/);
  assert.match(bm, /minimumFractionDigits: 2/);
});

test('Login: e-mail recém-confirmado renova o token e repete a ação sozinho', () => {
  const ctx = read('src/context/AppContext.tsx');
  assert.match(ctx, /code === 'EMAIL_NOT_VERIFIED'/);
  assert.match(ctx, /getIdToken\(true\)/);
});

test('Avaliações: nota real recalculada, uma por pessoa e nota inicial "Novo"', () => {
  const t = read('api/tourist.ts');
  assert.match(t, /ALREADY_REVIEWED/);
  assert.match(t, /recalcularNotas\(\{ listingId: created\.listingId, destinationId: created\.destinationId \}\)/);
  assert.match(read('api/admin.ts'), /recalcularNotas\(\{ listingId: rev\.listingId, destinationId: rev\.destinationId \}\)/);
  assert.match(read('api/merchant.ts'), /ratingAvg: 0,/);
});

test('Plano suspenso/cancelado pelo admin desliga a cobrança no cartão e cobrança atrasada é devolvida', () => {
  const a = read('api/admin.ts');
  assert.match(a, /cancelCardSubscription\(existing\.mpPreapprovalId\)/);
  const w = read('api/webhooks/mercadopago.ts');
  assert.match(w, /\['suspended', 'cancelled', 'replaced'\]\.includes\(String\(sub\.status\)\)/);
  assert.match(w, /BLOCKED_SUBSCRIPTION_CHARGE_REFUNDED/);
});

test('Identidade: admin não aprova sem nome e CPF; CPF reservado em transação', () => {
  const a = read('api/admin.ts');
  assert.match(a, /ainda não enviou nome e CPF/);
  assert.match(a, /const dono = await adminDb\.runTransaction/);
});

test('Limites anti-abuso no chat, concierge, denúncias, avaliações e alertas', () => {
  const t = read('api/tourist.ts');
  for (const scope of ['chat:new', 'chat:message', 'tourist:concierge', 'tourist:reports', 'tourist:reviews', 'tourist:alerts', 'tourist:documents']) {
    assert.match(t, new RegExp(`checkRateLimit\\(req, res, '${scope}'`), scope);
  }
  assert.match(t, /Use o código de 3 letras do aeroporto/);
  assert.match(t, /a ida precisa ser de hoje em diante/);
});

test('Rotina diária libera reservas vencidas de todas as ofertas', () => {
  assert.match(read('api/_lib/agent-jobs.ts'), /await liberarReservasVencidas\(\)/);
});

test('Página de oferta (Google) mostra o mesmo preço do checkout, com promoção', () => {
  const s = read('api/seo.ts');
  assert.match(s, /function precoAtual/);
  assert.doesNotMatch(s, /brl\(l\.priceCents\)/);
  assert.match(s, /price: \(precoAtual\(l\) \/ 100\)\.toFixed\(2\)/);
});
