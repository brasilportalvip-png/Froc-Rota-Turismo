import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { bookingCjConfigurado, linkBookingCj, linksBookingDoDestino, urlBooking } from '../api/_lib/booking-cj.ts';
import { AWIN_AFFILIATE_ID, AWIN_PARCEIROS, linkAwin, parceirosAwin } from '../src/lib/afiliados.ts';

const read = (p: string) => fs.readFileSync(p, 'utf8');

function comEnv<T>(vars: Record<string, string | undefined>, fn: () => T): T {
  const antes: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    antes[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  try {
    return fn();
  } finally {
    for (const k of Object.keys(antes)) {
      if (antes[k] === undefined) delete process.env[k];
      else process.env[k] = antes[k];
    }
  }
}

test('Booking.com (CJ): sem os números, nada aparece; com eles, link click-PID-AID com a busca do destino', () => {
  comEnv({ CJ_PID: undefined, CJ_BOOKING_AID: undefined }, () => {
    assert.equal(bookingCjConfigurado(), false);
    assert.deepEqual(linksBookingDoDestino({ slug: 'bonito', cidade: 'Bonito' }), {});
  });
  comEnv({ CJ_PID: '1234567', CJ_BOOKING_AID: '7654321' }, () => {
    const l = linkBookingCj({ slug: 'bonito', cidade: 'Bonito', tipo: 'hospedagem', checkin: '2027-01-10', checkout: '2027-01-12', adultos: 3 });
    assert.ok(l);
    const u = new URL(String(l));
    assert.equal(u.host, 'www.tkqlhce.com');
    assert.equal(u.pathname, '/click-1234567-7654321');
    assert.equal(u.searchParams.get('sid'), 'froc-bonito-hospedagem');
    const destino = new URL(String(u.searchParams.get('url')));
    assert.equal(destino.host, 'www.booking.com');
    assert.equal(destino.searchParams.get('ss'), 'Bonito, Brasil');
    assert.equal(destino.searchParams.get('checkin'), '2027-01-10');
    assert.equal(destino.searchParams.get('group_adults'), '3');
    assert.equal(Object.keys(linksBookingDoDestino({ slug: 'bonito', cidade: 'Bonito' })).length, 4);
  });
  comEnv({ CJ_PID: 'abc', CJ_BOOKING_AID: '7654321' }, () => assert.equal(bookingCjConfigurado(), false));
});

test('Booking.com: datas inválidas ou invertidas não vão para a busca', () => {
  const u = new URL(urlBooking({ tipo: 'hospedagem', cidade: 'Paraty', checkin: '2027-02-10', checkout: '2027-02-01' }));
  assert.equal(u.searchParams.get('checkin'), null);
  assert.equal(u.searchParams.get('group_adults'), '2');
});

test('Awin: Buser, DeÔnibus, wemobi e Outlet de Passagens com o ID de afiliado certo e link rastreado', () => {
  assert.equal(AWIN_AFFILIATE_ID, '3169538');
  const ids = Object.fromEntries(AWIN_PARCEIROS.map((p) => [p.id, p.awinmid]));
  assert.equal(ids.buser, '121032');
  assert.equal(ids.deonibus, '65292');
  assert.equal(ids.wemobi, '41828');
  assert.equal(ids.outletpassagens, '71273');
  assert.equal(parceirosAwin('onibus').length, 4);
  const wemobi = new URL(linkAwin(AWIN_PARCEIROS.find((p) => p.id === 'wemobi')!, 'froc-viagens'));
  assert.equal(wemobi.searchParams.get('awinmid'), '41828');
  assert.equal(wemobi.searchParams.get('ued'), 'https://www.wemobi.me/');
  const outlet = new URL(linkAwin(AWIN_PARCEIROS.find((p) => p.id === 'outletpassagens')!, 'froc-viagens'));
  assert.equal(outlet.searchParams.get('awinmid'), '71273');
  assert.equal(outlet.searchParams.get('awinaffid'), '3169538');
  assert.equal(outlet.searchParams.get('ued'), null, 'sem página fixa: a Awin usa a página do anunciante');
  const u = new URL(linkAwin(AWIN_PARCEIROS[0], 'froc-bonito'));
  assert.equal(u.origin + u.pathname, 'https://www.awin1.com/cread.php');
  assert.equal(u.searchParams.get('awinmid'), '121032');
  assert.equal(u.searchParams.get('awinaffid'), '3169538');
  assert.equal(u.searchParams.get('ued'), 'https://www.buser.com.br/');
  assert.equal(u.searchParams.get('clickref'), 'froc-bonito');
});

test('Telas: "Onde ficar e como chegar" no destino, ônibus na área de viagens, links patrocinados', () => {
  const modal = read('src/components/DestinationDetailModal.tsx');
  assert.match(modal, /<ParceirosViagem slug=\{destination\.slug\} cidade=\{destination\.name\} \/>/);
  const pv = read('src/components/ParceirosViagem.tsx');
  assert.match(pv, /\/api\/hospedagens\?d=/);
  assert.match(pv, /data-nosnippet/);
  assert.equal((pv.match(/rel="sponsored noopener noreferrer"/g) || []).length, 6);
  const viagens = read('src/components/TravelAndConciergeSection.tsx');
  assert.match(viagens, /parceirosAwin\('onibus'\)/);
  assert.match(viagens, /rel="sponsored noopener noreferrer"/);
});

test('GetYourGuide: campanha por destino (froc-<destino>)', () => {
  const g = read('src/components/PasseiosParceiros.tsx');
  assert.match(g, /data-gyg-cmp=\{campanhaGyg\(slug\)\}/);
  assert.match(g, /linkGetYourGuide\(cidade, slug\)/);
});

test('API e Vercel: rota /api/hospedagens ligada e não indexável', () => {
  const c = read('api/catalog.ts');
  assert.match(c, /route === '\/hospedagens'/);
  assert.match(c, /X-Robots-Tag', 'noindex, nofollow'/);
  const v = JSON.parse(read('vercel.json')) as { rewrites: Array<{ source: string; destination: string }> };
  const r = v.rewrites.find((x) => x.source === '/api/hospedagens');
  assert.equal(r?.destination, '/api/catalog?route=/hospedagens');
  assert.ok(v.rewrites.findIndex((x) => x.source === '/api/hospedagens') < v.rewrites.findIndex((x) => x.source === '/(.*)'));
});

test('SEO: oferta que saiu do ar redireciona (301) para o destino em vez de dar 404 no Google', () => {
  const s = read('api/seo.ts');
  assert.match(s, /const destino = await destinoDeOfertaForaDoAr\(slug, data\.destinations\);/);
  assert.match(s, /res\.statusCode = 301;/);
  assert.match(s, /\/destinos\/\$\{d\.slug\}/);
});
