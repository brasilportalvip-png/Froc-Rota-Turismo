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

