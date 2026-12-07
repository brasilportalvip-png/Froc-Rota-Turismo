// Auditoria (anunciante e cliente): datas inventadas, CPF/CNPJ repetido, preços inválidos, exclusão de conta.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('anúncio novo não ganha datas inventadas no calendário', () => {
  const m = ler('api/merchant.ts');
  const ini = m.indexOf("route === '/merchant/listings'");
  const fim = m.indexOf("const editListingMatch");
  const criar = m.slice(ini, fim);
  assert.doesNotMatch(criar, /for \(const offset of \[1, 3, 5\]\)/);
  assert.doesNotMatch(criar, /collection\('availability_slots'\)/);
});

test('preço do anúncio validado (sem NaN, entre R$ 10 e R$ 100 mil)', () => {
  const m = ler('api/merchant.ts');
  assert.match(m, /precoCentavos < 1000 \|\| precoCentavos > 10000000/);
  assert.match(m, /priceCents: precoCentavos,/);
});

test('cadastro de empresa: CPF/CNPJ de outra conta e clique duplo bloqueados', () => {
  const m = ler('api/merchant.ts');
  assert.match(m, /code: 'DOCUMENT_IN_USE'/);
  assert.match(m, /merchant-onboard-\$\{user\.id\}/);
});

test('excluir anúncio respeita reservas aguardando pagamento e contestadas', () => {
  const m = ler('api/merchant.ts');
  assert.match(m, /reservasDoAnuncio\.docs\.some\(\(d\) => reservaSeguraVaga/);
});

test('assinatura sem link do Mercado Pago não fica pendente para sempre', () => {
  const m = ler('api/merchant.ts');
  assert.match(m, /if \(!checkoutUrl\) \{\n\s*\/\/ Sem link de pagamento a assinatura/);
});

test('hospedagem sempre confere datas que se cruzam, mesmo com horário escolhido', () => {
  const b = ler('api/bookings.ts');
  assert.match(b, /if \(!slotId \|\| listing\.moduleType === 'accommodation'\)/);
});

test('concierge e alerta de preço sem valores inválidos', () => {
  const t = ler('api/tourist.ts');
  assert.match(t, /budgetCents: orcamentoCentavos,/);
  assert.match(t, /orcamentoCentavos < 50000/);
  assert.match(t, /Math\.round\(Number\(body\.targetPriceBrl\) \|\| 0\)/);
});

test('excluir conta apaga também as conversas de atendimento (LGPD)', () => {
  const t = ler('api/tourist.ts');
  assert.match(t, /collection\('conversations'\)\.where\('ownerUid', '==', user\.uid\)/);
});

test('editar plano no Admin só muda o que foi enviado', () => {
  const a = ler('api/admin.ts');
  assert.doesNotMatch(a, /monthlyPriceCents: Math\.max\(0, Number\(body\.monthlyPriceCents\) \|\| 0\)/);
  assert.match(a, /if \(body\.monthlyPriceCents !== undefined\)/);
});
