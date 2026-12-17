/**
 * Contato, fotos e vídeos do anúncio (funções puras, testadas em tests/anuncio-contato-galeria.test.ts).
 *
 * - WhatsApp, telefone e um link de divulgação aparecem como botões no anúncio.
 * - Galeria: até 10 fotos enviadas do aparelho (guardadas no próprio site) e até 3 vídeos estilo reels por link.
 */

export const MAX_FOTOS = 10;
export const MAX_VIDEOS = 3;
/** Endereço público das fotos enviadas pelos anunciantes. */
export const PREFIXO_FOTO_ANUNCIO = '/api/fotos/anuncio/';
/** Tamanho máximo da foto já reduzida no aparelho (base64). */
export const MAX_FOTO_BASE64 = 700_000;

function digitos(v: unknown): string {
  return String(v ?? '').replace(/\D/g, '');
}

/** Número brasileiro com DDD (10 ou 11 dígitos). Aceita +55 e 0 na frente. '' = vazio; null = inválido. */
function nacional(v: unknown): string | null {
  let d = digitos(v);
  if (!d) return '';
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.startsWith('0') && !d.startsWith('0800') && !d.startsWith('0300')) d = d.slice(1);
  if (/^0[38]00\d{7}$/.test(d)) return d; // 0800 / 0300
  if (!/^[1-9][1-9]\d{8,9}$/.test(d)) return null;
  if (d.length === 11 && d[2] !== '9') return null;
  return d;
}

/** WhatsApp: guardado como 55 + DDD + número (formato do wa.me). */
export function normalizarWhatsapp(v: unknown): string | null {
  const n = nacional(v);
  if (n === null) return null;
  if (!n) return '';
  if (n.startsWith('0')) return null; // 0800 não tem WhatsApp
  return `55${n}`;
}

/** Telefone para o botão "Ligar": DDD + número (ou 0800). */
export function normalizarTelefone(v: unknown): string | null {
  return nacional(v);
}

/** Mostra o número do jeito que as pessoas leem: (24) 99812-3456. */
export function formatarTelefoneBR(d: string): string {
  const n = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  if (/^0[38]00\d{7}$/.test(n)) return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7)}`;
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return n;
}

/** Link de divulgação: só https, sem endereço interno nem "javascript:". '' = vazio; null = inválido. */
export function normalizarLink(v: unknown): string | null {
  let s = String(v ?? '').trim();
  if (!s) return '';
  if (s.length > 300) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s.replace(/^\/+/, '')}`;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol === 'http:') u.protocol = 'https:';
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  if (!host.includes('.') || host === 'localhost' || /^[\d.]+$/.test(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }
  return u.toString();
}

export type PlataformaVideo = 'instagram' | 'tiktok' | 'youtube';
export interface VideoReel {
  plataforma: PlataformaVideo;
  id: string;
  /** Link limpo, guardado no anúncio. */
  url: string;
  /** Endereço do player embutido. */
  embed: string;
}

/** Reconhece link de reel do Instagram, vídeo do TikTok ou YouTube Shorts. null = não reconhecido. */
export function videoReel(v: unknown): VideoReel | null {
  const s = String(v ?? '').trim();
  if (!s || s.length > 400) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  const partes = u.pathname.split('/').filter(Boolean);
  if (host === 'instagram.com') {
    const i = partes.findIndex((p) => p === 'reel' || p === 'reels' || p === 'p' || p === 'tv');
    const id = i >= 0 ? partes[i + 1] : '';
    if (!id || !/^[A-Za-z0-9_-]{5,40}$/.test(id)) return null;
    return {
      plataforma: 'instagram',
      id,
      url: `https://www.instagram.com/reel/${id}/`,
      embed: `https://www.instagram.com/reel/${id}/embed`,
    };
  }
  if (host === 'tiktok.com') {
    const i = partes.indexOf('video');
    const id = i >= 0 ? partes[i + 1] : '';
    if (!id || !/^\d{8,25}$/.test(id)) return null;
    const usuario = partes.find((p) => p.startsWith('@')) || '@video';
    return {
      plataforma: 'tiktok',
      id,
      url: `https://www.tiktok.com/${usuario}/video/${id}`,
      embed: `https://www.tiktok.com/embed/v2/${id}`,
    };
  }
  if (host === 'youtube.com' || host === 'youtu.be' || host === 'youtube-nocookie.com') {
    let id = '';
    if (host === 'youtu.be') id = partes[0] || '';
    else if (partes[0] === 'shorts' || partes[0] === 'embed' || partes[0] === 'live') id = partes[1] || '';
    else if (partes[0] === 'watch') id = u.searchParams.get('v') || '';
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
    return {
      plataforma: 'youtube',
      id,
      url: `https://www.youtube.com/shorts/${id}`,
      embed: `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`,
    };
  }
  return null;
}

