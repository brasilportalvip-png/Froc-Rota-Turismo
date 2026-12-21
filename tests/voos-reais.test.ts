import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { lerCotacoes, normalizarSkyscanner, precoEmCentavos } from '../api/_lib/skyscanner.ts';
import { diasEmVolta } from '../api/_lib/travel.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const conteudo = {
  results: {
    itineraries: {
      'it-1': {
        legIds: ['leg-1'],
        pricingOptions: [
          { price: { amount: '1483000', unit: 'PRICE_UNIT_MILLI' }, agentIds: ['azul'], items: [{ agentId: 'azul', deepLink: 'https://skyscanner.net/comprar-azul' }] },
          { price: { amount: '1399000', unit: 'PRICE_UNIT_MILLI' }, agentIds: ['123'], items: [{ agentId: '123', deepLink: 'https://skyscanner.net/comprar-123' }] },
        ],
      },
      'it-sem-link': { legIds: ['leg-1'], pricingOptions: [{ price: { amount: '900000', unit: 'PRICE_UNIT_MILLI' }, items: [{}] }] },
    },
    legs: {
      'leg-1': {
        originPlaceId: 'p-gru',
        destinationPlaceId: 'p-nat',
        departureDateTime: { year: 2027, month: 1, day: 26, hour: 6, minute: 5 },
        arrivalDateTime: { year: 2027, month: 1, day: 26, hour: 11, minute: 40 },
        durationInMinutes: 335,
        stopCount: 1,
        segmentIds: ['s1', 's2'],
      },
    },
    segments: {
      s1: { originPlaceId: 'p-gru', destinationPlaceId: 'p-bsb', departureDateTime: { year: 2027, month: 1, day: 26, hour: 6, minute: 5 }, arrivalDateTime: { year: 2027, month: 1, day: 26, hour: 7, minute: 45 }, durationInMinutes: 100, marketingFlightNumber: '1234', marketingCarrierId: 'c-g3' },
      s2: { originPlaceId: 'p-bsb', destinationPlaceId: 'p-nat', departureDateTime: { year: 2027, month: 1, day: 26, hour: 8, minute: 50 }, arrivalDateTime: { year: 2027, month: 1, day: 26, hour: 11, minute: 40 }, durationInMinutes: 170, marketingFlightNumber: '1500', marketingCarrierId: 'c-g3' },
    },
    places: {
      'p-gru': { name: 'Guarulhos', iata: 'GRU', parentId: 'c-sao' },
      'c-sao': { name: 'São Paulo', type: 'PLACE_TYPE_CITY', iata: 'SAO' },
      'p-bsb': { name: 'Brasília', iata: 'BSB' },
      'p-nat': { name: 'Natal', iata: 'NAT' },
    },
    carriers: { 'c-g3': { name: 'GOL', iata: 'G3', displayCode: 'G3' } },
    agents: { azul: { name: 'Azul' }, '123': { name: '123milhas' } },
  },
};

test('Skyscanner: voo real com o link de compra da opção mais barata e quem vende', () => {
  const [o, ...resto] = normalizarSkyscanner(conteudo);
  assert.equal(resto.length, 0, 'opção sem link de compra é descartada');
  assert.equal(o.finalClientCents, 139900);
  assert.equal(o.platformFeeCents, 0, 'sem taxa Froc em cima do preço do parceiro');
  assert.equal(o.deepLink, 'https://skyscanner.net/comprar-123');
  assert.equal(o.vendidoPor, '123milhas');
  assert.equal(o.airline, 'GOL');
  assert.equal(o.slices[0].originCity, 'São Paulo');
  assert.equal(o.slices[0].stops, 1);
  assert.equal(o.slices[0].layovers[0].airport, 'BSB');
  assert.equal(o.slices[0].layovers[0].durationMin, 65);
  assert.deepEqual(o.flightNumbers, ['G31234', 'G31500']);
  assert.equal(o.departureAt, '2027-01-26T06:05:00');
});

test('Skyscanner: preços em milésimos, centavos ou reais; nada sem preço', () => {
  assert.equal(precoEmCentavos({ amount: '1483000', unit: 'PRICE_UNIT_MILLI' }), 148300);
  assert.equal(precoEmCentavos({ amount: '148300', unit: 'PRICE_UNIT_CENTI' }), 148300);
  assert.equal(precoEmCentavos({ amount: '1483', unit: 'PRICE_UNIT_WHOLE' }), 148300);
  assert.equal(precoEmCentavos({ amount: '0' }), 0);
  assert.equal(normalizarSkyscanner(undefined).length, 0);
});

test('Semáforo: 3 dias antes e 3 depois da data ESCOLHIDA (26/01 → 23/01 a 29/01), menor preço de cada dia', () => {
  assert.deepEqual(diasEmVolta('2027-01-26', '2026-12-21'), ['2027-01-23', '2027-01-24', '2027-01-25', '2027-01-26', '2027-01-27', '2027-01-28', '2027-01-29']);
  assert.deepEqual(diasEmVolta('2026-12-23', '2026-12-21'), ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']);
  const m = lerCotacoes({
    results: {
      quotes: {
        a: { minPrice: { amount: '612', unit: 'PRICE_UNIT_WHOLE' }, outboundLeg: { departureDateTime: { year: 2027, month: 1, day: 26 } } },
        b: { minPrice: { amount: '540', unit: 'PRICE_UNIT_WHOLE' }, outboundLeg: { departureDateTime: { year: 2027, month: 1, day: 26 } } },
        c: { minPrice: { amount: '700', unit: 'PRICE_UNIT_WHOLE' }, outboundLeg: { departureDateTime: { year: 2027, month: 1, day: 27 } } },
      },
    },
  });
  assert.equal(m.get('2027-01-26'), 54000);
  assert.equal(m.get('2027-01-27'), 70000);
});

test('Sem a chave do Skyscanner: nenhum preço e nenhuma companhia fictícia', async () => {
  delete process.env.SKYSCANNER_API_KEY;
  process.env.DUFFEL_ACCESS_TOKEN = 'duffel_test_x';
  const { searchLiveFlightsIfConfigured, precosDosDiasVizinhos } = await import('../api/_lib/travel.ts');
  const r = await searchLiveFlightsIfConfigured({ originIata: 'SAO', destinationIata: 'NAT', departureDate: '2027-01-26', adults: 2 });
  assert.equal(r.connected, false);
  assert.equal(r.offers.length, 0);
  assert.doesNotMatch(String(r.message), /Duffel|teste|fictíci/i);
  const s = await precosDosDiasVizinhos({ originIata: 'SAO', destinationIata: 'NAT', departureDate: '2027-01-26' });
  assert.equal(s.available, false);
  delete process.env.DUFFEL_ACCESS_TOKEN;
});

test('Tela: sem campo "Até R$", sem "atendente confirma o voo", sem modo teste; semáforo e voos só da pesquisa atual', () => {
  const t = ler('src/components/TravelAndConciergeSection.tsx');
  assert.doesNotMatch(t, /Até R\$/);
  assert.doesNotMatch(t, /maxPriceBrl/);
  assert.doesNotMatch(t, /atendente confirma/i);
  assert.doesNotMatch(t, /mode === 'test'/);
  assert.match(t, /semaforo\.rota === rotaAtual/);
  assert.match(t, /flightResponse\.chave === chaveAtual/);
  assert.match(t, /window\.open\(oferta\.deepLink/);
  const f = ler('src/components/FlightOffers.tsx');
  assert.doesNotMatch(f, /Quero este voo/);
  const ai = ler('api/_lib/ai.ts');
  assert.match(ai, /NÃO vende nem emite passagens/);
});
