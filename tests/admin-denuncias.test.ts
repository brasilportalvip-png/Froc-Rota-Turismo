// Denúncias dos clientes chegam ao Admin, e a equipe consegue tirar (e liberar) um anúncio do ar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('Admin tem aba de denúncias com resolver e descartar', () => {
  const painel = ler('src/components/AdminMasterPanel.tsx');
  assert.match(painel, /data-testid="admin-denuncias"/);
  assert.match(painel, /`\/api\/admin\/reports\/\$\{id\}`, \{ method: 'PATCH'/);
  assert.match(painel, /Tirar anúncio do ar/);
  assert.match(painel, /Liberar anúncio/);
});

test('rota da equipe para tirar/liberar anúncio exige permissão de parceiros e registra auditoria', () => {
  const admin = ler('api/admin.ts');
  const ini = admin.indexOf('const adminListingMatch');
  const trecho = admin.slice(ini, ini + 2500);
  assert.match(trecho, /requireAdminContext\(req, res, 'merchants'\)/);
  assert.match(trecho, /flaggedBy: 'admin'/);
  assert.match(trecho, /ADMIN_LISTING_TAKEN_DOWN/);
  assert.match(trecho, /refreshMerchantListingsVisibility/);
});

test('anúncio retido pela equipe não volta sozinho (pagamento, anunciante ou IA)', () => {
  assert.match(ler('api/_lib/merchant-status.ts'), /retidoPor === 'ia' \|\| retidoPor === 'admin'/);
  assert.match(ler('api/merchant.ts'), /\['ia', 'admin'\]\.includes/);
  assert.match(ler('api/_lib/agent-jobs.ts'), /if \(l\.flaggedBy === 'admin'\) return/);
});

test('anunciante vê o motivo de o anúncio estar fora do ar', () => {
  assert.match(ler('src/components/MerchantPortal.tsx'), /data-testid="motivo-fora-do-ar"/);
});
