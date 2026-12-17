import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Globe, Image as ImageIcon, MessageCircle, Phone, Play, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { fotoReduzida } from '../lib/fotoReduzida.ts';
import {
  formatarTelefoneBR,
  linkWhatsappAnuncio,
  MAX_FOTOS,
  MAX_VIDEOS,
  motivoVideoInvalido,
  normalizarLink,
  normalizarTelefone,
  normalizarWhatsapp,
  videoReel,
} from '../../api/_lib/anuncio-midia.ts';

const campo = 'w-full min-h-[44px] px-3 py-2 rounded-lg border-2 border-[#111111]/20 bg-white text-sm text-[#111111] focus:border-[#111111] outline-none';
const rotulo = 'block text-xs font-bold text-[#111111] mb-1';
const ajuda = 'text-[11px] mt-1';

export interface ContatoAnuncio {
  whatsapp: string;
  contactPhone: string;
  externalUrl: string;
}

/** WhatsApp, telefone e link de divulgação (todos opcionais; o que for preenchido vira botão no anúncio). */
export const CamposContato: React.FC<{ valor: ContatoAnuncio; onChange: (v: ContatoAnuncio) => void; prefixoId: string }> = ({
  valor,
  onChange,
  prefixoId,
}) => {
  const zapOk = !valor.whatsapp.trim() || normalizarWhatsapp(valor.whatsapp) !== null;
  const telOk = !valor.contactPhone.trim() || normalizarTelefone(valor.contactPhone) !== null;
  const linkOk = !valor.externalUrl.trim() || normalizarLink(valor.externalUrl) !== null;
  return (
    <fieldset className="space-y-3 p-3 rounded-xl border-2 border-[#111111]/15" data-testid="campos-contato">
      <legend className="px-1 text-sm font-extrabold text-[#111111]">Contato no anúncio</legend>
      <p className="text-[11px] text-[#111111]/65 -mt-1">O que você preencher vira botão no anúncio para o turista falar com você.</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${prefixoId}-zap`} className={rotulo}>
            WhatsApp
          </label>
          <input
            id={`${prefixoId}-zap`}
            inputMode="tel"
            autoComplete="tel"
            placeholder="(24) 99812-3456"
            value={valor.whatsapp}
            onChange={(e) => onChange({ ...valor, whatsapp: e.target.value })}
            className={campo}
            aria-invalid={!zapOk}
          />
          {!zapOk && <p className={`${ajuda} text-[#B00020] font-semibold`}>Use DDD + número de celular.</p>}
        </div>
        <div>
          <label htmlFor={`${prefixoId}-tel`} className={rotulo}>
            Telefone
          </label>
          <input
            id={`${prefixoId}-tel`}
            inputMode="tel"
            autoComplete="tel"
            placeholder="(24) 3371-1234"
            value={valor.contactPhone}
            onChange={(e) => onChange({ ...valor, contactPhone: e.target.value })}
            className={campo}
            aria-invalid={!telOk}
          />
          {!telOk && <p className={`${ajuda} text-[#B00020] font-semibold`}>Use DDD + número.</p>}
        </div>
      </div>
      <div>
        <label htmlFor={`${prefixoId}-link`} className={rotulo}>
          Link para divulgar (site, Instagram, cardápio, promoção…)
        </label>
        <input
          id={`${prefixoId}-link`}
          inputMode="url"
          placeholder="https://seusite.com.br ou instagram.com/seuperfil"
          value={valor.externalUrl}
          onChange={(e) => onChange({ ...valor, externalUrl: e.target.value })}
          className={campo}
          aria-invalid={!linkOk}
        />
        {!linkOk && <p className={`${ajuda} text-[#B00020] font-semibold`}>Link inválido. Ex.: https://seusite.com.br</p>}
      </div>
    </fieldset>
  );
};

/** Galeria: até 10 fotos enviadas do celular ou do computador. A 1ª é a capa. */
export const GaleriaFotos: React.FC<{ fotos: string[]; onChange: (f: string[]) => void }> = ({ fotos, onChange }) => {
  const { apiFetch, notify } = useApp();
  const [enviando, setEnviando] = useState(0);

  const adicionar = async (lista: FileList | null) => {
    const arquivos = Array.from(lista || []);
    if (!arquivos.length) return;
    const vagas = MAX_FOTOS - fotos.length;
    if (vagas <= 0) {
      notify(`Limite de ${MAX_FOTOS} fotos. Remova uma para colocar outra.`, 'info');
      return;
    }
    if (arquivos.length > vagas) notify(`Só cabem mais ${vagas} foto(s): as primeiras foram usadas.`, 'info');
    let atuais = [...fotos];
    // Uma de cada vez: no celular, abrir várias fotos juntas estoura a memória.
    for (const arq of arquivos.slice(0, vagas)) {
      setEnviando((n) => n + 1);
      try {
        const image = await fotoReduzida(arq);
        const r = await apiFetch<{ url: string }>('/api/merchant/fotos', { method: 'POST', body: JSON.stringify({ image }) });
        atuais = [...atuais, r.url].slice(0, MAX_FOTOS);
        onChange(atuais);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Não foi possível enviar a foto.', 'error');
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  };

  const mover = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= fotos.length) return;
    const n = [...fotos];
    [n[i], n[j]] = [n[j], n[i]];
    onChange(n);
  };

  return (
    <fieldset className="space-y-2 p-3 rounded-xl border-2 border-[#111111]/15" data-testid="galeria-fotos">
      <legend className="px-1 text-sm font-extrabold text-[#111111]">
        Fotos ({fotos.length}/{MAX_FOTOS})
      </legend>
      <p className="text-[11px] text-[#111111]/65 -mt-1">A primeira foto é a capa do anúncio. Use as setas para mudar a ordem.</p>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {fotos.map((f, i) => (
          <div key={f} className="relative rounded-lg overflow-hidden border border-[#111111]/20 bg-[#f4f4f4] aspect-square">
            <img src={f} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" loading="lazy" />
            {i === 0 && (
              <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#111111] text-[#39FF14] text-[9px] font-extrabold">CAPA</span>
            )}
            <div className="absolute bottom-0 inset-x-0 flex justify-between bg-black/55">
              <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Mover foto ${i + 1} para trás`} className="p-1.5 text-white disabled:opacity-30">
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => onChange(fotos.filter((x) => x !== f))} aria-label={`Remover foto ${i + 1}`} className="p-1.5 text-white">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => mover(i, 1)} disabled={i === fotos.length - 1} aria-label={`Mover foto ${i + 1} para frente`} className="p-1.5 text-white disabled:opacity-30">
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
        {fotos.length < MAX_FOTOS && (
          <label
            className={`aspect-square rounded-lg border-2 border-dashed border-[#111111]/40 flex flex-col items-center justify-center gap-1 text-[11px] font-extrabold text-[#111111] cursor-pointer text-center p-1 ${
              enviando ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <ImageIcon className="w-5 h-5" aria-hidden="true" />
            {enviando ? 'Enviando…' : 'Adicionar fotos'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              multiple
              className="sr-only"
              aria-label="Adicionar fotos da galeria ou do computador"
              onChange={(e) => {
                void adicionar(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        )}
      </div>
    </fieldset>
  );
};

const NOME_PLATAFORMA = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube Shorts' } as const;

/** Até 3 vídeos estilo reels por link (Instagram, TikTok ou YouTube Shorts). */
export const CamposVideos: React.FC<{ videos: string[]; onChange: (v: string[]) => void; prefixoId: string }> = ({ videos, onChange, prefixoId }) => {
  const linhas = Array.from({ length: MAX_VIDEOS }, (_, i) => videos[i] ?? '');
  return (
    <fieldset className="space-y-2 p-3 rounded-xl border-2 border-[#111111]/15" data-testid="campos-videos">
      <legend className="px-1 text-sm font-extrabold text-[#111111]">Vídeos estilo reels (até {MAX_VIDEOS})</legend>
      <p className="text-[11px] text-[#111111]/65 -mt-1">Cole o link de um reel do Instagram, vídeo do TikTok ou YouTube Shorts.</p>
      {linhas.map((v, i) => {
        const r = v.trim() ? videoReel(v) : null;
        return (
          <div key={i}>
            <label htmlFor={`${prefixoId}-video-${i}`} className="sr-only">
              Link do vídeo {i + 1}
            </label>
            <input
              id={`${prefixoId}-video-${i}`}
              inputMode="url"
              placeholder={`Link do vídeo ${i + 1}`}
              value={v}
              onChange={(e) => {
                const n = [...linhas];
                n[i] = e.target.value;
                onChange(n);
              }}
              className={campo}
              aria-invalid={Boolean(v.trim() && !r)}
            />
            {v.trim() && (
              <p className={`${ajuda} font-semibold ${r ? 'text-[#0a7a2f]' : 'text-[#B00020]'}`}>
                {r ? `✓ ${NOME_PLATAFORMA[r.plataforma]}` : motivoVideoInvalido(v)}
              </p>
            )}
          </div>
        );
      })}
    </fieldset>
  );
};

/** Botões de contato no anúncio (o que o anunciante preencheu). */
export const BotoesContato: React.FC<{ titulo: string; whatsapp?: string | null; contactPhone?: string | null; externalUrl?: string | null }> = ({
  titulo,
  whatsapp,
  contactPhone,
  externalUrl,
}) => {
  if (!whatsapp && !contactPhone && !externalUrl) return null;
  let host = '';
  try {
    host = externalUrl ? new URL(externalUrl).hostname.replace(/^www\./, '') : '';
  } catch {
    host = '';
  }
  const botao = 'min-h-[48px] px-4 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2';
  return (
    <div className="grid gap-2" data-testid="botoes-contato">
      {whatsapp && (
        <a href={linkWhatsappAnuncio(whatsapp, titulo)} target="_blank" rel="noopener noreferrer" className={`${botao} bg-[#25D366] text-[#0b2e13]`}>
          <MessageCircle className="w-5 h-5" aria-hidden="true" /> Chamar no WhatsApp
        </a>
      )}
      {contactPhone && (
        <a href={`tel:+55${contactPhone.replace(/\D/g, '')}`} className={`${botao} bg-[#111111] text-white`}>
          <Phone className="w-5 h-5" aria-hidden="true" /> Ligar: {formatarTelefoneBR(contactPhone)}
        </a>
      )}
      {externalUrl && (
        <a href={externalUrl} target="_blank" rel="noopener noreferrer nofollow ugc" className={`${botao} border-2 border-[#111111] bg-white text-[#111111]`}>
          <Globe className="w-5 h-5" aria-hidden="true" /> Visitar {host || 'site'}
        </a>
      )}
    </div>
  );
};

/** Galeria de fotos (rolagem lateral) para o turista. */
export const GaleriaAnuncio: React.FC<{ fotos?: string[] | null; titulo: string }> = ({ fotos, titulo }) => {
  const lista = (fotos || []).filter(Boolean);
  if (lista.length < 2) return null;
  return (
    <div data-testid="galeria-anuncio">
      <h4 className="text-sm font-semibold text-[#111111] mb-2">Fotos ({lista.length})</h4>
      <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1">
        {lista.map((f, i) => (
          <a key={f} href={f} target="_blank" rel="noopener noreferrer" className="snap-start shrink-0 w-[78%] sm:w-[46%]">
            <img src={f} alt={`${titulo} — foto ${i + 1}`} loading="lazy" className="w-full aspect-[4/3] object-cover rounded-xl border border-[#111111]/15" />
          </a>
        ))}
      </div>
    </div>
  );
};

/** Reels: o vídeo só carrega quando a pessoa toca (economiza internet e memória do celular). */
export const ReelsAnuncio: React.FC<{ videos?: string[] | null }> = ({ videos }) => {
  const lista = (videos || []).map((v) => videoReel(v)).filter((v): v is NonNullable<ReturnType<typeof videoReel>> => Boolean(v));
  const [aberto, setAberto] = useState<string | null>(null);
  if (!lista.length) return null;
  return (
    <div data-testid="reels-anuncio">
      <h4 className="text-sm font-semibold text-[#111111] mb-2">Vídeos</h4>
      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1">
        {lista.map((v) => (
          <div key={v.url} className="snap-start shrink-0 w-[62%] sm:w-[220px] aspect-[9/16] rounded-xl overflow-hidden bg-[#111111] relative">
            {aberto === v.url ? (
              <iframe
                src={v.embed}
                title={`Vídeo ${NOME_PLATAFORMA[v.plataforma]}`}
                className="absolute inset-0 w-full h-full border-0"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                loading="lazy"
              />
            ) : (
              <button
                type="button"
                onClick={() => setAberto(v.url)}
                className="absolute inset-0 w-full h-full flex flex-col items-center justify-center gap-2 text-white bg-gradient-to-b from-[#1b355a] to-[#111111]"
                aria-label={`Assistir vídeo do ${NOME_PLATAFORMA[v.plataforma]}`}
              >
                {v.plataforma === 'youtube' && (
                  <img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" loading="lazy" />
                )}
                <span className="relative w-14 h-14 rounded-full bg-white/90 text-[#111111] flex items-center justify-center">
                  <Play className="w-7 h-7 ml-1" aria-hidden="true" />
                </span>
                <span className="relative text-xs font-extrabold">{NOME_PLATAFORMA[v.plataforma]}</span>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
