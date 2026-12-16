/** Funções puras do Radar de parceiros (testadas em tests/radar-convite.test.ts). */

/** Limite diário recomendado de primeiros contatos pelo WhatsApp comum (protege o número de bloqueio). */
export const LIMITE_DIARIO_RECOMENDADO = 40;

/** Celular brasileiro (DDD + 9 + 8 dígitos). Telefone fixo não tem WhatsApp: devolve null. */
export function celularBR(phone: string): string | null {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length !== 11 || d[2] !== '9') return null;
  return `55${d}`;
}

export function whatsappLink(phone: string, text: string): string | null {
  const cel = celularBR(phone);
  if (!cel) return null;
  return `https://wa.me/${cel}?text=${encodeURIComponent(text)}`;
}

/** Texto para e-mail: sem a marcação *negrito* do WhatsApp. */
export function textoParaEmail(text: string): string {
  return text.replace(/\*([^*\n]+)\*/g, '$1');
}

