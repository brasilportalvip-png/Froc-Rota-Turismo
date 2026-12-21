/**
 * Skyscanner Travel API (parceiro afiliado): preços REAIS de passagens, das companhias e agências que o Skyscanner compara.
 * - Busca (Live Prices): voos da data escolhida, com o link de compra no site de quem vende (deepLink).
 * - Semáforo (Indicative Prices): menor preço visto pelo Skyscanner em cada dia perto da data escolhida.
 * Chave em SKYSCANNER_API_KEY (Vercel). Sem a chave, o site NÃO mostra preço nenhum (nada de preço inventado).
 */
import type { FlightLayover, FlightSegmentInfo, FlightSlice, NormalizedFlightOffer } from './duffel.js';

const API = 'https://partners.api.skyscanner.net/apiservices/v3';
const MERCADO = { market: 'BR', locale: 'pt-BR', currency: 'BRL' };

export function skyscannerConfigurado(): boolean {
  return Boolean(process.env.SKYSCANNER_API_KEY);
}

export interface OfertaAfiliada extends NormalizedFlightOffer {
  /** Link de compra no site da companhia/agência (vem do Skyscanner, já rastreado para o parceiro). */
  deepLink: string;
  /** Quem vende esta tarifa (ex.: "Azul", "GOL", "123milhas", "Decolar"). */
  vendidoPor: string;
}

interface SkyData {
  year?: number;
  month?: number;
  day?: number;
  hour?: number;
  minute?: number;
}
interface SkyPrice {
  amount?: string;
  unit?: string;
}
interface SkyContent {
  results?: {
    itineraries?: Record<
      string,
      {
        legIds?: string[];
        pricingOptions?: Array<{ price?: SkyPrice; agentIds?: string[]; items?: Array<{ price?: SkyPrice; agentId?: string; deepLink?: string }> }>;
      }
    >;
    legs?: Record<
      string,
      {
        originPlaceId?: string;
        destinationPlaceId?: string;
        departureDateTime?: SkyData;
        arrivalDateTime?: SkyData;
        durationInMinutes?: number;
        stopCount?: number;
        segmentIds?: string[];
      }
    >;
    segments?: Record<
      string,
      {
        originPlaceId?: string;
        destinationPlaceId?: string;
        departureDateTime?: SkyData;
        arrivalDateTime?: SkyData;
        durationInMinutes?: number;
        marketingFlightNumber?: string;
        marketingCarrierId?: string;
        operatingCarrierId?: string;
      }
    >;
    places?: Record<string, { name?: string; iata?: string; type?: string; parentId?: string }>;
    carriers?: Record<string, { name?: string; iata?: string; displayCode?: string }>;
    agents?: Record<string, { name?: string }>;
  };
}

/** Preço do Skyscanner → centavos de real. MILLI = milésimos; CENTI = centavos; WHOLE = reais. */
export function precoEmCentavos(p?: SkyPrice): number {
  const v = Number(p?.amount);
  if (!Number.isFinite(v) || v <= 0) return 0;
  const u = String(p?.unit || '');
  if (u === 'PRICE_UNIT_MILLI') return Math.round(v / 10);
  if (u === 'PRICE_UNIT_CENTI') return Math.round(v);
  if (u === 'PRICE_UNIT_MICRO') return Math.round(v / 10000);
  return Math.round(v * 100);
}

const p2 = (n?: number) => String(n ?? 0).padStart(2, '0');
/** Data/hora local do Skyscanner → "2027-01-26T13:40:00" (hora local do aeroporto, como a tela já usa). */
export function isoLocal(d?: SkyData): string {
  if (!d?.year || !d.month || !d.day) return '';
  return `${d.year}-${p2(d.month)}-${p2(d.day)}T${p2(d.hour)}:${p2(d.minute)}:00`;
}
const minutosEntre = (a: string, b: string) => {
  const ta = Date.parse(`${a}Z`);
  const tb = Date.parse(`${b}Z`);
  return Number.isFinite(ta) && Number.isFinite(tb) ? Math.max(0, Math.round((tb - ta) / 60000)) : 0;
};

