// Chave liga/desliga dos posts diários (Painel Admin → Jornal).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { interpretarConfigJornal } from '../api/_lib/config-jornal-regra.ts';

// Windows grava as quebras de linha como \r\n: normaliza para os testes valerem nos dois sistemas.
const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('sem configuração salva o jornal continua ligado; só desliga com false explícito', () => {
  assert.equal(interpretarConfigJornal(null).postsDiariosAtivos, true);
  assert.equal(interpretarConfigJornal({}).postsDiariosAtivos, true);
  assert.equal(interpretarConfigJornal({ postsDiariosAtivos: true }).postsDiariosAtivos, true);
  assert.equal(interpretarConfigJornal({ postsDiariosAtivos: false }).postsDiariosAtivos, false);
  const c = interpretarConfigJornal({ postsDiariosAtivos: false, atualizadoEm: '2026-12-07T10:00:00.000Z', atualizadoPor: 'dono@x.com' });
  assert.equal(c.atualizadoPor, 'dono@x.com');
});

test('desligado bloqueia TODOS os caminhos de geração automática', () => {
  const editorial = ler('api/_lib/editorial.ts');
  const ini = editorial.indexOf('export async function runDailyFivePostsBatch');
  const trecho = editorial.slice(ini, ini + 600);
  assert.match(trecho, /lerConfigJornal\(\)\)\.postsDiariosAtivos/);
  assert.ok(trecho.indexOf('lerConfigJornal') < trecho.indexOf("collection('posts')"), 'a chave é conferida antes de qualquer geração');

  const cron = ler('api/cron.ts');
  assert.match(cron, /'desligado' in r && r\.desligado/);

  const admin = ler('api/admin.ts');
  assert.match(admin, /route === '\/admin\/posts\/settings'/);
  assert.match(admin, /code: 'DAILY_POSTS_DISABLED'/);
  assert.match(admin, /requireAdminContext\(req, res, 'editorial'\);\n    if \(!ctx\) return;\n    try \{\n      const body = await parseJsonBody<\{ postsDiariosAtivos\?: unknown \}>/);
  assert.match(admin, /EDITORIAL_DAILY_POSTS_DISABLED/);
});

test('Painel Admin mostra a chave e a aba de reservas com pendências', () => {
  const painel = ler('src/components/AdminMasterPanel.tsx');
  assert.match(painel, /role="switch"/);
  assert.match(painel, /'\/api\/admin\/posts\/settings'/);
  assert.match(painel, /disabled=\{jornal\?\.postsDiariosAtivos === false\}/);
  assert.match(painel, /data-testid="admin-reservas"/);
  assert.match(painel, /refund_requested: \{ texto: 'Reembolso a fazer'/);
  assert.match(painel, /disputed: \{ texto: 'Contestada no Mercado Pago'/);
});
