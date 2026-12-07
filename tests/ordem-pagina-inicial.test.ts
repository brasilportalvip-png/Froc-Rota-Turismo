// Ordem da página inicial (pedido da dona): 1º passagens, 2º mapa, depois o resto.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('passagens vêm antes do mapa, e o mapa antes dos destinos e do resto', () => {
  const app = ler('src/App.tsx');
  const pos = (s: string) => {
    const i = app.indexOf(s);
    assert.ok(i >= 0, `não achei ${s}`);
    return i;
  };
  const voos = pos('<TravelAndConciergeSection parte="voos" />');
  const mapa = pos('<section id="mapa"');
  const destinos = pos('<section id="destinos"');
  const marketplace = pos('<section id="marketplace"');
  const jornal = pos('<EditorialDailySection');
  const concierge = pos('<TravelAndConciergeSection parte="concierge" />');
  assert.ok(voos < mapa && mapa < destinos && destinos < marketplace && marketplace < jornal && jornal < concierge);
  assert.equal((app.match(/<TravelAndConciergeSection/g) || []).length, 2, 'passagens e concierge aparecem uma vez cada');
});

test('atalhos do topo na mesma ordem: Passagens, Mapa, Jornal', () => {
  const app = ler('src/App.tsx');
  const v = app.indexOf('href="#viagens"');
  const m = app.indexOf('href="#mapa"');
  const j = app.indexOf('href="#publicacoes"');
  assert.ok(v > 0 && v < m && m < j);
});

test('o componente de viagens mostra só a parte pedida', () => {
  const src = ler('src/components/TravelAndConciergeSection.tsx');
  assert.match(src, /parte = 'tudo'/);
  assert.match(src, /\{mostrarVoos && \(\n\s*<section id="viagens"/);
  assert.match(src, /\{mostrarConcierge && \(\n\s*<section id="concierge"/);
});
