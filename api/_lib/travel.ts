import { duffelMode, isMadrugada } from './duffel.js';
import { buscarVoosSkyscanner, precosIndicativosSkyscanner, skyscannerConfigurado } from './skyscanner.js';
import { bookingCjConfigurado } from './booking-cj.js';
import { adminDb } from './firebase-admin.js';

export interface TravelIntegrationStatus {
  provider: string;
  category:
    | 'flights'
    | 'buses'
    | 'car_rental'
    | 'external_stays'
    | 'maps'
    | 'business_profile'
    | 'email'
    | 'ad_networks';
  configured: boolean;
  docsUrl: string;
  requiredEnvVars: string[];
  notes: string;
}

export function getTravelIntegrationsStatus(): TravelIntegrationStatus[] {
  const amadeusReady = Boolean(
    process.env.AMADEUS_CLIENT_ID && process.env.AMADEUS_CLIENT_SECRET
  );
  const gbpReady = Boolean(
    process.env.GOOGLE_BUSINESS_CLIENT_ID && process.env.GOOGLE_BUSINESS_CLIENT_SECRET
  );
  const mapsReady = Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY);
  const trivagoReady = Boolean(process.env.TRIVAGO_PARTNER_ID);
  const emailReady = Boolean(process.env.RESEND_API_KEY);

  return [
    {
      provider: 'Amadeus Flight Offers API v2 (GDS / NDC)',
      category: 'flights',
      configured: amadeusReady,
      docsUrl: 'https://developers.amadeus.com/self-service/category/flights/api-doc/flight-offers-search',
      requiredEnvVars: ['AMADEUS_CLIENT_ID', 'AMADEUS_CLIENT_SECRET'],
      notes: amadeusReady
        ? 'Credenciais Amadeus presentes (o cadastro self-service da Amadeus foi encerrado em 17/07/2026; só funciona com contrato Enterprise).'
        : 'A Amadeus encerrou o cadastro self-service em 17/07/2026; agora exige contrato Enterprise. O site usa a Duffel para passagens.',
    },
    {
      provider: 'Skyscanner Travel API (preços reais de voos, afiliado)',
      category: 'flights',
      configured: skyscannerConfigurado(),
      docsUrl: 'https://developers.skyscanner.net/docs/intro',
      requiredEnvVars: ['SKYSCANNER_API_KEY'],
      notes: skyscannerConfigurado()
        ? 'Ativo: busca e semáforo mostram preços reais das companhias e agências comparadas pelo Skyscanner; "Ver voo" leva ao site de quem vende.'
        : 'Falta a chave SKYSCANNER_API_KEY na Vercel (pedida ao Skyscanner pelo painel de parceiros). Sem ela, a busca não mostra preço e só leva o cliente aos parceiros com o trecho e a data já preenchidos.',
    },
    {
      provider: 'Duffel Flights API (NDC Direto)',
      category: 'flights',
      configured: Boolean(process.env.DUFFEL_ACCESS_TOKEN),
      docsUrl: 'https://duffel.com/docs/api/overview/welcome',
      requiredEnvVars: ['DUFFEL_ACCESS_TOKEN'],
      notes:
        'Desligada no site: o Froc Rota não vende passagem; os voos vêm dos parceiros afiliados (Skyscanner).' +
        (duffelMode() ? ' A chave DUFFEL_ACCESS_TOKEN ainda está na Vercel e pode ser apagada.' : ''),
    },
    {
      provider: 'Google Business Profile API (OAuth Lojistas)',
      category: 'business_profile',
      configured: gbpReady,
      docsUrl: 'https://developers.google.com/my-business/content/basic-setup',
      requiredEnvVars: ['GOOGLE_BUSINESS_CLIENT_ID', 'GOOGLE_BUSINESS_CLIENT_SECRET'],
      notes: gbpReady
        ? 'OAuth ativo para lojistas associarem fichas do Google Meu Negócio.'
        : 'Aguardando credenciais OAuth do Google Cloud Console para conexão de anunciantes.',
    },
    {
      provider: 'Google Maps Platform (Maps JS + Markers)',
      category: 'maps',
      configured: mapsReady,
      docsUrl: 'https://developers.google.com/maps/documentation/javascript',
      requiredEnvVars: ['VITE_GOOGLE_MAPS_API_KEY'],
      notes: mapsReady
        ? 'Ativo e provisionado para mapa interativo, marcadores e rotas.'
        : 'Provisionar chave Google Maps Platform.',
    },
    {
      provider: 'Booking.com (afiliado CJ)',
      category: 'external_stays',
      configured: bookingCjConfigurado(),
      docsUrl: 'https://members.cj.com/',
      requiredEnvVars: ['CJ_PID', 'CJ_BOOKING_AID'],
      notes: bookingCjConfigurado()
        ? 'Ativo: cada destino mostra "Onde ficar" com links rastreados do Booking.com (hospedagem, atrações, carros e voos). Comissão pelo CJ.'
        : 'Aprovado no programa. Falta informar na Vercel o número do site no CJ (CJ_PID) e o número do link do Booking.com (CJ_BOOKING_AID).',
    },
    {
      provider: 'Trivago & Redes de Hospedagem (Afiliados/Partner)',
      category: 'ad_networks',
      configured: trivagoReady,
      docsUrl: 'https://studio.trivago.com/',
      requiredEnvVars: ['TRIVAGO_PARTNER_ID'],
      notes: trivagoReady
        ? 'Feed e rastreamento de campanhas Trivago ativos.'
        : 'Pronto para conexão contratual/afiliada com Trivago e comparadores externos.',
    },
    {
      provider: 'Companhias aéreas: Azul, GOL e Avianca (afiliados Awin)',
      category: 'flights',
      configured: true,
      docsUrl: 'https://ui.awin.com/',
      requiredEnvVars: [],
      notes:
        'Ativo: Azul (75746) e GOL (32843), também em "Voos para" de cada destino, e Avianca (123822) em "Companhias aéreas parceiras". Também ativos: Hoteis.com (117697) em "Onde ficar" e Melhor Seguro (120992) em "Seguro viagem". Aguardando: Decolar 102459, LATAM 60535.',
    },
    {
      provider: 'Ônibus: Buser, DeÔnibus, wemobi e Outlet de Passagens (afiliados Awin)',
      category: 'buses',
      configured: true,
      docsUrl: 'https://ui.awin.com/',
      requiredEnvVars: [],
      notes:
        'Ativo: links rastreados da Awin (afiliado 3169538; Buser 121032, DeÔnibus 65292, wemobi 41828, Outlet de Passagens 71273) na área de viagens e em cada destino. Buser paga 6% por passagem, cookie de 7 dias.',
    },
    {
      provider: 'Locadoras de Veículos (RentCars / Localiza)',
      category: 'car_rental',
      configured: Boolean(process.env.CAR_PARTNER_API_KEY),
      docsUrl: 'https://www.rentcars.com/',
      requiredEnvVars: ['CAR_PARTNER_API_KEY'],
      notes: 'Comparador e encaminhamento com rastreamento de comissão.',
    },
    {
      provider: 'Serviço de E-mail Transacional (Resend / SMTP)',
      category: 'email',
      configured: emailReady,
      docsUrl: 'https://resend.com/docs',
      requiredEnvVars: ['RESEND_API_KEY'],
      notes: emailReady
        ? 'Ativo para envio automático de bilhetes e vouchers.'
        : 'Aguardando RESEND_API_KEY para despacho real de e-mails de confirmação.',
    },
  ];
}