/** Converte o resultado do Skyscanner no formato dos cartões de voo. Pura (testável). */
export function normalizarSkyscanner(content: SkyContent | undefined): OfertaAfiliada[] {
  const r = content?.results;
  if (!r?.itineraries) return [];
  const lugar = (id?: string) => r.places?.[id || ''] || {};
  const cidade = (id?: string) => {
    const p = lugar(id);
    const pai = p.parentId ? lugar(p.parentId) : undefined;
    return (pai?.type === 'PLACE_TYPE_CITY' && pai.name) || p.name || p.iata || '';
  };
  const cia = (id?: string) => r.carriers?.[id || ''] || {};
  const out: OfertaAfiliada[] = [];

  for (const [id, it] of Object.entries(r.itineraries)) {
    // Opção mais barata deste voo que tenha link de compra
    let melhor: { cents: number; link: string; agente: string } | null = null;
    for (const po of it.pricingOptions ?? []) {
      const cents = precoEmCentavos(po.price);
      const item = (po.items ?? []).find((x) => x.deepLink);
      if (!cents || !item?.deepLink) continue;
      if (!melhor || cents < melhor.cents) {
        const ag = item.agentId || po.agentIds?.[0] || '';
        melhor = { cents, link: item.deepLink, agente: r.agents?.[ag]?.name || '' };
      }
    }
    if (!melhor) continue;

    const slices: FlightSlice[] = [];
    for (const legId of it.legIds ?? []) {
      const leg = r.legs?.[legId];
      if (!leg) continue;
      const segs = (leg.segmentIds ?? []).map((s) => r.segments?.[s]).filter(Boolean) as NonNullable<NonNullable<SkyContent['results']>['segments']>[string][];
      const segments: FlightSegmentInfo[] = segs.map((s) => {
        const c = cia(s.marketingCarrierId);
        const op = s.operatingCarrierId && s.operatingCarrierId !== s.marketingCarrierId ? cia(s.operatingCarrierId).name || null : null;
        return {
          origin: lugar(s.originPlaceId).iata || '',
          originName: lugar(s.originPlaceId).name || '',
          originCity: cidade(s.originPlaceId),
          destination: lugar(s.destinationPlaceId).iata || '',
          destinationName: lugar(s.destinationPlaceId).name || '',
          destinationCity: cidade(s.destinationPlaceId),
          departureAt: isoLocal(s.departureDateTime),
          arrivalAt: isoLocal(s.arrivalDateTime),
          durationMin: s.durationInMinutes || 0,
          carrier: c.name || '',
          carrierIata: c.iata || c.displayCode || '',
          flightNumber: `${c.displayCode || c.iata || ''}${s.marketingFlightNumber || ''}`,
          operatedBy: op,
          aircraft: null,
          technicalStops: [],
        };
      });
      const layovers: FlightLayover[] = [];
      for (let i = 0; i < segments.length - 1; i++) {
        const a = segments[i];
        const b = segments[i + 1];
        layovers.push({
          airport: a.destination,
          airportName: a.destinationName,
          city: a.destinationCity,
          durationMin: minutosEntre(a.arrivalAt, b.departureAt),
          changeAircraft: a.flightNumber !== b.flightNumber,
          changeAirport: a.destination !== b.origin,
          nextAirport: b.origin,
          overnight: a.arrivalAt.slice(0, 10) !== b.departureAt.slice(0, 10),
        });
      }
      const dep = isoLocal(leg.departureDateTime) || segments[0]?.departureAt || '';
      const arr = isoLocal(leg.arrivalDateTime) || segments[segments.length - 1]?.arrivalAt || '';
      slices.push({
        origin: lugar(leg.originPlaceId).iata || segments[0]?.origin || '',
        originCity: cidade(leg.originPlaceId),
        destination: lugar(leg.destinationPlaceId).iata || segments[segments.length - 1]?.destination || '',
        destinationCity: cidade(leg.destinationPlaceId),
        departureAt: dep,
        arrivalAt: arr,
        durationMin: leg.durationInMinutes || minutosEntre(dep, arr),
        stops: leg.stopCount ?? Math.max(0, segments.length - 1),
        segments,
        layovers,
      });
    }
    if (!slices.length || !slices[0].departureAt) continue;
    const ida = slices[0];
    const companhias = [...new Set(slices.flatMap((s) => s.segments.map((x) => x.carrier)).filter(Boolean))];
    out.push({
      id,
      provider: 'duffel', // formato comum dos cartões (o campo não aparece ao cliente)
      airline: companhias.join(' + ') || melhor.agente || 'Companhia aérea',
      airlineIata: ida.segments[0]?.carrierIata || null,
      price: { total: (melhor.cents / 100).toFixed(2), currency: 'BRL' },
      totalCents: melhor.cents,
      supplierBrlCents: melhor.cents,
      fxRate: null,
      fxDate: null,
      // Preço exatamente como o parceiro cobra: sem taxa Froc (a comissão vem do programa de afiliados).
      finalClientCents: melhor.cents,
      platformFeeCents: 0,
      departureAt: ida.departureAt,
      arrivalAt: ida.arrivalAt,
      origin: ida.origin,
      destination: ida.destination,
      stops: ida.stops,
      flightNumbers: ida.segments.map((s) => s.flightNumber),
      returnDepartureAt: slices[1]?.departureAt ?? null,
      expiresAt: null,
      slices,
      totalDurationMin: slices.reduce((t, s) => t + s.durationMin, 0),
      deepLink: melhor.link,
      vendidoPor: melhor.agente,
    });
  }
  return out.sort((a, b) => a.totalCents - b.totalCents);
}

const dataSky = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m, day: d };
};

