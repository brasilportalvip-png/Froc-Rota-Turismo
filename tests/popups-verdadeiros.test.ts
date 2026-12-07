// Pop-ups só com ofertas reais e textos verdadeiros (CDC art. 37 / CONAR).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

function ativos(): Array<{ code: string; title: string; description: string }> {
  const s = ler('api/_lib/popups.ts');
  const out: Array<{ code: string; title: string; description: string }> = [];
  const re = /\{\s*code: '(POP-\d+)',\s*title: '([^']*)',\s*description: '([^']*)'[\s\S]*?active: (true|false)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) if (m[4] === 'true') out.push({ code: m[1], title: m[2], description: m[3] });
  return out;
}

test('nenhum pop-up ativo anuncia empresa de exemplo ou oferta inexistente', () => {
  const proibidos = /Atlântico Náutica|Mesa de Maré|Refúgios Eco|Bistrô Mirante|Solar do Cais|Quartzito|Lancha Privativa|Patrocinado/;
  for (const p of ativos()) assert.doesNotMatch(`${p.title} ${p.description}`, proibidos, p.code);
});

test('nenhum pop-up ativo usa termo técnico interno', () => {
  const tecnico = /Idempotency|Firestore|OAuth|Neon Tropical|200 Agentes|Simulador de Taxa/i;
  for (const p of ativos()) assert.doesNotMatch(`${p.title} ${p.description}`, tecnico, p.code);
});

test('plano básico anunciado com o limite verdadeiro (1 anúncio)', () => {
  const p = ativos().find((x) => x.code === 'POP-047');
  assert.ok(p);
  assert.match(p!.description, /^1 anúncio no ar/);
  assert.doesNotMatch(p!.description, /5 serviços/);
});

test('banco já gravado é corrigido uma vez (migração com marcador)', () => {
  assert.match(ler('api/_lib/popups.ts'), /_meta'\)\.doc\('popups_verdadeiros_v1'\)/);
  assert.match(ler('api/_lib/seed.ts'), /await migrarPopupsVerdadeirosV1\(\);/);
});