export async function searchLiveFlightsIfConfigured(params: {
  originIata: string;
  destinationIata: string;
  departureDate: string;
  returnDate?: string;
  tripType?: 'one_way' | 'round_trip' | 'multi_city';
  adults: number;
  madrugadaOnly?: boolean;
}) {
  // Só preço REAL: Skyscanner (parceiro afiliado). A Duffel/Amadeus de teste (companhia fictícia) não aparece mais ao cliente.
  if (!skyscannerConfigurado()) {
    return {
      connected: false,
      provider: 'Skyscanner',
      offers: [],
      radarOpportunities: [],
      message: 'Compare os preços reais deste trecho nos parceiros abaixo. A compra é feita direto no site de quem vende.',
      integrations: getTravelIntegrationsStatus(),
    };
  }
  let offers: Awaited<ReturnType<typeof buscarVoosSkyscanner>>;
  try {
    offers = await buscarVoosSkyscanner({
      originIata: params.originIata.toUpperCase().slice(0, 3),
      destinationIata: params.destinationIata.toUpperCase().slice(0, 3),
      departureDate: params.departureDate,
      returnDate: params.tripType === 'round_trip' ? params.returnDate : undefined,
      adults: params.adults,
    });
  } catch (e) {
    // Chave errada, ainda não liberada ou Skyscanner fora do ar: o cliente nunca vê erro, vê o botão para comparar no parceiro.
    console.error('Skyscanner busca:', e);
    return {
      connected: false,
      provider: 'Skyscanner',
      offers: [],
      radarOpportunities: [],
      message: 'Compare os preços reais deste trecho nos parceiros abaixo. A compra é feita direto no site de quem vende.',
      integrations: getTravelIntegrationsStatus(),
    };
  }
  if (params.madrugadaOnly) offers = offers.filter((o) => isMadrugada(o.departureAt));
  return {
    connected: true,
    provider: 'Skyscanner',
    mode: 'live' as const,
    offers,
    radarOpportunities: offers.slice(0, 5),
    message: offers.length === 0 ? 'Nenhum voo encontrado para essa data e rota. Tente outra data.' : undefined,
    integrations: getTravelIntegrationsStatus(),
  };
}

