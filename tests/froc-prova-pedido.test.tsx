import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const ler = (p: string) => fs.readFileSync(p, 'utf8');

test('PEDIDO: texto de onibus alterado para Prefere viajar de ônibus', () => {
  const conteudo = ler('src/components/TravelAndConciergeSection.tsx');
  assert.match(conteudo, /Prefere viajar de ônibus\?/);
});
