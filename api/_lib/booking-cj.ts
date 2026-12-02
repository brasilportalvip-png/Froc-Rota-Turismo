/**
 * Booking.com pelo programa de afiliados do CJ (Commission Junction).
 *
 * Como funciona: o cliente clica no link rastreado do CJ, cai no Booking.com já na busca do destino
 * e reserva por lá. O Booking paga a comissão ao Froc Rota pelo CJ (estadia, voo, atração ou carro concluídos).
 *
 * Configuração (Vercel → Settings → Environment Variables):
 * - CJ_PID: número do seu site no CJ (cj.com → Account → Websites, ao lado do nome do site);
 * - CJ_BOOKING_AID: número do anúncio/link do Booking.com no CJ (Links → anunciante Booking.com → "Get HTML", é o 2º número de click-PID-AID).
 * Sem esses números, a seção some e o site segue normal.
 */

const CJ_CLICK = 'https://www.tkqlhce.com/click';

export type TipoBooking = 'hospedagem' | 'atracoes' | 'carros' | 'voos';

export function bookingCjIds(): { pid: string; aid: string } | null {
  const pid = String(process.env.CJ_PID || '').trim();
  const aid = String(process.env.CJ_BOOKING_AID || '').trim();
  if (!/^\d{4,12}$/.test(pid) || !/^\d{4,12}$/.test(aid)) return null;
  return { pid, aid };
}

export function bookingCjConfigurado(): boolean {
  return bookingCjIds() !== null;
}

const dataOk = (d?: string) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);

/** Página do Booking.com (sem rastreio) para o destino e o tipo pedido. */
export function urlBooking(p: {
  tipo: TipoBooking;
  cidade: string;
  checkin?: string;
  checkout?: string;
  adultos?: number;
}): string {
  if (p.tipo === 'hospedagem') {
    const q = new URLSearchParams({ ss: `${p.cidade}, Brasil`, lang: 'pt-br', selected_currency: 'BRL', no_rooms: '1' });
    const adultos = Math.max(1, Math.min(30, Math.floor(Number(p.adultos) || 2)));
    q.set('group_adults', String(adultos));
    if (dataOk(p.checkin) && dataOk(p.checkout) && String(p.checkout) > String(p.checkin)) {
      q.set('checkin', String(p.checkin));
      q.set('checkout', String(p.checkout));
    }
    return `https://www.booking.com/searchresults.pt-br.html?${q.toString()}`;
  }
  if (p.tipo === 'atracoes') return 'https://www.booking.com/attractions/index.pt-br.html';
  if (p.tipo === 'carros') return 'https://www.booking.com/cars/index.pt-br.html';
  return 'https://www.booking.com/flights/index.pt-br.html';
}

/** Link rastreado do CJ (click-PID-AID?url=...). `sid` identifica de qual destino veio a venda no relatório do CJ. */
export function linkBookingCj(p: Parameters<typeof urlBooking>[0] & { slug: string }): string | null {
  const ids = bookingCjIds();
  if (!ids) return null;
  const sid = `froc-${p.slug}-${p.tipo}`.replace(/[^a-z0-9-]/gi, '').slice(0, 64);
  return `${CJ_CLICK}-${ids.pid}-${ids.aid}?url=${encodeURIComponent(urlBooking(p))}&sid=${sid}`;
}

/** Os quatro links do destino, prontos para a tela. */
export function linksBookingDoDestino(p: { slug: string; cidade: string; checkin?: string; checkout?: string; adultos?: number }) {
  const tipos: TipoBooking[] = ['hospedagem', 'atracoes', 'carros', 'voos'];
  const out: Partial<Record<TipoBooking, string>> = {};
  for (const tipo of tipos) {
    const l = linkBookingCj({ ...p, tipo });
    if (l) out[tipo] = l;
  }
  return out;
}