/** Explica por que o link de vídeo não foi aceito (mensagem para o anunciante). */
export function motivoVideoInvalido(v: unknown): string {
  const s = String(v ?? '').toLowerCase();
  if (/vm\.tiktok\.com|vt\.tiktok\.com/.test(s)) {
    return 'Link curto do TikTok não funciona: abra o vídeo no navegador e copie o endereço completo (com /video/).';
  }
  if (/instagram\.com\/stories/.test(s)) return 'Stories somem em 24h: use o link de um reel ou post.';
  return 'Use o link de um reel do Instagram, vídeo do TikTok ou YouTube Shorts.';
}

/** Lista de vídeos do anúncio: só links reconhecidos, sem repetir, no máximo 3. */
export function limparVideos(lista: unknown): { videos: string[]; invalidos: string[] } {
  const entrada = Array.isArray(lista) ? lista : [];
  const videos: string[] = [];
  const invalidos: string[] = [];
  for (const item of entrada) {
    const bruto = String(item ?? '').trim();
    if (!bruto) continue;
    const v = videoReel(bruto);
    if (!v) {
      invalidos.push(bruto.slice(0, 120));
      continue;
    }
    if (!videos.includes(v.url)) videos.push(v.url);
  }
  return { videos: videos.slice(0, MAX_VIDEOS), invalidos };
}

/** Foto da galeria aceita: enviada ao site (/api/fotos/anuncio/...), imagem antiga do site ou https. */
export function fotoValida(url: unknown): string | null {
  const s = String(url ?? '').trim();
  if (new RegExp(`^${PREFIXO_FOTO_ANUNCIO.replace(/\//g, '\\/')}[A-Za-z0-9]{16,40}\\.jpg$`).test(s)) return s;
  if (s.startsWith('/src/assets/images/') && !s.includes('..')) return s;
  if (/^https:\/\/[^\s"'<>]+$/i.test(s) && s.length <= 500) return s;
  return null;
}

export function limparGaleria(lista: unknown): string[] {
  const entrada = Array.isArray(lista) ? lista : [];
  const out: string[] = [];
  for (const item of entrada) {
    const f = fotoValida(item);
    if (f && !out.includes(f)) out.push(f);
  }
  return out.slice(0, MAX_FOTOS);
}

/** Valida a foto enviada (JPEG/WebP já reduzido no aparelho). */
export function lerFotoEnviada(value: unknown): { mime: string; data: string } | null {
  const m = String(value ?? '').match(/^data:(image\/(?:jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  if (m[2].length > MAX_FOTO_BASE64 || m[2].length < 1_000) return null;
  return { mime: m[1] === 'image/jpg' ? 'image/jpeg' : m[1], data: m[2] };
}

/** Lê contato do formulário. Devolve erro em português quando algo foi preenchido errado. */
export function lerContato(body: Record<string, unknown>): {
  ok: boolean;
  erro?: string;
  whatsapp?: string;
  contactPhone?: string;
  externalUrl?: string;
} {
  const w = body.whatsapp === undefined ? undefined : normalizarWhatsapp(body.whatsapp);
  if (w === null) return { ok: false, erro: 'WhatsApp inválido: use DDD + número, ex.: (24) 99812-3456.' };
  const t = body.contactPhone === undefined ? undefined : normalizarTelefone(body.contactPhone);
  if (t === null) return { ok: false, erro: 'Telefone inválido: use DDD + número, ex.: (24) 3371-1234.' };
  const l = body.externalUrl === undefined ? undefined : normalizarLink(body.externalUrl);
  if (l === null) return { ok: false, erro: 'Link inválido: use um endereço como https://seusite.com.br ou instagram.com/seuperfil.' };
  return { ok: true, whatsapp: w, contactPhone: t, externalUrl: l };
}

/** Mensagem pronta que o turista envia no WhatsApp ao tocar no botão. */
export function linkWhatsappAnuncio(whatsapp: string, tituloAnuncio: string): string {
  const texto = `Olá! Vi o anúncio "${tituloAnuncio}" na Froc Rota Turismo e quero mais informações.`;
  return `https://wa.me/${digitos(whatsapp)}?text=${encodeURIComponent(texto)}`;
}
