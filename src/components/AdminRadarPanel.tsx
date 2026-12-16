import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Copy, Download, ExternalLink, Image as ImageIcon, Mail, MapPin, Search, Send, SkipForward, Sparkles, Star, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { celularBR, LIMITE_DIARIO_RECOMENDADO, textoParaEmail, whatsappLink } from '../lib/radar.ts';

/**
 * Radar de parceiros: encontra negócios de turismo REAIS no Google Maps para a equipe convidar.
 * Regras do Google Maps: só o "place_id" fica guardado; nome, telefone e site são lidos na hora.
 * O convite é enviado pela própria equipe (WhatsApp/e-mail). "Envio em sequência" deixa tudo pronto e a equipe só
 * confirma cada envio com 1 clique: disparo 100% automático para quem não pediu é proibido pelo WhatsApp e bloqueia o número.
 */

const IMAGEM_CONVITE = '/og-convite-parceiro.jpg';

const CATEGORIAS = [
  { id: 'barco', label: 'Passeio de barco / lancha', q: 'passeio de barco' },
  { id: 'passeio', label: 'Passeios e agências de turismo', q: 'agência de passeios turísticos' },
  { id: 'pousada', label: 'Pousadas e hotéis', q: 'pousada' },
  { id: 'casa', label: 'Casas e apartamentos de temporada', q: 'aluguel de temporada' },
  { id: 'restaurante', label: 'Restaurantes', q: 'restaurante' },
  { id: 'guia', label: 'Guias de turismo', q: 'guia de turismo' },
  { id: 'aventura', label: 'Aventura (rafting, trilha, voo livre)', q: 'turismo de aventura' },
  { id: 'transfer', label: 'Transfer e receptivo', q: 'transfer turístico' },
];

interface Found {
  placeId: string;
  name: string;
  address: string;
  phone: string;
  website: string;
  rating: number | null;
  ratings: number;
  mapsUrl: string;
}
interface Prospect {
  id: number;
  placeId: string;
  destino: string;
  categoria: string;
  status: string;
  note: string;
  createdAt: string;
}
interface DestinoOpt {
  slug: string;
  nome: string;
  uf: string;
}

const FIELDS = ['id', 'displayName', 'formattedAddress', 'nationalPhoneNumber', 'websiteURI', 'rating', 'userRatingCount', 'googleMapsURI', 'businessStatus'];

function toFound(p: Record<string, unknown>): Found {
  return {
    placeId: String(p.id || ''),
    name: String(p.displayName || ''),
    address: String(p.formattedAddress || ''),
    phone: String(p.nationalPhoneNumber || ''),
    website: String(p.websiteURI || ''),
    rating: typeof p.rating === 'number' ? p.rating : null,
    ratings: Number(p.userRatingCount || 0),
    mapsUrl: String(p.googleMapsURI || ''),
  };
}

/** Mostra o texto como o WhatsApp mostra: *negrito* e links clicáveis. */
const TextoWhats: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split('\n').map((linha, i) => (
      <React.Fragment key={i}>
        {i > 0 && <br />}
        {linha.split(/(\*[^*\n]+\*|https?:\/\/\S+)/g).map((parte, j) =>
          /^\*[^*]+\*$/.test(parte) ? (
            <strong key={j}>{parte.slice(1, -1)}</strong>
          ) : /^https?:\/\//.test(parte) ? (
            <a key={j} href={parte} target="_blank" rel="noopener noreferrer" className="text-[#027eb5] underline break-all">
              {parte}
            </a>
          ) : (
            <React.Fragment key={j}>{parte}</React.Fragment>
          )
        )}
      </React.Fragment>
    ))}
  </>
);

/** Copia a imagem do convite (com o logo) para colar no WhatsApp. O navegador só aceita PNG na área de transferência. */
async function copiarImagemConvite(): Promise<boolean> {
  try {
    const blob = await (await fetch(IMAGEM_CONVITE)).blob();
    const bmp = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0);
    const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!png || typeof ClipboardItem === 'undefined') return false;
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

function hojeChave(): string {
  return `radar-envios-${new Date().toISOString().slice(0, 10)}`;
}
function enviosHoje(): number {
  try {
    return Number(localStorage.getItem(hojeChave()) || 0);
  } catch {
    return 0;
  }
}
function somarEnvioHoje(): number {
  const n = enviosHoje() + 1;
  try {
    localStorage.setItem(hojeChave(), String(n));
  } catch {
    /* navegador sem armazenamento */
  }
  return n;
}

