import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { deveAvisar, menorPreco, rodarRadar } from '../api/_lib/radar.ts';

const ler = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('Radar: pega o dia mais barato', () => {
  assert.deepEqual(menorPreco(new Map([['2027-01-26', 61200], ['2027-01-27', 54000], ['2027-01-28', 0]])), { date: '2027-01-27', cents: 54000 });
  assert.equal(menorPreco(new Map()), null);
});

test('Radar: avisa no alvo ou abaixo; repete só se cair mais ou depois de 3 dias', () => {
  const agora = Date.parse('2027-01-10T12:00:00Z');
  const alvo = { targetPriceBrl: 600, lastNotifiedCents: null, lastNotifiedAt: null };
  assert.equal(deveAvisar(alvo, 60001, agora), false, 'acima do alvo não avisa');
  assert.equal(deveAvisar(alvo, 60000, agora), true);
  const avisado = { targetPriceBrl: 600, lastNotifiedCents: 55000, lastNotifiedAt: '2027-01-09T12:00:00Z' };
  assert.equal(deveAvisar(avisado, 55000, agora), false, 'mesmo preço no dia seguinte não repete');
  assert.equal(deveAvisar(avisado, 52000, agora), true, 'caiu mais: avisa de novo');
  assert.equal(deveAvisar({ ...avisado, lastNotifiedAt: '2027-01-06T12:00:00Z' }, 55000, agora), true, 'passou 3 dias: lembra');
});

test('Radar: sem a chave do Skyscanner não roda nem inventa preço', async () => {
  delete process.env.SKYSCANNER_API_KEY;
  assert.deepEqual(await rodarRadar(), { ativo: false, trechos: 0, alertas: 0, avisos: 0, emails: 0 });
});

test('Radar: rotina diária na Vercel e na /api/cron', () => {
  const v = JSON.parse(ler('vercel.json')) as { crons: Array<{ path: string }> };
  assert.ok(v.crons.some((c) => c.path === '/api/cron/radar'));
  assert.match(ler('api/cron.ts'), /job === 'radar'/);
});

test('Radar: sem a chave, sininho, filtro da madrugada, pop-ups e criação de alerta ficam desligados', () => {
  assert.match(ler('src/components/TravelAndConciergeSection.tsx'), /\{radarLigado && \(\s*<button[\s\S]*?handleQuickFlightAlert/);
  assert.match(ler('src/components/TravelAndConciergeSection.tsx'), /\{radarLigado && \(\s*<label[\s\S]*?Priorizar Radar da Madrugada/);
  assert.match(ler('api/_lib/popups.ts'), /POPUPS_DO_RADAR = \['POP-006', 'POP-007'\]/);
  assert.match(ler('api/_lib/popups.ts'), /radarLigado \|\| !POPUPS_DO_RADAR\.includes/);
  assert.match(ler('api/tourist.ts'), /O Radar de tarifas ainda não está ligado/);
  assert.match(ler('src/components/TouristAccount.tsx'), /data-testid="radar-desligado"/);
});

test('Busca de passagens: origem e destino começam em branco; erro do parceiro nunca vira mensagem de erro', async () => {
  const t = ler('src/components/TravelAndConciergeSection.tsx');
  assert.match(t, /useState\(''\);\s*const \[destIata, setDestIata\] = useState\(''\)/);
  assert.match(t, /Escolha de onde você sai e para onde vai/);
  assert.match(ler('src/components/TouristAccount.tsx'), /alertOrigin, setAlertOrigin\] = useState\(''\)/);
  // Chave errada ou Skyscanner fora do ar: resposta normal com o botão para comparar no parceiro
  process.env.SKYSCANNER_API_KEY = 'chave-invalida';
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response('unauthorized', { status: 401 })) as typeof fetch;
  try {
    const { searchLiveFlightsIfConfigured } = await import('../api/_lib/travel.ts');
    const r = await searchLiveFlightsIfConfigured({ originIata: 'SAO', destinationIata: 'NAT', departureDate: '2027-01-26', adults: 2 });
    assert.equal(r.connected, false);
    assert.match(String(r.message), /Compare os preços reais/);
  } finally {
    globalThis.fetch = real;
    delete process.env.SKYSCANNER_API_KEY;
  }
});
