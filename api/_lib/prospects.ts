import { Type } from '@google/genai';
import { findDestinoBrasil } from './brasil-destinos.js';
import { generateResilientJson, resolveGeminiKeySlots } from './gemini-resilience.js';
import { getSiteKnowledgeText } from './site-knowledge.js';
import { siteUrl } from './seo.js';
import { DESTINOS_BRASIL } from './brasil-destinos.js';

const CAT_LABEL: Record<string, string> = {
  barco: 'passeio de barco',
  passeio: 'passeios',
  pousada: 'hospedagem',
  casa: 'casa de temporada',
  restaurante: 'restaurante',
  guia: 'guia de turismo',
  aventura: 'turismo de aventura',
  transfer: 'transfer',
};

const FORBIDDEN = /(grátis|gratuito|cupom|desconto|últimas vagas|garantimos|milhares de clientes|\d{2,}\s?mil (visitas|clientes|turistas))/i;

/** Tipo de anúncio do site em que cada categoria do radar entra (para contar a concorrência real). */
export const CAT_MODULO: Record<string, 'experience' | 'accommodation' | 'gastronomy'> = {
  barco: 'experience',
  passeio: 'experience',
  guia: 'experience',
  aventura: 'experience',
  transfer: 'experience',
  pousada: 'accommodation',
  casa: 'accommodation',
  restaurante: 'gastronomy',
};

export const CAT_PLURAL: Record<string, string> = {
  barco: 'passeios de barco',
  passeio: 'passeios e agências',
  pousada: 'pousadas e hotéis',
  casa: 'casas de temporada',
  restaurante: 'restaurantes',
  guia: 'guias de turismo',
  aventura: 'turismo de aventura',
  transfer: 'transfer e receptivo',
};

export interface DadosConvite {
  businessName: string;
  destino: string;
  destinoSlug?: string;
  categoria: string;
  /** Nota e nº de avaliações no Google (mostrados ao dono do negócio: personaliza e é verdade). */
  rating?: number | null;
  ratings?: number;
  /** Anúncios ativos da mesma área no destino (null = não foi possível contar: a frase de concorrência some). */
  concorrentes?: number | null;
  /** Menor plano pago, em centavos. */
  planoMinimoCents?: number | null;
  /** Abertura personalizada escrita pela IA (opcional). */
  abertura?: string;
}

/** Link da proposta: abre a página /anuncie personalizada (a prévia no WhatsApp mostra o logo e o convite). */
export function linkProposta(destinoSlug: string | undefined, categoria: string): string {
  const q = new URLSearchParams();
  if (destinoSlug && /^[a-z0-9-]{2,60}$/.test(destinoSlug)) q.set('d', destinoSlug);
  if (CAT_LABEL[categoria]) q.set('c', categoria);
  q.set('ref', 'radar');
  return `${siteUrl()}/anuncie?${q.toString()}`;
}

function reais(cents: number): string {
  const v = cents / 100;
  return Number.isInteger(v) ? `R$ ${v}` : `R$ ${v.toFixed(2).replace('.', ',')}`;
}

/** Frase de escassez SEMPRE verdadeira: só fala em "vitrine livre" quando a contagem real é zero. */
/** A contagem é por tipo de anúncio do site (passeio de barco conta junto com os demais passeios): o texto diz isso. */
export const MODULO_AREA: Record<string, string> = {
  experience: 'passeios e experiências',
  accommodation: 'hospedagens',
  gastronomy: 'restaurantes',
};

export function fraseConcorrencia(concorrentes: number | null | undefined, categoria: string, destino: string): string {
  const area = MODULO_AREA[CAT_MODULO[categoria]] || 'turismo';
  if (concorrentes === 0) {
    return `📍 Hoje ainda *não há nenhum anúncio de ${area} em ${destino}* no site. Quem entra primeiro ocupa o topo da vitrine da cidade.`;
  }
  if (typeof concorrentes === 'number' && concorrentes > 0) {
    return `📍 Já há ${concorrentes} ${concorrentes === 1 ? 'anúncio' : 'anúncios'} de ${area} em ${destino}. O topo é decidido no leilão de comissão e ainda está em disputa.`;
  }
  return '';
}