interface Convite {
  text: string;
  link?: string;
  assunto?: string;
}

/** Pré-visualização do convite como chega no WhatsApp: cartão com o logo + mensagem. */
const PreviaConvite: React.FC<{
  convite: Convite;
  phone: string;
  email?: string;
  onChange: (text: string) => void;
  onEnviado?: () => void;
  onClose?: () => void;
}> = ({ convite, phone, onChange, onEnviado, onClose }) => {
  const { notify } = useApp();
  const [editando, setEditando] = useState(false);
  const wa = whatsappLink(phone, convite.text);
  const mailto = `mailto:?subject=${encodeURIComponent(convite.assunto || 'Convite Froc Rota Turismo')}&body=${encodeURIComponent(
    textoParaEmail(convite.text)
  )}`;
  return (
    <div className="mt-2 rounded-2xl overflow-hidden border border-[#111111]/15" data-testid="previa-convite">
      <div className="px-3 py-2 bg-[#13233f] text-white flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#e3c271]">Como o convite chega no WhatsApp</span>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Fechar convite" className="p-1 rounded hover:bg-white/10">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
      <div className="p-3 bg-[#efe7dd]">
        <div className="ml-auto max-w-[460px] rounded-xl rounded-tr-sm bg-[#d9fdd3] shadow-sm p-1.5">
          <a
            href={convite.link || '/anuncie'}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-lg overflow-hidden bg-white/70"
          >
            <img src={IMAGEM_CONVITE} alt="Convite Froc Rota Turismo com o logo" className="w-full h-auto block" />
            <div className="px-2 py-1.5 text-[11px] leading-snug">
              <div className="font-bold text-[#111111]">Convite especial para anunciar na Froc Rota Turismo</div>
              <div className="text-[#111111]/60">froc-rota-turismo.vercel.app</div>
            </div>
          </a>
          <div className="px-1.5 pt-2 pb-1 text-[13px] leading-relaxed text-[#111111] whitespace-normal">
            <TextoWhats text={convite.text} />
          </div>
        </div>
      </div>
      {editando && (
        <div className="p-3 bg-white border-t border-[#111111]/10">
          <textarea
            value={convite.text}
            onChange={(e) => onChange(e.target.value)}
            rows={12}
            className="w-full p-2 rounded-lg border border-[#111111]/20 text-xs"
            aria-label="Mensagem de convite"
          />
        </div>
      )}
      <div className="p-3 bg-white border-t border-[#111111]/10 flex flex-wrap gap-2 text-xs">
        {wa ? (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onEnviado?.()}
            className="min-h-[40px] px-4 rounded-lg bg-[#25D366] text-[#0b2e13] font-extrabold inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" /> Enviar no WhatsApp
          </a>
        ) : (
          <span className="min-h-[40px] px-3 rounded-lg bg-[#fff4d6] text-[#5c4300] font-semibold inline-flex items-center">
            {phone ? 'Telefone fixo no Google (sem WhatsApp): ligue ou envie por e-mail.' : 'Sem telefone no Google: envie por e-mail ou pelo site.'}
          </span>
        )}
        <button
          type="button"
          onClick={async () => notify((await copiarImagemConvite()) ? 'Imagem copiada: cole no WhatsApp junto com o texto.' : 'Use "Baixar imagem".', 'success')}
          className="min-h-[40px] px-3 rounded-lg border border-[#111111]/25 font-bold inline-flex items-center gap-1.5"
        >
          <ImageIcon className="w-4 h-4" /> Copiar imagem com logo
        </button>
        <a
          href={IMAGEM_CONVITE}
          download="convite-froc-rota.jpg"
          className="min-h-[40px] px-3 rounded-lg border border-[#111111]/25 font-bold inline-flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" /> Baixar imagem
        </a>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(convite.text);
            notify('Texto copiado.', 'success');
          }}
          className="min-h-[40px] px-3 rounded-lg border border-[#111111]/25 font-bold inline-flex items-center gap-1.5"
        >
          <Copy className="w-4 h-4" /> Copiar texto
        </button>
        <a href={mailto} className="min-h-[40px] px-3 rounded-lg border border-[#111111]/25 font-bold inline-flex items-center gap-1.5">
          <Mail className="w-4 h-4" /> Enviar por e-mail
        </a>
        <button
          type="button"
          onClick={() => setEditando((v) => !v)}
          className="min-h-[40px] px-3 rounded-lg border border-[#111111]/25 font-bold"
        >
          {editando ? 'Fechar edição' : 'Editar texto'}
        </button>
      </div>
    </div>
  );
};