/**
 * Resposta pública da busca de voos: só o preço final em reais.
 * Custo do fornecedor, taxa/markup, câmbio e status das integrações não saem do servidor.
 */
export function publicFlightResult(result: Record<string, unknown>) {
  const clean = (list: unknown) =>
    Array.isArray(list)
      ? list.map((raw) => {
          const o = { ...(raw as Record<string, unknown>) };
          const hasFinal = typeof o.finalClientCents === 'number' && (o.finalClientCents as number) > 0;
          delete o.supplierBrlCents;
          delete o.platformFeeCents;
          delete o.fxRate;
          delete o.fxDate;
          delete o.totalCents;
          if (hasFinal) delete o.price;
          return o;
        })
      : [];
  return {
    connected: Boolean(result.connected),
    mode: result.mode === 'test' ? 'test' : result.mode === 'live' ? 'live' : undefined,
    offers: clean(result.offers),
    radarOpportunities: clean(result.radarOpportunities),
    message: typeof result.message === 'string' ? result.message : undefined,
  };
}


/**
 * Semáforo de preços: menor preço REAL (por pessoa, só ida) visto pelo Skyscanner em cada dia,
 * 3 dias antes e 3 depois da data pesquisada. Guarda por 3 horas para não repetir a consulta.
 */
export async function precosDosDiasVizinhos(params: {
  originIata: string;
  destinationIata: string;
  departureDate: string;
}): Promise<{ available: boolean; dias: Array<{ date: string; minCents: number | null }> }> {
  if (!skyscannerConfigurado()) return { available: false, dias: [] };
  const o = params.originIata.toUpperCase().slice(0, 3);
  const d = params.destinationIata.toUpperCase().slice(0, 3);
  const datas = diasEmVolta(params.departureDate);
  if (!datas.length) return { available: false, dias: [] };
  const key = `sky-${o}-${d}-${datas[0]}-${datas[datas.length - 1]}`;
  try {
    const c = await adminDb.collection('flight_price_cache').doc(key).get();
    if (c.exists) {
      const v = c.data() as { dias: Array<{ date: string; minCents: number | null }>; at: string };
      if (Date.now() - Date.parse(v.at) < 3 * 3600000 && Array.isArray(v.dias)) return { available: true, dias: v.dias };
    }
  } catch {
    // segue sem cache
  }
  let mapa: Map<string, number>;
  try {
    mapa = await precosIndicativosSkyscanner(o, d, datas[0], datas[datas.length - 1]);
  } catch (e) {
    console.error('Skyscanner semáforo:', e);
    return { available: false, dias: [] };
  }
  const dias = datas.map((date) => ({ date, minCents: mapa.get(date) ?? null }));
  await adminDb.collection('flight_price_cache').doc(key).set({ dias, at: new Date().toISOString() }).catch(() => undefined);
  return { available: true, dias };
}

/** Os 7 dias em volta da data escolhida (3 antes, a data, 3 depois), sem dias que já passaram. */
export function diasEmVolta(data: string, hoje = new Date().toISOString().slice(0, 10)): string[] {
  const base = Date.parse(`${data}T12:00:00Z`);
  if (!Number.isFinite(base)) return [];
  const out: string[] = [];
  for (let i = -3; i <= 3; i++) {
    const dt = new Date(base + i * 86400000).toISOString().slice(0, 10);
    if (dt > hoje) out.push(dt);
  }
  return out;
}
