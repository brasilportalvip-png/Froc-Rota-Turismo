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
  /** Página do parceiro para onde o cliente vai. */
  site: string;
  categoria: 'onibus' | 'aereo' | 'carros' | 'hospedagem' | 'passeios';
  descricao: string;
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
    id: 'avianca',
    nome: 'Avianca',
    awinmid: '123822',
    site: 'https://www.avianca.com/pt/',
    categoria: 'aereo',
    descricao: 'Voos internacionais saindo do Brasil para a Colômbia, a América Latina e os EUA.',
  },
  // Aguardando aprovação na Awin (entram aqui quando aprovarem): GOL 32843, Azul 75746, Decolar 102459, LATAM 60535.
];

/** Link rastreado da Awin. `clickref` identifica de onde veio a venda no relatório da Awin (ex.: o destino). */
export function linkAwin(p: Pick<ParceiroAwin, 'awinmid' | 'site'>, clickref?: string): string {
  const q = new URLSearchParams({ awinmid: p.awinmid, awinaffid: AWIN_AFFILIATE_ID, ued: p.site });
  const ref = String(clickref || '').replace(/[^a-z0-9-]/gi, '').slice(0, 50);
  if (ref) q.set('clickref', ref);
  return `https://www.awin1.com/cread.php?${q.toString()}`;
}

export function parceirosAwin(categoria: ParceiroAwin['categoria']): ParceiroAwin[] {
  return AWIN_PARCEIROS.filter((p) => p.categoria === categoria);
}

/** Texto padrão de transparência (CONAR / regras dos programas de afiliados). */
export const AVISO_AFILIADO =
  'Links de parceiros: a compra é feita no site do parceiro, com as regras de cancelamento de cada um. O Froc Rota pode receber comissão, sem custo extra para você.';
