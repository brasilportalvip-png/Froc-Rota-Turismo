// Auditoria de dezembro: reservas sem horários, contestação no Mercado Pago e contagem de opiniões.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8');

import * as mod from '../api/_lib/periodos.ts';

test('hospedagem: mesma data não pode ser vendida duas vezes', () => {
  assert.equal(mod.periodosSeCruzam('2027-01-10', '2027-01-13', '2027-01-12', '2027-01-15'), true);
  assert.equal(mod.periodosSeCruzam('2027-01-10', '2027-01-13', '2027-01-08', '2027-01-11'), true);
  assert.equal(mod.periodosSeCruzam('2027-01-10', '2027-01-13', '2027-01-11', '2027-01-12'), true);
  // a saída de um é a entrada do outro: pode
  assert.equal(mod.periodosSeCruzam('2027-01-10', '2027-01-13', '2027-01-13', '2027-01-15'), false);
  assert.equal(mod.periodosSeCruzam('2027-01-10', '2027-01-13', '2027-01-05', '2027-01-10'), false);
  // reserva antiga sem data de saída conta como uma diária
  assert.equal(mod.periodosSeCruzam('2027-01-10', null, '2027-01-10', '2027-01-11'), true);
  assert.equal(mod.periodosSeCruzam('2027-01-10', null, '2027-01-11', '2027-01-12'), false);
});

test('só reservas vivas seguram a vaga', () => {
  const agora = '2027-01-01T12:00:00.000Z';
  assert.equal(mod.reservaSeguraVaga({ status: 'confirmed' }, agora), true);
  assert.equal(mod.reservaSeguraVaga({ status: 'disputed' }, agora), true);
  assert.equal(mod.reservaSeguraVaga({ status: 'pending_payment', expiresAt: '2027-01-01T12:20:00.000Z' }, agora), true);
  assert.equal(mod.reservaSeguraVaga({ status: 'pending_payment', expiresAt: '2027-01-01T11:00:00.000Z' }, agora), false);
  for (const s of ['cancelled', 'expired', 'refunded', 'refund_requested']) assert.equal(mod.reservaSeguraVaga({ status: s }, agora), false);
});

test('reserva sem horários confere as reservas existentes dentro da transação', () => {
  const src = ler('api/bookings.ts');
  assert.match(src, /tx\.get\(adminDb\.collection\('bookings'\)\.where\('listingId', '==', listing\.id\)\)/);
  assert.match(src, /throw new Error\('DATES_TAKEN'\)/);
  assert.match(src, /ocupadas \+ guests > Number\(listing\.capacity/);
  assert.match(src, /code: 'DATES_TAKEN'/);
});

test('webhook: contestação ganha volta a confirmar e nunca devolve o pagamento da própria reserva', () => {
  const src = ler('api/webhooks/mercadopago.ts');
  assert.match(src, /mpStatus === 'approved' && mesmoPagamento && booking\.status === 'disputed'/);
  assert.match(src, /const pagamentoRepetido = mesmoPagamento;/);
  assert.match(src, /\['refund_requested', 'disputed'\]\.includes\(booking\.status\)/);
});

test('opiniões não são contadas em dobro e avaliação em análise não aparece', () => {
  const src = ler('src/components/DestinationDetailModal.tsx');
  assert.doesNotMatch(src, /qtdOpinioes \+ reviews\.length/);
  assert.match(src, /Math\.max\(qtdOpinioes, reviews\.length\)/);
  for (const f of ['src/components/DestinationDetailModal.tsx', 'src/components/ListingDetailModal.tsx']) {
    assert.match(ler(f), /res\.review\?\.hidden \|\| res\.message/);
  }
});
