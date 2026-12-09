/**
 * Indique e Ganhe (anunciantes) — regras puras, sem banco.
 *
 * Como funciona:
 *  - Qualquer pessoa com conta tem o próprio link: /?indica=CODIGO
 *  - Quem traz um ANUNCIANTE (comércio, passeio, hotel, restaurante...) ganha uma única vez
 *    55% da primeira mensalidade que esse anunciante paga. Ex.: plano de R$ 100 → R$ 55 para quem indicou.
 *  - O valor fica "liberando" por 7 dias (prazo de arrependimento do anunciante). Se a cobrança
 *    não for devolvida, vira "a pagar" e a equipe paga por Pix.
 */

export const INDICACAO_PERCENTUAL_PADRAO = 55;
export const INDICACAO_PERCENTUAL_MIN = 10;
export const INDICACAO_PERCENTUAL_MAX = 80;
/** Dias entre a cobrança aprovada e a comissão ficar disponível para pagamento. */
export const INDICACAO_DIAS_LIBERACAO = 7;
/** Por quanto tempo o aparelho lembra o link de quem indicou. */
export const INDICACAO_VALIDADE_LINK_DIAS = 60;

export type StatusComissao = 'aguardando' | 'liberando' | 'a_pagar' | 'pago' | 'cancelada';

export interface ComissaoDoc {
  id: string; // = id do anunciante (uma comissão por anunciante, para sempre)
  merchantId: number;
  merchantNome: string;
  afiliadoUid: string;
  afiliadoUserId: number | string;
  afiliadoNome: string;
  codigo: string;
  percentual: number;
  status: StatusComissao;
  criadoEm: string;
  baseCents?: number;
  comissaoCents?: number;
  pagamentoMpId?: string;
  cobradoEm?: string;
  liberaEm?: string;
  pagoEm?: string;
  pagoPor?: string;
  comprovante?: string;
  canceladaEm?: string;
  motivoCancelamento?: string;
}

export interface ConfigIndicacao {
  ativo: boolean;
  percentual: number;
  atualizadoEm: string | null;
  atualizadoPor: string | null;
}

/** Sem registro no banco = ligado, com 55%. */
export function interpretarConfigIndicacao(d: Record<string, unknown> | null | undefined): ConfigIndicacao {
  const p = Number(d?.percentual);
  return {
    ativo: d?.ativo !== false,
    percentual: Number.isFinite(p) ? limitarPercentual(p) : INDICACAO_PERCENTUAL_PADRAO,
    atualizadoEm: typeof d?.atualizadoEm === 'string' ? d.atualizadoEm : null,
    atualizadoPor: typeof d?.atualizadoPor === 'string' ? d.atualizadoPor : null,
  };
}

export function limitarPercentual(p: number): number {
  return Math.min(INDICACAO_PERCENTUAL_MAX, Math.max(INDICACAO_PERCENTUAL_MIN, Math.round(p)));
}

// Sem 0/O/1/I/L para ninguém errar ao digitar.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Código de 6 letras/números. `semente` muda a cada tentativa (colisão). */
export function gerarCodigo(uid: string, semente = 0): string {
  let h = 2166136261 ^ semente;
  const s = `${uid}#${semente}`;
  let out = '';
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < s.length; j++) {
      h ^= s.charCodeAt(j) + i * 131;
      h = Math.imul(h, 16777619) >>> 0;
    }
    out += ALFABETO[h % ALFABETO.length];
  }
  return out;
}