/** Convite completo (WhatsApp/e-mail). Formatação do WhatsApp: *negrito*. */
export function montarConvite(d: DadosConvite): string {
  const nome = (d.businessName || '').trim();
  const destino = d.destino || 'sua cidade';
  const ola = nome ? `Olá, *${nome}*! 👋` : 'Olá! 👋';
  const notaOk = typeof d.rating === 'number' && d.rating >= 4 && Number(d.ratings) >= 5;
  const abertura =
    (d.abertura || '').trim() ||
    (notaOk
      ? `Encontrei vocês no Google Maps: nota ${d.rating!.toFixed(1).replace('.', ',')} com ${d.ratings} avaliações. Negócio bem avaliado assim merece ser encontrado por mais turistas, e é por isso que estou escrevendo.`
      : `Encontrei vocês no Google Maps procurando os melhores negócios de ${CAT_LABEL[d.categoria] || 'turismo'} em ${destino}, e quero fazer um convite especial.`);
  const plano = reais(d.planoMinimoCents && d.planoMinimoCents > 0 ? d.planoMinimoCents : 10000);
  const escassez = fraseConcorrencia(d.concorrentes, d.categoria, destino);
  const partes = [
    ola,
    abertura,
    `Sou da *Froc Rota Turismo* 🧭, a vitrine do turismo brasileiro: ${DESTINOS_BRASIL.length} destinos, guia completo de cada cidade, jornal de viagem e uma inteligência artificial que indica passeios, hospedagens e restaurantes para quem *já está planejando a viagem* para ${destino}.`,
    escassez,
    [
      `*O que ${nome || 'o seu negócio'} ganha anunciando:*`,
      '✅ Página própria da sua oferta, feita para aparecer no Google',
      `✅ Nossa IA indica você para quem pesquisa ${destino}`,
      '✅ Reserva on-line com o dinheiro *direto na sua conta Mercado Pago*',
      '✅ Clientes com identidade verificada: menos golpe, menos calote',
      '✅ Textos e campanhas prontos pela Central de Marketing com IA',
      '✅ Você escolhe a comissão (14% a 25%): quem oferece mais aparece primeiro',
    ].join('\n'),
    `Planos a partir de *${plano} por mês*, sem fidelidade: você desliga a renovação quando quiser. Quanto antes sua página entra no ar, mais tempo ela tem para ganhar força no Google.`,
    `👉 Veja a proposta completa: ${linkProposta(d.destinoSlug, d.categoria)}`,
    `Posso te mostrar em 2 minutos como colocar ${nome || 'o seu negócio'} no topo de ${CAT_PLURAL[d.categoria] || 'turismo'} em ${destino}?`,
    'Se preferir não receber mensagens, é só responder SAIR.',
  ];
  return partes.filter(Boolean).join('\n\n');
}

/** Mantido para compatibilidade: convite sem dados do banco. */
export function fallbackInvite(businessName: string, destino: string, categoria: string): string {
  return montarConvite({ businessName, destino, categoria });
}

/** Assunto para quando o convite vai por e-mail. */
export function assuntoConvite(businessName: string, destino: string): string {
  return `${businessName ? `${businessName}: ` : ''}convite para a vitrine de ${destino} na Froc Rota Turismo`.slice(0, 120);
}

/** Abertura escrita pela IA: valida e descarta qualquer coisa fora das regras. */
export function aberturaValida(txt: unknown): string {
  const t = String(txt || '').replace(/\s+/g, ' ').trim();
  if (t.length < 60 || t.length > 320) return '';
  if (FORBIDDEN.test(t) || /https?:|www\.|R\$|\d{2,}\s?%/i.test(t)) return '';
  return t;
}

/** Convite pronto: dados reais do banco + abertura personalizada pela IA (se a IA falhar, usa a abertura padrão). */
export async function buildPartnerInvite(p: {
  businessName: string;
  destinoSlug: string;
  categoria: string;
  rating?: number | null;
  ratings?: number;
  concorrentes?: number | null;
  planoMinimoCents?: number | null;
}): Promise<string> {
  const d = findDestinoBrasil(p.destinoSlug);
  const dados: DadosConvite = {
    businessName: p.businessName,
    destino: d?.nome || 'sua cidade',
    destinoSlug: d?.slug,
    categoria: p.categoria,
    rating: p.rating,
    ratings: p.ratings,
    concorrentes: p.concorrentes,
    planoMinimoCents: p.planoMinimoCents,
  };
  if (resolveGeminiKeySlots().length === 0) return montarConvite(dados);
  try {
    const knowledge = await getSiteKnowledgeText({ compact: true });
    const { data } = await generateResilientJson<{ abertura: string }>({
      contents: JSON.stringify({
        negocio: p.businessName,
        tipo: CAT_LABEL[p.categoria] || p.categoria,
        destino: dados.destino,
        atrativosDoDestino: d?.atrativos.slice(0, 4) ?? [],
        notaGoogle: typeof p.rating === 'number' ? { nota: p.rating, avaliacoes: p.ratings || 0 } : null,
      }),
      config: {
        systemInstruction: `Você escreve SÓ a abertura (2 frases, 120 a 280 caracteres) de um convite de WhatsApp da Froc Rota Turismo para um negócio de turismo anunciar no site.
Fale direto com o dono, cite o nome do negócio e algo REAL do destino (um atrativo da lista) ligado ao tipo de negócio. Se houver nota do Google 4 ou mais, elogie a nota com o número exato.
Desperte curiosidade e a sensação de oportunidade, com tom caloroso e brasileiro. Sem emojis, sem links, sem preços, sem percentuais.
PROIBIDO: inventar números de visitas/clientes, prometer resultado, desconto, cupom, plano grátis, "últimas vagas".
Regras do site:\n${knowledge}`,
        responseMimeType: 'application/json',
        responseSchema: { type: Type.OBJECT, properties: { abertura: { type: Type.STRING } }, required: ['abertura'] },
      },
      timeoutMs: 12_000,
      validate: (x) => aberturaValida(x?.abertura) !== '',
    });
    return montarConvite({ ...dados, abertura: aberturaValida(data.abertura) });
  } catch {
    return montarConvite(dados);
  }
}