const RadarInner: React.FC = () => {
  const { apiFetch, notify } = useApp();
  const places = useMapsLibrary('places') as unknown as {
    Place: {
      searchByText: (r: Record<string, unknown>) => Promise<{ places: Array<Record<string, unknown>> }>;
      new (o: { id: string }): { fetchFields: (o: { fields: string[] }) => Promise<unknown> } & Record<string, unknown>;
    };
  } | null;
  const [destinos, setDestinos] = useState<DestinoOpt[]>([]);
  const [destino, setDestino] = useState('paraty');
  const [cat, setCat] = useState('barco');
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [details, setDetails] = useState<Record<string, Found>>({});
  const [invite, setInvite] = useState<({ placeId: string; destino: string; categoria: string } & Convite) | null>(null);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [fila, setFila] = useState<Found[] | null>(null);
  const [posFila, setPosFila] = useState(0);
  const [conviteFila, setConviteFila] = useState<Convite | null>(null);
  const [hoje, setHoje] = useState(() => enviosHoje());

  const loadProspects = useCallback(async () => {
    try {
      const r = await apiFetch<{ prospects: Prospect[] }>('/api/admin/prospects');
      setProspects(r.prospects || []);
    } catch {
      /* sem permissão ou offline */
    }
  }, [apiFetch]);

  useEffect(() => {
    fetch('/api/brasil/destinos')
      .then((r) => r.json())
      .then((d: { destinos?: DestinoOpt[] }) => setDestinos(d.destinos || []))
      .catch(() => {});
    void loadProspects();
  }, [loadProspects]);

  const dest = destinos.find((d) => d.slug === destino);
  const catInfo = CATEGORIAS.find((c) => c.id === cat)!;

  const search = async () => {
    if (!places || !dest) return;
    setSearching(true);
    setError(null);
    try {
      const { places: list } = await places.Place.searchByText({
        textQuery: `${catInfo.q} em ${dest.nome} ${dest.uf}`,
        fields: FIELDS,
        language: 'pt-BR',
        region: 'br',
        maxResultCount: 20,
      });
      setFound((list || []).filter((p) => p.businessStatus !== 'CLOSED_PERMANENTLY').map(toFound));
    } catch (err) {
      setError(
        'O Google Maps recusou a busca. Ative a "Places API (New)" no Google Cloud para a mesma chave do mapa (VITE_GOOGLE_MAPS_API_KEY).'
      );
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  const loadDetails = async (placeId: string) => {
    if (!places || details[placeId]) return;
    try {
      const p = new places.Place({ id: placeId });
      await p.fetchFields({ fields: FIELDS.filter((f) => f !== 'id') });
      setDetails((d) => ({ ...d, [placeId]: toFound({ ...p, id: placeId }) }));
    } catch {
      /* lugar removido do Maps */
    }
  };

  const save = async (f: Found) => {
    try {
      await apiFetch('/api/admin/prospects', {
        method: 'POST',
        body: JSON.stringify({ placeId: f.placeId, destino: destino, categoria: cat }),
      });
      notify(`${f.name} salvo no radar.`, 'success');
      await loadProspects();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar.', 'error');
    }
  };

  const pedirConvite = useCallback(
    (f: Found, destinoSlug: string, categoria: string) =>
      apiFetch<Convite>('/api/admin/prospects/invite', {
        method: 'POST',
        body: JSON.stringify({ businessName: f.name, destino: destinoSlug, categoria, rating: f.rating, ratings: f.ratings }),
      }),
    [apiFetch]
  );

  const makeInvite = async (f: Found, destinoSlug: string, categoria: string) => {
    try {
      const r = await pedirConvite(f, destinoSlug, categoria);
      setInvite({ placeId: f.placeId, destino: destinoSlug, categoria, ...r });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao gerar convite.', 'error');
    }
  };

  /** Depois de abrir o WhatsApp: guarda no radar como "Contatado" e soma no contador do dia. */
  const marcarContatado = async (f: Found, destinoSlug: string, categoria: string) => {
    setHoje(somarEnvioHoje());
    try {
      const existente = prospects.find((p) => p.placeId === f.placeId);
      if (existente) {
        if (existente.status === 'novo') {
          await apiFetch(`/api/admin/prospects/${existente.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'contatado' }) });
        }
      } else {
        await apiFetch('/api/admin/prospects', {
          method: 'POST',
          body: JSON.stringify({ placeId: f.placeId, destino: destinoSlug, categoria, status: 'contatado' }),
        });
      }
      await loadProspects();
    } catch {
      /* o envio já foi aberto; o radar atualiza na próxima vez */
    }
  };

  // Envio em sequência: prepara o convite do contato da vez antes do clique (o WhatsApp abre na hora).
  const atual = fila ? fila[posFila] : undefined;
  useEffect(() => {
    if (!atual) return;
    let vivo = true;
    setConviteFila(null);
    pedirConvite(atual, destino, cat)
      .then((r) => vivo && setConviteFila(r))
      .catch(() => vivo && notify('Não consegui gerar o convite deste contato. Use "Pular".', 'error'));
    return () => {
      vivo = false;
    };
  }, [atual, destino, cat, pedirConvite, notify]);

  const proximo = () => {
    if (!fila) return;
    if (posFila + 1 >= fila.length) {
      notify(`Envio em sequência concluído: ${fila.length} contato(s).`, 'success');
      setFila(null);
      setSelecionados(new Set());
      return;
    }
    setPosFila(posFila + 1);
  };

  const setStatus = async (p: Prospect, status: string) => {
    try {
      await apiFetch(`/api/admin/prospects/${p.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await loadProspects();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro.', 'error');
    }
  };

  const savedIds = new Set(prospects.map((p) => p.placeId));
  const statusDe = (placeId: string) => prospects.find((p) => p.placeId === placeId)?.status;
  /** Quem pediu SAIR, já foi contatado ou já anuncia não entra no envio em sequência. */
  const podeConvidar = (f: Found) => Boolean(celularBR(f.phone)) && !['recusou', 'contatado', 'interessado', 'anunciante'].includes(statusDe(f.placeId) || '');
  const elegiveis = found.filter(podeConvidar);

  const card = (f: Found, actions: React.ReactNode) => (
    <div key={f.placeId} className="p-3 rounded-xl border border-[#111111]/15 bg-white text-xs space-y-1.5">
      <div className="flex flex-wrap justify-between gap-2">
        <strong className="text-sm">{f.name}</strong>
        {f.rating !== null && (
          <span className="inline-flex items-center gap-0.5 font-bold">
            <Star className="w-3 h-3" /> {f.rating.toFixed(1)} ({f.ratings} no Google)
          </span>
        )}
      </div>
      <div className="text-[#111111]/70 inline-flex items-center gap-1">
        <MapPin className="w-3 h-3" /> {f.address}
      </div>
      <div className="flex flex-wrap gap-3">
        {f.phone && <span>📞 {f.phone}</span>}
        {f.website && (
          <a href={f.website} target="_blank" rel="noopener noreferrer" className="underline">
            site
          </a>
        )}
        {f.mapsUrl && (
          <a href={f.mapsUrl} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-0.5">
            Google Maps <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      <div className="flex flex-wrap gap-2 pt-1">{actions}</div>
      {invite?.placeId === f.placeId && (
        <PreviaConvite
          convite={invite}
          phone={f.phone}
          onChange={(text) => setInvite({ ...invite, text })}
          onEnviado={() => void marcarContatado(f, invite.destino, invite.categoria)}
          onClose={() => setInvite(null)}
        />
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {fila && atual && createPortal(
        <div role="dialog" aria-modal="true" aria-label="Envio em sequência" className="fixed inset-0 z-[95] bg-black/55 flex items-end sm:items-center justify-center p-2">
          <div className="w-full max-w-2xl max-h-[94vh] overflow-auto bg-white rounded-2xl shadow-2xl" data-testid="envio-sequencia">
            <div className="p-4 bg-[#13233f] text-white rounded-t-2xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-extrabold">
                  🚀 Envio em sequência · <span className="text-[#e3c271]">{posFila + 1} de {fila.length}</span>
                </div>
                <button type="button" onClick={() => setFila(null)} aria-label="Encerrar envio" className="p-1 rounded hover:bg-white/10">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div className="h-full bg-[#e3c271]" style={{ width: `${(posFila / fila.length) * 100}%` }} />
              </div>
              <div className={`text-[11px] ${hoje >= LIMITE_DIARIO_RECOMENDADO ? 'text-[#ffb4b4] font-bold' : 'text-white/75'}`}>
                Hoje: {hoje} convite(s) enviados.{' '}
                {hoje >= LIMITE_DIARIO_RECOMENDADO
                  ? `Passou de ${LIMITE_DIARIO_RECOMENDADO}: pare por hoje para o WhatsApp não bloquear seu número.`
                  : `Recomendado: até ${LIMITE_DIARIO_RECOMENDADO} por dia para proteger seu número.`}
              </div>
            </div>
            <div className="p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-base">{atual.name}</strong>
                {atual.rating !== null && (
                  <span className="inline-flex items-center gap-0.5 font-bold">
                    <Star className="w-3 h-3" /> {atual.rating.toFixed(1)} ({atual.ratings} no Google)
                  </span>
                )}
              </div>
              <div className="text-[#111111]/70">
                {atual.address} · 📞 {atual.phone}
              </div>
              {conviteFila ? (
                <PreviaConvite
                  convite={conviteFila}
                  phone={atual.phone}
                  onChange={(text) => setConviteFila({ ...conviteFila, text })}
                  onEnviado={() => {
                    void marcarContatado(atual, destino, cat);
                    window.setTimeout(proximo, 400);
                  }}
                />
              ) : (
                <div className="p-6 text-center text-[#111111]/60 font-semibold">Preparando o convite personalizado…</div>
              )}
            </div>
            <div className="sticky bottom-0 p-3 bg-white border-t border-[#111111]/10 flex flex-wrap items-center gap-2 rounded-b-2xl">
              {conviteFila && whatsappLink(atual.phone, conviteFila.text) ? (
                <a
                  href={whatsappLink(atual.phone, conviteFila.text)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void marcarContatado(atual, destino, cat);
                    window.setTimeout(proximo, 400);
                  }}
                  className="flex-1 min-w-[200px] min-h-[48px] px-4 rounded-xl bg-[#25D366] text-[#0b2e13] text-sm font-extrabold inline-flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" /> Enviar e ir para o próximo
                </a>
              ) : (
                <span className="flex-1 min-h-[48px] inline-flex items-center justify-center text-xs font-semibold text-[#111111]/60">
                  Preparando…
                </span>
              )}
              <button
                type="button"
                onClick={proximo}
                className="min-h-[48px] px-4 rounded-xl border border-[#111111]/25 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <SkipForward className="w-4 h-4" /> Pular este
              </button>
              <p className="basis-full text-[11px] text-[#111111]/60 text-center">
                Cada envio abre o WhatsApp com tudo pronto; o contato vai para “Contatado” e o próximo aparece.
              </p>
            </div>
          </div>
        </div>,
        document.body
      )}
      <div className="p-4 rounded-2xl border-2 border-[#111111] bg-white space-y-3">
        <h3 className="text-sm font-extrabold inline-flex items-center gap-2">
          <Search className="w-4 h-4" /> Radar de parceiros: negócios reais no Google Maps
        </h3>
        <p className="text-xs text-[#111111]/70">
          Escolha o destino e o tipo de negócio. A lista vem do Google Maps com nota, telefone e site. Cada convite sai
          personalizado, com o logo, a proposta e o link. Marque vários e use o <strong>envio em sequência</strong>: você só
          confirma cada envio com 1 clique.
        </p>
        <div className="grid sm:grid-cols-3 gap-2">
          <select
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            className="min-h-[42px] px-2 rounded-lg border border-[#111111]/25 text-xs bg-white"
            aria-label="Destino"
          >
            {destinos.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.nome} ({d.uf})
              </option>
            ))}
          </select>
          <select
            value={cat}
            onChange={(e) => setCat(e.target.value)}
            className="min-h-[42px] px-2 rounded-lg border border-[#111111]/25 text-xs bg-white"
            aria-label="Tipo de negócio"
          >
            {CATEGORIAS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={search}
            disabled={!places || searching}
            className="min-h-[42px] rounded-lg bg-[#111111] text-[#39FF14] text-xs font-extrabold disabled:opacity-50"
          >
            {searching ? 'Buscando…' : !places ? 'Carregando Google Maps…' : 'Buscar no Google Maps'}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-xs font-semibold text-[#FF1493]">
            {error}
          </p>
        )}
        {found.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#f6f2e8] border border-[#c9a24a]/40 text-xs" data-testid="barra-sequencia">
            <span className="font-semibold text-[#111111]/80 mr-auto">
              {elegiveis.length} com celular prontos para convidar
              {found.length - elegiveis.length > 0 ? ` · ${found.length - elegiveis.length} sem celular ou já contatados` : ''}
            </span>
            <button
              type="button"
              disabled={elegiveis.length === 0}
              onClick={() => setSelecionados(new Set(elegiveis.map((f) => f.placeId)))}
              className="min-h-[38px] px-3 rounded-lg border border-[#111111]/25 bg-white font-bold disabled:opacity-50"
            >
              Selecionar todos com celular
            </button>
            <button
              type="button"
              disabled={selecionados.size === 0}
              onClick={() => {
                setFila(found.filter((f) => selecionados.has(f.placeId) && podeConvidar(f)));
                setPosFila(0);
              }}
              className="min-h-[38px] px-4 rounded-lg bg-[#13233f] text-[#e3c271] font-extrabold disabled:opacity-50"
            >
              🚀 Envio em sequência ({selecionados.size})
            </button>
          </div>
        )}
        <div className="grid md:grid-cols-2 gap-2">
          {found.map((f) =>
            card(
              f,
              <>
                <button
                  type="button"
                  disabled={savedIds.has(f.placeId)}
                  onClick={() => void save(f)}
                  className="min-h-[36px] px-3 rounded-lg border border-[#111111]/25 font-bold disabled:opacity-50"
                >
                  {savedIds.has(f.placeId) ? 'No radar ✓' : 'Salvar no radar'}
                </button>
                <button
                  type="button"
                  onClick={() => void makeInvite(f, destino, cat)}
                  className="min-h-[36px] px-3 rounded-lg froc-btn-neon font-bold inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ver convite
                </button>
                {podeConvidar(f) ? (
                  <label className="min-h-[36px] px-2.5 rounded-lg border border-[#111111]/25 font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selecionados.has(f.placeId)}
                      onChange={(e) =>
                        setSelecionados((old) => {
                          const n = new Set(old);
                          if (e.target.checked) n.add(f.placeId);
                          else n.delete(f.placeId);
                          return n;
                        })
                      }
                    />
                    Na sequência
                  </label>
                ) : statusDe(f.placeId) && statusDe(f.placeId) !== 'novo' ? (
                  <span className="min-h-[36px] px-2.5 rounded-lg bg-[#111111]/5 font-semibold inline-flex items-center">
                    {statusDe(f.placeId) === 'recusou' ? 'Pediu para não contatar' : `Já ${statusDe(f.placeId)}`}
                  </span>
                ) : null}
              </>
            )
          )}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-extrabold">Meu radar ({prospects.length})</h3>
        {prospects.length === 0 && <p className="text-xs text-[#111111]/70">Nenhum negócio salvo ainda.</p>}
        {prospects.map((p) => {
          const f = details[p.placeId];
          return (
            <div key={p.id} className="p-3 rounded-xl border border-[#111111]/15 bg-white text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold">
                  {p.destino} · {CATEGORIAS.find((c) => c.id === p.categoria)?.label || p.categoria}
                </span>
                <select
                  value={p.status}
                  onChange={(e) => void setStatus(p, e.target.value)}
                  className="min-h-[36px] px-2 rounded-lg border border-[#111111]/25 bg-white"
                  aria-label="Situação do contato"
                >
                  <option value="novo">Novo</option>
                  <option value="contatado">Contatado</option>
                  <option value="interessado">Interessado</option>
                  <option value="recusou">Recusou / não contatar</option>
                  <option value="anunciante">Virou anunciante 🎉</option>
                </select>
              </div>
              {f ? (
                card(
                  f,
                  <button
                    type="button"
                    onClick={() => void makeInvite(f, p.destino, p.categoria)}
                    disabled={p.status === 'recusou'}
                    className="min-h-[36px] px-3 rounded-lg froc-btn-neon font-bold disabled:opacity-50"
                  >
                    Ver convite
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => void loadDetails(p.placeId)}
                  className="min-h-[36px] px-3 rounded-lg border border-[#111111]/25 font-bold"
                >
                  Ver dados do Google
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AdminRadarPanel: React.FC = () => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  if (!apiKey) {
    return <p className="text-xs text-[#111111]/70">Falta a chave VITE_GOOGLE_MAPS_API_KEY na Vercel para usar o radar.</p>;
  }
  return (
    <APIProvider apiKey={apiKey} language="pt-BR" region="BR">
      <RadarInner />
    </APIProvider>
  );
};
