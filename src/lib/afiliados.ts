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

// Links do Skyscanner (Impact): ficam em api/_lib para a rotina do Radar (servidor) usar os mesmos links.
export { SKYSCANNER_LINK_BASE, SKYSCANNER_CIDADE, urlSkyscannerVoos, linkSkyscanner } from '../../api/_lib/skyscanner-link.ts';

/** Texto padrão de transparência (CONAR / regras dos programas de afiliados). */
export const AVISO_AFILIADO =
  'Links de parceiros: a compra é feita no site do parceiro, com as regras de cancelamento de cada um. O Froc Rota pode receber comissão, sem custo extra para você.';
