import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { AWIN_PARCEIROS, linkAwin, parceirosAwin } from '../src/lib/afiliados.ts';

test('Avianca BR (Awin 123822) entra como companhia aérea parceira com link rastreado', () => {
  const av = AWIN_PARCEIROS.find((p) => p.id === 'avianca');
  assert.ok(av);
  assert.equal(av.awinmid, '123822');
  assert.equal(av.categoria, 'aereo');
  const u = new URL(linkAwin(av, 'froc-viagens-voos'));
  assert.equal(u.searchParams.get('awinmid'), '123822');
  assert.equal(u.searchParams.get('awinaffid'), '3169538');
  assert.equal(u.searchParams.get('ued'), 'https://www.avianca.com/pt/');
});

test('Só companhias aprovadas aparecem (Decolar e LATAM ainda não)', () => {
  const ids = parceirosAwin('aereo').map((p) => p.id);
  assert.deepEqual(ids, ['avianca', 'azul', 'gol']);
  for (const pendente of ['102459', '60535']) {
    assert.equal(AWIN_PARCEIROS.some((p) => p.awinmid === pendente), false, pendente);
  }
  assert.equal(parceirosAwin('onibus').length, 2);
});

test('Área de viagens mostra "Companhias aéreas parceiras" com link patrocinado e aviso', () => {
  const v = fs.readFileSync('src/components/TravelAndConciergeSection.tsx', 'utf8');
  assert.match(v, /parceirosAwin\('aereo'\)\.length > 0 &&/);
  assert.match(v, /data-testid="viagens-aereas"/);
  assert.match(v, /linkAwin\(p, 'froc-viagens-voos'\)/);
});

test('GOL (Awin 32843, aprovada em 11/12/2026): voos nacionais com link rastreado, também em "Voos para" de cada destino', () => {
  const gol = AWIN_PARCEIROS.find((p) => p.id === 'gol');
  assert.ok(gol);
  assert.equal(gol.awinmid, '32843');
  assert.equal(gol.categoria, 'aereo');
  assert.equal(gol.nacional, true);
  const u = new URL(linkAwin(gol, 'froc-bonito'));
  assert.equal(u.origin + u.pathname, 'https://www.awin1.com/cread.php');
  assert.equal(u.searchParams.get('awinmid'), '32843');
  assert.equal(u.searchParams.get('awinaffid'), '3169538');
  assert.equal(u.searchParams.get('ued'), 'https://www.voegol.com.br/');
  assert.equal(u.searchParams.get('clickref'), 'froc-bonito');
  assert.deepEqual(parceirosAwin('aereo').filter((p) => p.nacional).map((p) => p.id), ['azul', 'gol']);
});
