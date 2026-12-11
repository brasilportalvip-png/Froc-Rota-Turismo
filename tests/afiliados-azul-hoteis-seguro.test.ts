import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { AWIN_PARCEIROS, linkAwin, parceirosAwin } from '../src/lib/afiliados.ts';

const achar = (id: string) => {
  const p = AWIN_PARCEIROS.find((x) => x.id === id);
  assert.ok(p, id);
  return p;
};

test('Azul (Awin 75746): companhia aérea nacional, aparece também nos destinos', () => {
  const azul = achar('azul');
  assert.equal(azul.awinmid, '75746');
  assert.equal(azul.categoria, 'aereo');
  assert.equal(azul.nacional, true);
  assert.deepEqual(parceirosAwin('aereo').filter((p) => p.nacional).map((p) => p.id), ['azul', 'gol']);
  const u = new URL(linkAwin(azul, 'froc-bonito'));
  assert.equal(u.searchParams.get('awinaffid'), '3169538');
  assert.equal(u.searchParams.get('ued'), 'https://www.voeazul.com.br/');
});

test('Hoteis.com (Awin 117697): link leva à busca de hotéis da cidade do destino', () => {
  const h = achar('hoteis');
  assert.equal(h.awinmid, '117697');
  assert.equal(h.categoria, 'hospedagem');
  const u = new URL(linkAwin(h, 'froc-bonito', h.buscaPorCidade?.('Bonito')));
  assert.equal(u.searchParams.get('awinmid'), '117697');
  const destino = new URL(String(u.searchParams.get('ued')));
  assert.equal(destino.host, 'www.hoteis.com');
  assert.equal(destino.searchParams.get('destination'), 'Bonito, Brasil');
});

test('Melhor Seguro (Awin 120992): sem página fixa, vai para a página padrão do anunciante', () => {
  const m = achar('melhorseguro');
  assert.equal(m.awinmid, '120992');
  assert.equal(m.categoria, 'seguro');
  const u = new URL(linkAwin(m, 'froc-viagens-seguro'));
  assert.equal(u.searchParams.get('ued'), null);
  assert.equal(u.searchParams.get('awinaffid'), '3169538');
});

test('Telas: hotéis e voos no destino; seguro viagem na área de viagens', () => {
  const pv = fs.readFileSync('src/components/ParceirosViagem.tsx', 'utf8');
  assert.match(pv, /data-testid="hoteis-links"/);
  assert.match(pv, /data-testid="voos-links"/);
  assert.match(pv, /p\.buscaPorCidade\?\.\(cidade\)/);
  const v = fs.readFileSync('src/components/TravelAndConciergeSection.tsx', 'utf8');
  assert.match(v, /data-testid="viagens-seguro"/);
  assert.match(v, /linkAwin\(p, 'froc-viagens-seguro'\)/);
});
