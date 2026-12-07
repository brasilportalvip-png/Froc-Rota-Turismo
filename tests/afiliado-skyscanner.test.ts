// Skyscanner (Impact): link rastreado com página de destino e origem do clique.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { linkSkyscanner, SKYSCANNER_LINK_BASE, urlSkyscannerVoos } from '../src/lib/afiliados.ts';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

test('link de rastreamento é o da conta Froc Rota na Impact', () => {
  assert.equal(SKYSCANNER_LINK_BASE, 'https://skyscanner.pxf.io/c/8372535/1027991/13416');
});

test('trecho já escolhido quando há dois aeroportos válidos', () => {
  assert.equal(urlSkyscannerVoos('gru', 'REC'), 'https://www.skyscanner.com.br/flights/GRU/REC/');
  assert.equal(urlSkyscannerVoos('GRU', 'GRU'), 'https://www.skyscanner.com.br/');
  assert.equal(urlSkyscannerVoos('São Paulo', 'REC'), 'https://www.skyscanner.com.br/');
  assert.equal(urlSkyscannerVoos(), 'https://www.skyscanner.com.br/');
});

test('deep link (u) codificado e subId1 limpo', () => {
  const url = new URL(linkSkyscanner('https://www.skyscanner.com.br/flights/GRU/REC/', 'froc-viagens-voos'));
  assert.equal(`${url.origin}${url.pathname}`, SKYSCANNER_LINK_BASE);
  assert.equal(url.searchParams.get('u'), 'https://www.skyscanner.com.br/flights/GRU/REC/');
  assert.equal(url.searchParams.get('subId1'), 'froc-viagens-voos');
  const sujo = new URL(linkSkyscanner('https://www.skyscanner.com.br/', 'froc-<script>"x'));
  assert.equal(sujo.searchParams.get('subId1'), 'froc-scriptx');
});

test('aparece na área de passagens e na página do destino, como link patrocinado', () => {
  const viagens = ler('src/components/TravelAndConciergeSection.tsx');
  assert.match(viagens, /data-testid="skyscanner-trecho"/);
  assert.match(viagens, /linkSkyscanner\(urlSkyscannerVoos\(originIata, destIata\), 'froc-viagens-voos'\)/);
  const pv = ler('src/components/ParceirosViagem.tsx');
  assert.match(pv, /data-testid="skyscanner-destino"/);
  assert.match(pv, /linkSkyscanner\(urlSkyscannerVoos\(\), `froc-\$\{slug\}`\)/);
});