async function post<T>(path: string, body: unknown, ms: number): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'x-api-key': String(process.env.SKYSCANNER_API_KEY), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok) throw new Error(`Skyscanner ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/** Busca ao vivo: cria a pesquisa e acompanha até completar (no máximo ~22 s). */
/** Aeroporto principal de cada cidade com vários aeroportos: usado se a API recusar o código da cidade. */
export const AEROPORTO_PRINCIPAL: Record<string, string> = {
  SAO: 'GRU', RIO: 'GIG', BHZ: 'CNF', PAR: 'CDG', LON: 'LHR', NYC: 'JFK', ROM: 'FCO', MIL: 'MXP', BUE: 'EZE',
};

export async function buscarVoosSkyscanner(params: {
  originIata: string;
  destinationIata: string;
  departureDate: string;
  returnDate?: string;
  adults: number;
}): Promise<OfertaAfiliada[]> {
  try {
    return await buscarVoosSkyscannerUmaVez(params);
  } catch (e) {
    const o = AEROPORTO_PRINCIPAL[params.originIata];
    const d = AEROPORTO_PRINCIPAL[params.destinationIata];
    if (!o && !d) throw e;
    return buscarVoosSkyscannerUmaVez({ ...params, originIata: o || params.originIata, destinationIata: d || params.destinationIata });
  }
}

async function buscarVoosSkyscannerUmaVez(params: {
  originIata: string;
  destinationIata: string;
  departureDate: string;
  returnDate?: string;
  adults: number;
}): Promise<OfertaAfiliada[]> {
  if (!skyscannerConfigurado()) return [];
  const queryLegs = [
    { originPlaceId: { iata: params.originIata }, destinationPlaceId: { iata: params.destinationIata }, date: dataSky(params.departureDate) },
  ];
  if (params.returnDate) {
    queryLegs.push({ originPlaceId: { iata: params.destinationIata }, destinationPlaceId: { iata: params.originIata }, date: dataSky(params.returnDate) });
  }
  type Resp = { sessionToken?: string; status?: string; content?: SkyContent };
  const inicio = Date.now();
  let r = await post<Resp>(
    '/flights/live/search/create',
    { query: { ...MERCADO, queryLegs, adults: Math.max(1, Math.min(9, params.adults)), cabinClass: 'CABIN_CLASS_ECONOMY' } },
    15_000
  );
  let content = r.content;
  while (r.status !== 'RESULT_STATUS_COMPLETE' && r.sessionToken && Date.now() - inicio < 22_000) {
    await new Promise((ok) => setTimeout(ok, 1500));
    try {
      r = await post<Resp>(`/flights/live/search/poll/${encodeURIComponent(r.sessionToken)}`, {}, 10_000);
      if (r.content?.results?.itineraries && Object.keys(r.content.results.itineraries).length) content = r.content;
    } catch {
      break;
    }
  }
  return normalizarSkyscanner(content).slice(0, 30);
}

/**
 * Menor preço (por pessoa, só ida) visto pelo Skyscanner em cada dia do intervalo. Dias sem dado ficam de fora.
 * Pura na leitura (`lerCotacoes`) para poder testar.
 */
export function lerCotacoes(
  content: { results?: { quotes?: Record<string, { minPrice?: SkyPrice; outboundLeg?: { departureDateTime?: SkyData } }> } } | undefined
): Map<string, number> {
  const out = new Map<string, number>();
  for (const q of Object.values(content?.results?.quotes ?? {})) {
    const dia = isoLocal(q.outboundLeg?.departureDateTime).slice(0, 10);
    const c = precoEmCentavos(q.minPrice);
    if (!dia || !c) continue;
    if (!out.has(dia) || c < (out.get(dia) as number)) out.set(dia, c);
  }
  return out;
}

export async function precosIndicativosSkyscanner(origem: string, destino: string, de: string, ate: string): Promise<Map<string, number>> {
  if (!skyscannerConfigurado()) return new Map();
  try {
    return await indicativosUmaVez(origem, destino, de, ate);
  } catch (e) {
    const o = AEROPORTO_PRINCIPAL[origem];
    const d = AEROPORTO_PRINCIPAL[destino];
    if (!o && !d) throw e;
    return indicativosUmaVez(o || origem, d || destino, de, ate);
  }
}

async function indicativosUmaVez(origem: string, destino: string, de: string, ate: string): Promise<Map<string, number>> {
  const a = dataSky(de);
  const b = dataSky(ate);
  const r = await post<{ content?: Parameters<typeof lerCotacoes>[0] }>(
    '/flights/indicative/search',
    {
      query: {
        ...MERCADO,
        queryLegs: [
          {
            originPlace: { queryPlace: { iata: origem } },
            destinationPlace: { queryPlace: { iata: destino } },
            dateRange: { startDate: { year: a.year, month: a.month }, endDate: { year: b.year, month: b.month } },
          },
        ],
        dateTimeGroupingType: 'DATE_TIME_GROUPING_TYPE_BY_DATE',
      },
    },
    20_000
  );
  return lerCotacoes(r.content);
}
