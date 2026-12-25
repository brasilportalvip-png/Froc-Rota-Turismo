// LGPD: fotos de identidade abandonadas são apagadas e a política lista os parceiros afiliados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

// Regra pura copiada de api/_lib/agent-jobs.ts (o arquivo importa o Firebase e a IA).
function regra(): (p: { createdAt?: string; statusVerificacao?: string | null; agora?: number }) => boolean {
  const src = ler('api/_lib/agent-jobs.ts');
  assert.match(src, /export const PRAZO_FOTOS_ABANDONADAS_MS = 7 \* 86400000;/);
  const ini = src.indexOf('export function fotoIdentidadeAbandonada');
  const fim = src.indexOf('\n}\n', ini) + 2;
  const corpo = src
    .slice(ini, fim)
    .replace('export ', '')
    .replace(/\(params: \{[^)]*\}\): boolean/, '(params)');
  // eslint-disable-next-line no-new-func
  return new Function(`const PRAZO_FOTOS_ABANDONADAS_MS = 7 * 86400000; ${corpo}; return fotoIdentidadeAbandonada;`)();
}

test('foto apagada só depois de 7 dias e nunca com análise em andamento', () => {
  const f = regra();
  const agora = Date.parse('2026-12-20T12:00:00Z');
  assert.equal(f({ createdAt: '2026-12-01T12:00:00Z', statusVerificacao: 'none', agora }), true);
  assert.equal(f({ createdAt: '2026-12-01T12:00:00Z', statusVerificacao: null, agora }), true);
  assert.equal(f({ createdAt: '2026-12-18T12:00:00Z', statusVerificacao: 'none', agora }), false);
  assert.equal(f({ createdAt: '2026-12-01T12:00:00Z', statusVerificacao: 'manual_review', agora }), false);
  assert.equal(f({ createdAt: '2026-12-01T12:00:00Z', statusVerificacao: 'pending', agora }), false);
});

test('limpeza roda na rotina diária', () => {
  assert.match(ler('api/_lib/agent-jobs.ts'), /step\('fotosIdentidadeApagadas', limparFotosIdentidadeAbandonadas\)/);
});

test('política de privacidade lista todos os parceiros afiliados e o prazo das fotos', () => {
  const s = ler('api/_lib/seo.ts');
  for (const p of ['Viator', 'GetYourGuide', 'Booking.com', 'Hoteis.com', 'Skyscanner', 'Azul', 'GOL', 'Avianca', 'Buser', 'DeÔnibus', 'wemobi', 'Outlet de Passagens', 'Melhor Seguro']) {
    assert.ok(s.includes(p), p);
  }
  assert.match(s, /ou em 7 dias, se você começar e não concluir o envio/);
  assert.match(s, /LEGAL_UPDATED = '25\/12\/2026'/);
});
