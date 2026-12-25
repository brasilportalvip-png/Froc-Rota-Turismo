// App na Play Store: página pública de exclusão de conta e dados do aplicativo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { excluirContaHtml } from '../api/_lib/seo.ts';

test('Excluir conta: página pública explica o caminho, o que apaga e o que fica', () => {
  const h = excluirContaHtml();
  assert.match(h, /Froc Rota Turismo/);
  assert.match(h, /Dados &amp; Segurança/);
  assert.match(h, /EXCLUIR/);
  assert.match(h, /mailto:/);
  assert.match(h, /O que é apagado na hora/);
  assert.match(h, /O que fica guardado/);
  const v = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as { rewrites: { source: string; destination: string }[] };
  const i = v.rewrites.findIndex((r) => r.source === '/excluir-conta');
  assert.equal(v.rewrites[i]?.destination, '/api/seo?route=excluir-conta');
  assert.ok(i < v.rewrites.findIndex((r) => r.source === '/(.*)'), 'antes da regra geral');
});

test('Aplicativo: idioma português e o modo sem internet não engole a página de exclusão', () => {
  const c = fs.readFileSync('vite.config.ts', 'utf8');
  assert.match(c, /lang: 'pt-BR'/);
  assert.match(c, /termos-de-uso\|excluir-conta/);
});

test('Site ligado ao app: as duas chaves públicas (Google e envio) no endereço que o Android confere', () => {
  const [a] = JSON.parse(fs.readFileSync('public/.well-known/assetlinks.json', 'utf8'));
  assert.deepEqual(a.relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(a.target.package_name, 'com.portalvipbrasil.frocrotaturismo');
  assert.equal(a.target.sha256_cert_fingerprints.length, 2);
  for (const f of a.target.sha256_cert_fingerprints) assert.match(f, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  assert.match(a.target.sha256_cert_fingerprints[0], /^89:A7:1B:B1:.*:0C:11$/);
});
