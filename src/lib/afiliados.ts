/**
 * Parceiros afiliados do Froc Rota (links rastreados; a venda acontece no site do parceiro e o Froc Rota recebe comissão).
 * Os IDs abaixo aparecem em todo link público: não são segredo.
 *
 * Para incluir um novo anunciante da Awin, basta acrescentar o número dele (awinmid) em AWIN_PARCEIROS.
 */

/** Seu ID de afiliado na Awin (conta 43.330.322 ANA LUCIA LAURINDO). Vale para todos os anunciantes da Awin. */
export const AWIN_AFFILIATE_ID = '3169538';

export interface ParceiroAwin {
  id: string;
  nome: string;
  /** Número do anunciante na Awin (awinmid). */
  awinmid: string;
  /** Página do parceiro para onde o cliente vai. Vazio = página padrão do anunciante na Awin. */
  site: string;
  categoria: 'onibus' | 'aereo' | 'carros' | 'hospedagem' | 'passeios' | 'seguro';
  descricao: string;
  /** Companhia aérea com voos domésticos: aparece também em "como chegar" de cada destino. */
  nacional?: boolean;
  /** Monta a página de busca do parceiro já filtrada pela cidade do destino. */
  buscaPorCidade?: (cidade: string) => string;
}

export const AWIN_PARCEIROS: ParceiroAwin[] = [
  {
    id: 'buser',
    nome: 'Buser',
    awinmid: '121032',
    site: 'https://www.buser.com.br/',
    categoria: 'onibus',
    descricao: 'Viagens de ônibus entre cidades, com compra on-line.',
  },
  {
    id: 'deonibus',
    nome: 'DeÔnibus',
    awinmid: '65292',
    site: 'https://www.deonibus.com/',
    categoria: 'onibus',
    descricao: 'Compare passagens de várias viações e compre on-line.',
  },
  {
    id: 'wemobi',
    nome: 'wemobi',
    awinmid: '41828',
    site: 'https://www.wemobi.me/',
    categoria: 'onibus',
    descricao: 'Ônibus com preço baixo e compra 100% digital, com Pix ou cartão parcelado.',
  },
  {
    id: 'outletpassagens',
    nome: 'Outlet de Passagens',
    awinmid: '71273',
    // Página padrão do anunciante na Awin (o próprio Outlet define para onde o cliente vai).
    site: '',
    categoria: 'onibus',
    descricao: 'Passagens de ônibus até 50% mais baratas para quem tem flexibilidade de horário e assento.',
  },
  {
    id: 'avianca',
    nome: 'Avianca',
    awinmid: '123822',
    site: 'https://www.avianca.com/pt/',
    categoria: 'aereo',
    descricao: 'Voos internacionais saindo do Brasil para a Colômbia, a América Latina e os EUA.',
  },
  {
    id: 'azul',
    nome: 'Azul',
    awinmid: '75746',
    site: 'https://www.voeazul.com.br/',
    categoria: 'aereo',
    nacional: true,
    descricao: 'A companhia com mais cidades no Brasil, inclusive destinos do interior.',
  },
  {
    id: 'gol',
    nome: 'GOL',
    awinmid: '32843',
    site: 'https://www.voegol.com.br/',
    categoria: 'aereo',
    nacional: true,
    descricao: 'Voos nacionais para as capitais e os principais destinos turísticos do Brasil.',
  },
  {
    id: 'hoteis',
    nome: 'Hoteis.com',
    awinmid: '117697',
    site: 'https://www.hoteis.com/',
    categoria: 'hospedagem',
    descricao: 'Hotéis e pousadas com reserva on-line.',
    buscaPorCidade: (cidade) => `https://www.hoteis.com/Hotel-Search?destination=${encodeURIComponent(`${cidade}, Brasil`)}`,
  },
  {
    id: 'melhorseguro',
    nome: 'Melhor Seguro',
    awinmid: '120992',
    site: '',
    categoria: 'seguro',
    descricao: 'Compare planos de seguro viagem de várias seguradoras e contrate on-line.',
  },
  // Aguardando aprovação na Awin (entram aqui quando aprovarem): Decolar 102459, LATAM 60535.
  // GOL (32843) aprovada em 11/12/2026. wemobi (41828) e Outlet de Passagens (71273) aprovadas em 18/12/2026.
];

