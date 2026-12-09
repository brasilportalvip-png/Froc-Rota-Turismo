/**
 * Indique e Ganhe no navegador: guarda o código do link (?indica=XXXX) por 60 dias
 * e busca as regras públicas do programa (ligado/desligado, percentual, planos).
 */
export const EVENTO_ABRIR_INDIQUE = 'froc-abrir-indique';
const CHAVE = 'froc_indica_v1';
const VALIDADE_MS = 60 * 86400000;

export function abrirIndiqueGanhe() {
  window.dispatchEvent(new CustomEvent(EVENTO_ABRIR_INDIQUE));
}

export function normalizarCodigoLocal(v: unknown): string | null {
  const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{4,12}$/.test(s) ? s : null;
}

/** Lê ?indica= da barra de endereço, guarda no aparelho e tira o código do endereço. */
export function capturarCodigoDaUrl(): string | null {
  try {
    const u = new URL(window.location.href);
    const c = normalizarCodigoLocal(u.searchParams.get('indica'));
    if (!c) return null;
    localStorage.setItem(CHAVE, JSON.stringify({ codigo: c, em: Date.now() }));
    u.searchParams.delete('indica');
    window.history.replaceState(window.history.state, '', `${u.pathname}${u.search}${u.hash}`);
    return c;
  } catch {
    return null;
  }
}

export function codigoGuardado(): string | null {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE) || 'null') as { codigo?: string; em?: number } | null;
    if (!d?.codigo || !d.em || Date.now() - d.em > VALIDADE_MS) return null;
    return normalizarCodigoLocal(d.codigo);
  } catch {
    return null;
  }
}

export function esquecerCodigo() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* ok */
  }
}

export interface InfoIndicacao {
  ativo: boolean;
  percentual: number;
  diasLiberacao: number;
  planos: Array<{ nome: string; precoCents: number; comissaoCents: number }>;
  indicador: { codigo: string; nome: string } | null;
}

let cache: Promise<InfoIndicacao | null> | null = null;
let cacheCodigo: string | null = null;

/** Regras públicas (uma busca por página). Falhou = programa escondido, nada quebra. */
export function carregarInfoIndicacao(): Promise<InfoIndicacao | null> {
  const codigo = codigoGuardado();
  if (cache && cacheCodigo === codigo) return cache;
  cacheCodigo = codigo;
  cache = fetch(`/api/indicacao/info${codigo ? `?codigo=${encodeURIComponent(codigo)}` : ''}`)
    .then((r) => (r.ok ? (r.json() as Promise<InfoIndicacao>) : null))
    .catch(() => null);
  return cache;
}

export function reais(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
