import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calculateCommissionSplit, COMISSAO_RESERVA_BPS } from '../api/_lib/payment.ts';
import { ordemDaVitrine } from '../api/_lib/vitrine.ts';

test('Reservas sem comissão: o valor inteiro fica com o anunciante', () => {
  assert.equal(COMISSAO_RESERVA_BPS, 0);
  const s = calculateCommissionSplit({ grossAmountCents: 35000, discountPercent: 0, commissionBps: COMISSAO_RESERVA_BPS });
  assert.equal(s.commissionCents, 0);
  assert.equal(s.netMerchantCents, 35000);
  const b = fs.readFileSync('api/bookings.ts', 'utf8');
  assert.match(b, /commissionBps: COMISSAO_RESERVA_BPS/);
  assert.doesNotMatch(b, /lanceComissaoBps|commissionBidBps/);
  // Com comissão 0 o Mercado Pago não recebe marketplace_fee.
  assert.match(fs.readFileSync('api/_lib/payment.ts', 'utf8'), /params\.marketplaceFeeCents && params\.marketplaceFeeCents > 0/);
});

test('Vitrine sem leilão: patrocinado, destaque, nota, avaliações e mais novo', () => {
  const lista = [
    { id: 'a', ratingAvg: 4.9, reviewCount: 3, createdAt: '2026-12-01' },
    { id: 'b', isFeatured: true, ratingAvg: 4.1 },
    { id: 'c', isSponsored: true },
    { id: 'd', ratingAvg: 4.9, reviewCount: 10, createdAt: '2026-11-01' },
    { id: 'e', createdAt: '2026-12-10' },
    { id: 'f', createdAt: '2026-12-11' },
  ];
  assert.deepEqual([...lista].sort(ordemDaVitrine).map((x) => x.id), ['c', 'b', 'd', 'a', 'f', 'e']);
});

test('Leilão e comissão de 14% a 25% sumiram do site', () => {
  assert.equal(fs.existsSync('api/_lib/leilao.ts'), false);
  assert.equal(fs.existsSync('src/components/LeilaoComissao.tsx'), false);
  for (const f of [
    'api/seo.ts',
    'api/_lib/seo.ts',
    'api/_lib/site-knowledge.ts',
    'api/_lib/prospects.ts',
    'api/_lib/seed.ts',
    'api/merchant.ts',
    'api/catalog.ts',
    'src/components/MerchantPortal.tsx',
    'src/lib/buscaSite.ts',
  ]) {
    const s = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(s, /de 14% a 25%|14% a 25%|leilão de comissão: você|Quem oferece mais comissão|\/merchant\/leilao/i, f);
  }
  const seed = fs.readFileSync('api/_lib/seed.ts', 'utf8');
  assert.match(seed, /migratePlanosSemComissaoV4/);
  assert.match(seed, /'Sem comissão: o valor das reservas é todo seu'/);
});
