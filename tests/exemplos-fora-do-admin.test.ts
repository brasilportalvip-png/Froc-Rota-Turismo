// Empresas de exemplo (criadas na montagem do site, sem dono e com CNPJ inventado) fora do Admin e do ar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ehParceiroReal } from '../api/_lib/parceiro-real.ts';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('só empresa com conta de verdade é parceiro real', () => {
  assert.equal(ehParceiroReal({ userUid: 'abc123' }), true);
  assert.equal(ehParceiroReal({ userUid: '' }), false);
  assert.equal(ehParceiroReal({ userUid: '   ' }), false);
  assert.equal(ehParceiroReal({}), false);
  assert.equal(ehParceiroReal(null), false);
});

test('Admin não lista nem aprova empresa de exemplo', () => {
  const admin = ler('api/admin.ts');
  assert.match(admin, /code: 'DEMO_MERCHANT'/);
  assert.doesNotMatch(admin, /Parceiro de exemplo \(sem conta\): mantém a regra antiga/);
  assert.match(admin, /merchants: reais, listings: anuncios/);
  assert.match(admin, /allMerchants\.filter\(\(m\) => ehParceiroReal\(m\)\)/);
});

test('página do destino só mostra ofertas de parceiros reais', () => {
  const catalog = ler('api/catalog.ts');
  assert.match(catalog, /brutos\.filter\(\(l\) => reais\.has\(Number\(l\.merchantId\)\)\)/);
});

test('painel mostra situação em português e aviso quando não há anunciantes', () => {
  const painel = ler('src/components/AdminMasterPanel.tsx');
  assert.match(painel, /data-testid="sem-anunciantes"/);
  assert.match(painel, /manual_review: 'Em análise manual'/);
});
