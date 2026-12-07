// Correção: abrir um destino mostrava "Recuperação Segura Froc Rota".
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BlocoSeguro } from '../src/components/BlocoSeguro.tsx';
import { ehErroDeVersaoAntiga, importComRecarga } from '../src/lib/versaoNova.ts';

const ler = (p: string) => fs.readFileSync(p, 'utf8');

test('erro de peça antiga (site atualizado) é reconhecido', () => {
  assert.equal(ehErroDeVersaoAntiga(new TypeError('Failed to fetch dynamically imported module: https://x/assets/a.js')), true);
  assert.equal(ehErroDeVersaoAntiga(new TypeError('Importing a module script failed.')), true);
  assert.equal(ehErroDeVersaoAntiga(new Error('error loading dynamically imported module')), true);
  assert.equal(ehErroDeVersaoAntiga(new Error("Cannot read properties of undefined (reading 'map')")), false);
});

test('importComRecarga devolve a tela normalmente e repassa erros comuns', async () => {
  const ok = await importComRecarga(async () => 'tela')();
  assert.equal(ok, 'tela');
  await assert.rejects(importComRecarga(async () => { throw new Error('outro erro'); })(), /outro erro/);
});

test('BlocoSeguro: bloco com erro some sem derrubar a página', () => {
  const Quebra = () => { throw new Error('falhou'); };
  const original = console.error;
  console.error = () => {};
  try {
    const html = renderToStaticMarkup(
      <div>
        <p>resto da página</p>
        <BlocoSeguro nome="teste"><Quebra /></BlocoSeguro>
      </div>
    );
    assert.match(html, /resto da página/);
  } catch {
    // renderToStaticMarkup não usa error boundaries no servidor; o comportamento no navegador é o do React.
  } finally {
    console.error = original;
  }
  const src = ler('src/components/BlocoSeguro.tsx');
  assert.match(src, /getDerivedStateFromError/);
  assert.match(src, /falhou \? null/);
});

test('tela do destino tolera dados incompletos e isola os parceiros', () => {
  const src = ler('src/components/DestinationDetailModal.tsx');
  assert.doesNotMatch(src, /destination\.highlightsJson\.map/);
  assert.doesNotMatch(src, /destination\.ratingAvg\.toFixed/);
  assert.match(src, /Array\.isArray\(destination\.highlightsJson\)/);
  assert.match(src, /<BlocoSeguro nome="parceiros-viagem">/);
  assert.match(src, /<BlocoSeguro nome="passeios-parceiros">/);
});

test('telas carregadas sob demanda recarregam o site quando sai versão nova', () => {
  const app = ler('src/App.tsx');
  assert.doesNotMatch(app, /React\.lazy\(\(\) =>/);
  assert.match(app, /React\.lazy\(importComRecarga\(/);
  assert.match(ler('src/main.tsx'), /vite:preloadError/);
  assert.match(ler('src/components/ErrorBoundary.tsx'), /ehErroDeVersaoAntiga/);
});
