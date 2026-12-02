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

test('Só companhias aprovadas aparecem (GOL, Azul, Decolar e LATAM ainda não)', () => {
  const ids = parceirosAwin('aereo').map((p) => p.id);
  assert.deepEqual(ids, ['avianca']);
  for (const pendente of ['32843', '75746', '102459', '60535']) {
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