/** Normaliza o que a pessoa digitou/colou (aceita o link inteiro também). */
export function normalizarCodigo(valor: unknown): string | null {
  let s = String(valor ?? '').trim();
  const m = s.match(/[?&]indica=([^&#\s]+)/i);
  if (m) s = decodeURIComponent(m[1]);
  s = s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{4,12}$/.test(s) ? s : null;
}

export function montarLink(baseUrl: string, codigo: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/?indica=${encodeURIComponent(codigo)}&painel=anunciante`;
}

export function calcularComissaoCents(baseCents: number, percentual: number): number {
  if (!Number.isFinite(baseCents) || baseCents <= 0) return 0;
  return Math.round((baseCents * limitarPercentual(percentual)) / 100);
}

/** Pode ligar este anunciante a este código? (antes de gravar) */
export function motivoParaRecusarVinculo(p: {
  afiliadoUid: string | null;
  donoUid: string;
  afiliadoCpfHash?: string | null;
  donoCpfHash?: string | null;
  documentoAnuncianteHash?: string | null;
  jaTemComissao: boolean;
  /** Esta empresa (CPF/CNPJ) ou este dono já foi indicado antes — mesmo que tenha apagado tudo depois. */
  jaFoiIndicadoAntes?: boolean;
  programaAtivo: boolean;
}): string | null {
  if (!p.programaAtivo) return 'programa_desligado';
  if (!p.afiliadoUid) return 'codigo_invalido';
  if (p.jaTemComissao) return 'ja_indicado';
  if (p.jaFoiIndicadoAntes) return 'ja_indicado_antes';
  if (p.afiliadoUid === p.donoUid) return 'proprio_codigo';
  if (p.afiliadoCpfHash && (p.afiliadoCpfHash === p.donoCpfHash || p.afiliadoCpfHash === p.documentoAnuncianteHash)) {
    return 'mesma_pessoa';
  }
  return null;
}

/**
 * Primeira cobrança aprovada do anunciante: transforma "aguardando" em "liberando" com o valor fixo.
 * Retorna null quando não há nada a fazer (já cobrado antes, cancelada, etc.) — é o que garante "uma única vez".
 */
export function aplicarPrimeiraCobranca(
  c: Pick<ComissaoDoc, 'status' | 'percentual'> | null | undefined,
  p: { paidCents: number; mpPaymentId: string; agoraIso: string }
): Partial<ComissaoDoc> | null {
  if (!c || c.status !== 'aguardando') return null;
  const comissaoCents = calcularComissaoCents(p.paidCents, c.percentual);
  if (comissaoCents <= 0) return null;
  const libera = new Date(Date.parse(p.agoraIso) + INDICACAO_DIAS_LIBERACAO * 86400000).toISOString();
  return {
    status: 'liberando',
    baseCents: p.paidCents,
    comissaoCents,
    pagamentoMpId: p.mpPaymentId,
    cobradoEm: p.agoraIso,
    liberaEm: libera,
  };
}

/** Depois dos 7 dias: libera, a não ser que a cobrança tenha sido devolvida/contestada. */
export function decidirLiberacao(
  c: Pick<ComissaoDoc, 'status' | 'liberaEm'>,
  agoraMs: number,
  statusPagamentoMp: string | null
): 'esperar' | 'a_pagar' | 'cancelada' {
  if (c.status !== 'liberando') return 'esperar';
  if (statusPagamentoMp && /refunded|charged_back|cancelled|rejected/.test(statusPagamentoMp)) return 'cancelada';
  const libera = Date.parse(String(c.liberaEm || ''));
  if (!Number.isFinite(libera) || agoraMs < libera) return 'esperar';
  return 'a_pagar';
}

export type TipoPix = 'cpf' | 'cnpj' | 'email' | 'celular' | 'aleatoria';

/** Chave Pix conferida pelo tipo escolhido. Devolve normalizada ou null. */
export function validarChavePix(tipo: unknown, valor: unknown): { tipo: TipoPix; chave: string } | null {
  const s = String(valor ?? '').trim();
  if (!s || s.length > 80) return null;
  const dig = s.replace(/\D/g, '');
  switch (tipo) {
    case 'email':
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? { tipo, chave: s.toLowerCase() } : null;
    case 'aleatoria':
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ? { tipo, chave: s.toLowerCase() } : null;
    case 'cpf':
      return dig.length === 11 && cpfValido(dig) ? { tipo, chave: dig } : null;
    case 'cnpj':
      return dig.length === 14 && !/^(\d)\1{13}$/.test(dig) ? { tipo, chave: dig } : null;
    case 'celular': {
      const n = dig.length === 13 && dig.startsWith('55') ? dig.slice(2) : dig;
      return n.length === 11 && n[2] === '9' ? { tipo, chave: `+55${n}` } : null;
    }
    default:
      return null;
  }
}

function cpfValido(d: string): boolean {
  if (/^(\d)\1{10}$/.test(d)) return false;
  const calc = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

/** Mostra só parte da chave para o próprio afiliado/admin conferir. */
export function mascararPix(chave: string): string {
  if (!chave) return '';
  if (chave.includes('@')) {
    const [u, dom] = chave.split('@');
    return `${u.slice(0, 2)}***@${dom}`;
  }
  if (chave.length <= 6) return '***';
  return `${chave.slice(0, 3)}***${chave.slice(-3)}`;
}

/** Primeiro nome para mostrar ao anunciante convidado ("Indicado por Ana"). */
export function primeiroNome(nome: unknown): string {
  const n = String(nome ?? '').trim().split(/\s+/)[0] || '';
  // Nunca mostra e-mail, telefone ou código no lugar do nome.
  if (!n || n.includes('@') || /\d/.test(n) || !/\p{L}/u.test(n)) return '';
  const limpo = n.replace(/[^\p{L}'-]/gu, '').slice(0, 24);
  return limpo ? limpo.charAt(0).toLocaleUpperCase('pt-BR') + limpo.slice(1) : '';
}

export function resumoComissoes(lista: Array<Pick<ComissaoDoc, 'status' | 'comissaoCents'>>) {
  const soma = (s: StatusComissao[]) =>
    lista.filter((c) => s.includes(c.status)).reduce((a, c) => a + Number(c.comissaoCents || 0), 0);
  return {
    indicados: lista.length,
    aguardandoPagamentoDoAnunciante: lista.filter((c) => c.status === 'aguardando').length,
    liberandoCents: soma(['liberando']),
    aPagarCents: soma(['a_pagar']),
    pagoCents: soma(['pago']),
  };
}

/**
 * Sinais de fraude para a equipe olhar ANTES de pagar (o painel mostra e pede confirmação).
 * As travas duras (próprio código, mesmo CPF, prêmio repetido, cobrança devolvida) já bloqueiam sozinhas.
 */
export function alertasFraude(p: {
  pixChave?: string | null;
  contasComMesmoPix: number;
  documentoAnunciante?: string | null;
  telefoneAfiliado?: string | null;
  telefoneAnunciante?: string | null;
  indicacoesDoAfiliadoEm24h: number;
  emailAfiliado?: string | null;
  emailAnunciante?: string | null;
}): string[] {
  const out: string[] = [];
  const dig = (v: unknown) => String(v ?? '').replace(/\D/g, '');
  if (p.contasComMesmoPix > 1) out.push(`A mesma chave Pix está cadastrada em ${p.contasComMesmoPix} contas.`);
  const pixDig = dig(p.pixChave);
  if (pixDig.length >= 11 && pixDig === dig(p.documentoAnunciante)) out.push('A chave Pix é o CPF/CNPJ do próprio anunciante.');
  const tA = dig(p.telefoneAfiliado).slice(-11);
  const tB = dig(p.telefoneAnunciante).slice(-11);
  if (tA.length >= 10 && tA === tB) out.push('Quem indicou tem o mesmo telefone do anunciante.');
  if (pixDig.length >= 10 && tB.length >= 10 && pixDig.slice(-11) === tB) out.push('A chave Pix é o telefone do anunciante.');
  const eA = String(p.emailAfiliado ?? '').toLowerCase().trim();
  const eB = String(p.emailAnunciante ?? '').toLowerCase().trim();
  const pixEmail = String(p.pixChave ?? '').toLowerCase().trim();
  if (eB && pixEmail.includes('@') && pixEmail === eB) out.push('A chave Pix é o e-mail do anunciante.');
  const dom = (e: string) => e.split('@')[1] || '';
  const genericos = /^(gmail|hotmail|outlook|yahoo|icloud|live|bol|uol|terra|msn)\./;
  if (eA && eB && dom(eA) && dom(eA) === dom(eB) && !genericos.test(dom(eA))) out.push('Quem indicou e o anunciante usam e-mail da mesma empresa.');
  if (p.indicacoesDoAfiliadoEm24h >= 5) out.push(`${p.indicacoesDoAfiliadoEm24h} anunciantes indicados pela mesma pessoa em 24 horas.`);
  return out;
}