/** Link rastreado da Awin. `clickref` identifica de onde veio a venda no relatório da Awin (ex.: o destino). */
export function linkAwin(p: Pick<ParceiroAwin, 'awinmid' | 'site'>, clickref?: string, destino?: string): string {
  const q = new URLSearchParams({ awinmid: p.awinmid, awinaffid: AWIN_AFFILIATE_ID });
  const ued = destino || p.site;
  if (ued) q.set('ued', ued);
  const ref = String(clickref || '').replace(/[^a-z0-9-]/gi, '').slice(0, 50);
  if (ref) q.set('clickref', ref);
  return `https://www.awin1.com/cread.php?${q.toString()}`;
}

export function parceirosAwin(categoria: ParceiroAwin['categoria']): ParceiroAwin[] {
  return AWIN_PARCEIROS.filter((p) => p.categoria === categoria);
}

/**
 * Skyscanner (programa de afiliados na Impact, conta 8372535). Comissão sobre o que o Skyscanner ganha
 * quando o cliente vai comprar no site da companhia/agência. `u` = página de destino; `subId1` = de onde veio o clique.
 */
export const SKYSCANNER_LINK_BASE = 'https://skyscanner.pxf.io/c/8372535/1027991/13416';

/** Página do Skyscanner Brasil: trecho já escolhido quando houver os dois aeroportos (códigos de 3 letras). */
/**
 * Código do lugar nas páginas do Skyscanner: cidade com vários aeroportos tem código próprio de 4 letras
 * (São Paulo = SAOA, Rio = RIOA...). Aeroporto usa o código de 3 letras.
 */
export const SKYSCANNER_CIDADE: Record<string, string> = {
  SAO: 'saoa',
  RIO: 'rioa',
  BHZ: 'cnf', // Belo Horizonte: Confins (o Skyscanner não tem código de cidade confiável)
  PAR: 'pari',
  LON: 'lond',
  NYC: 'nyca',
  ROM: 'rome',
  MIL: 'mila',
  BUE: 'buea',
};
const codigoSky = (iata: string) => SKYSCANNER_CIDADE[iata] || iata.toLowerCase();

export function urlSkyscannerVoos(origem?: string, destino?: string, ida?: string, volta?: string, adultos?: number): string {
  const o = String(origem || '').trim().toUpperCase();
  const d = String(destino || '').trim().toUpperCase();
  if (!(/^[A-Z]{3}$/.test(o) && /^[A-Z]{3}$/.test(d) && o !== d)) return 'https://www.skyscanner.com.br/';
  const yymmdd = (x?: string) => (x && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x.slice(2).replace(/-/g, '') : '');
  const a = yymmdd(ida);
  if (!a) return `https://www.skyscanner.com.br/transport/flights/${codigoSky(o)}/${codigoSky(d)}/`;
  // Com data: abre a pesquisa do Skyscanner já com o trecho, as datas e o número de passageiros.
  const b = yymmdd(volta);
  const q = new URLSearchParams({ adultsv2: String(Math.max(1, Math.min(9, Number(adultos) || 1))), cabinclass: 'economy', rtn: b ? '1' : '0' });
  return `https://www.skyscanner.com.br/transport/flights/${codigoSky(o)}/${codigoSky(d)}/${a}/${b ? `${b}/` : ''}?${q.toString()}`;
}

export function linkSkyscanner(paginaDestino: string, subId?: string): string {
  const q = new URLSearchParams({ u: paginaDestino });
  const ref = String(subId || '').replace(/[^a-z0-9-]/gi, '').slice(0, 50);
  if (ref) q.set('subId1', ref);
  return `${SKYSCANNER_LINK_BASE}?${q.toString()}`;
}

/** Texto padrão de transparência (CONAR / regras dos programas de afiliados). */
export const AVISO_AFILIADO =
  'Links de parceiros: a compra é feita no site do parceiro, com as regras de cancelamento de cada um. O Froc Rota pode receber comissão, sem custo extra para você.';
