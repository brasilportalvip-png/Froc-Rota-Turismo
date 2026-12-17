import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { anguloParaDestino } from '../api/_lib/editorial.ts';
import { findDestinoBrasil } from '../api/_lib/brasil-destinos.ts';
import { categoriaPt } from '../src/lib/categorias.ts';

const dest = (slug: string) => findDestinoBrasil(slug)!;

test('Jornal: destino sem mar não ganha matéria de "praias"', () => {
  assert.equal(anguloParaDestino('praias', dest('itatiaia')), 'natureza');
  assert.equal(anguloParaDestino('praias', dest('jalapao')), 'natureza');
  assert.equal(anguloParaDestino('praias', dest('curitiba')), 'natureza');
  assert.equal(anguloParaDestino('praias', dest('morretes')), 'natureza');
  assert.equal(anguloParaDestino('praias', dest('foz-do-iguacu')), 'cachoeiras');
  assert.equal(anguloParaDestino('praias', dest('paraty')), 'praias');
  assert.equal(anguloParaDestino('praias', dest('recife')), 'praias');
  assert.equal(anguloParaDestino('praias', dest('fernando-de-noronha')), 'praias');
  assert.equal(anguloParaDestino('gastronomia', dest('itatiaia')), 'gastronomia');
});

test('Tipo do destino aparece com acento ("Histórico", não "historico")', () => {
  assert.equal(categoriaPt('historico'), 'Histórico');
  assert.equal(categoriaPt('praia'), 'Praia');
  assert.equal(categoriaPt('novo'), 'Novo');
  assert.equal(categoriaPt(undefined), '');
  const modal = fs.readFileSync('src/components/DestinationDetailModal.tsx', 'utf8');
  assert.match(modal, /categoriaPt\(destination\.category\)/);
});

test('Concierge: formulário não vem preenchido com dados de exemplo', () => {
  const s = fs.readFileSync('src/components/TravelAndConciergeSection.tsx', 'utf8');
  assert.match(s, /const \[cOrigin, setCOrigin\] = useState\(''\)/);
  assert.match(s, /const \[cDest, setCDest\] = useState\(''\)/);
  assert.match(s, /const \[cBudget, setCBudget\] = useState\(''\)/);
  assert.match(s, /placeholder="Ex\.: Fernando de Noronha ou Paraty"/);
});

test('Termos de Uso contam ao anunciante: sem plano grátis e sem comissão por reserva', () => {
  const s = fs.readFileSync('api/_lib/seo.ts', 'utf8');
  assert.match(s, /não há plano gratuito/);
  assert.match(s, /não cobra comissão sobre as reservas/);
  assert.doesNotMatch(s, /leilão de comissão|de 14% a 25%/);
});
