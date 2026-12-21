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
  assert.equal(urlSkyscannerVoos('gru', 'REC'), 'https://www.skyscanner.com.br/transport/flights/gru/rec/');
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
  assert.match(viagens, /urlSkyscannerVoos\(originIata, destIata, departureDate, tripType === 'round_trip' \? returnDate : undefined, Number\(adults\)\),\s*'froc-viagens-voos'/);
  const pv = ler('src/components/ParceirosViagem.tsx');
  assert.match(pv, /data-testid="skyscanner-destino"/);
  assert.match(pv, /linkSkyscanner\(urlSkyscannerVoos\(\), `froc-\$\{slug\}`\)/);
});

test('link com data: abre o Skyscanner no trecho, nas datas e com os passageiros escolhidos', () => {
  assert.equal(
    urlSkyscannerVoos('SAO', 'NAT', '2027-01-26', undefined, 2),
    'https://www.skyscanner.com.br/transport/flights/saoa/nat/270126/?adultsv2=2&cabinclass=economy&rtn=0'
  );
  assert.equal(
    urlSkyscannerVoos('GRU', 'NAT', '2027-01-26', '2027-02-02', 1),
    'https://www.skyscanner.com.br/transport/flights/gru/nat/270126/270202/?adultsv2=1&cabinclass=economy&rtn=1'
  );
});

test('cidades com vários aeroportos usam o código de cidade do Skyscanner (SAO = saoa, RIO = rioa)', () => {
  assert.match(urlSkyscannerVoos('RIO', 'SAO', '2027-03-10'), /\/transport\/flights\/rioa\/saoa\/270310\//);
  assert.match(urlSkyscannerVoos('NAT', 'PAR'), /\/transport\/flights\/nat\/pari\/$/);
});
