import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Gift, Share2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { getConsent } from '../lib/intent.ts';
import { abrirIndiqueGanhe, carregarInfoIndicacao, InfoIndicacao, reais } from '../lib/indicacao.ts';

/** Regras públicas do programa (uma busca por página). null = carregando ou desligado. */
export function useInfoIndicacao(): InfoIndicacao | null {
  const [info, setInfo] = useState<InfoIndicacao | null>(null);
  useEffect(() => {
    let vivo = true;
    carregarInfoIndicacao().then((i) => vivo && setInfo(i));
    return () => {
      vivo = false;
    };
  }, []);
  return info;
}

const MOEDAS = [
  { l: '6%', d: '0s', e: '🪙' },
  { l: '18%', d: '1.6s', e: '💰' },
  { l: '34%', d: '3.1s', e: '🪙' },
  { l: '58%', d: '0.8s', e: '✨' },
  { l: '72%', d: '2.4s', e: '🪙' },
  { l: '88%', d: '4s', e: '💸' },
];
const BRILHOS = [
  { t: '12%', l: '8%', d: '0s' },
  { t: '20%', l: '92%', d: '.7s' },
  { t: '70%', l: '4%', d: '1.3s' },
  { t: '78%', l: '62%', d: '.4s' },
  { t: '40%', l: '48%', d: '1.9s' },
];

/** Moedas subindo e brilhos piscando (enfeite; some para quem pede menos movimento). */
const Luzes: React.FC = () => (
  <div aria-hidden="true">
    {MOEDAS.map((m, i) => (
      <span key={i} className="ig-moeda" style={{ left: m.l, animationDelay: m.d }}>
        {m.e}
      </span>
    ))}
    {BRILHOS.map((b, i) => (
      <span key={i} className="ig-cintila text-lg" style={{ top: b.t, left: b.l, animationDelay: b.d }}>
        ✦
      </span>
    ))}
  </div>
);

function exemplo(info: InfoIndicacao | null): string {
  const p = info?.planos?.[0];
  return p ? `Plano de ${reais(p.precoCents)} → você recebe ${reais(p.comissaoCents)}` : '';
}

/* ------------------------------------------------------------------ */
/* 1) Faixa grande na página inicial                                   */
/* ------------------------------------------------------------------ */
export const IndiqueGanheBanner: React.FC = () => {
  const info = useInfoIndicacao();
  if (!info?.ativo) return null;
  return (
    <section id="indique-e-ganhe" className="scroll-mt-24" data-testid="indique-banner">
      <div className="ig-moldura">
        <div className="ig-palco px-5 py-8 md:px-10 md:py-12">
          <Luzes />
          <div className="relative grid md:grid-cols-[1fr_auto] gap-8 items-center">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FFD700] text-[#111] text-[11px] font-extrabold uppercase tracking-wider border-2 border-[#111]">
                <Gift className="w-4 h-4" /> Novo · Indique e Ganhe
              </span>
              <h2 className="text-3xl md:text-5xl font-extrabold leading-[1.05] text-white">
                Ganhe <span className="ig-texto-ouro">{info.percentual}%</span> da 1ª mensalidade de cada anunciante que você trouxer
              </h2>
              <p className="text-sm md:text-base text-white/85 max-w-2xl leading-relaxed">
                Conhece uma pousada, um hotel, um passeio de barco, um restaurante ou qualquer comércio de turismo? Mande o seu
                link. Quando ele anunciar na Froc Rota e pagar o primeiro mês, você recebe por Pix.
              </p>
              {info.planos.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {info.planos.map((p) => (
                    <span
                      key={p.nome}
                      className="inline-flex flex-wrap items-center gap-x-1.5 px-3 py-2 rounded-xl bg-white/10 border border-white/25 text-xs font-bold backdrop-blur-sm"
                    >
                      {p.nome}: {reais(p.precoCents)} → <b className="text-[#39FF14]">você ganha {reais(p.comissaoCents)}</b>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={abrirIndiqueGanhe}
                  className="ig-botao min-h-[52px] px-7 rounded-2xl text-base font-extrabold inline-flex items-center gap-2"
                >
                  🎁 Quero meu link
                </button>
                <button
                  type="button"
                  onClick={abrirIndiqueGanhe}
                  className="min-h-[52px] px-5 rounded-2xl border-2 border-white/50 text-sm font-bold hover:bg-white/10"
                >
                  Como funciona
                </button>
              </div>
            </div>
            <div className="hidden md:flex items-center justify-center" aria-hidden="true">
              <div className="ig-quica">
                <div className="ig-moeda-grande w-48 h-48 rounded-full flex flex-col items-center justify-center border-4 border-[#111]">
                  <span className="text-6xl font-extrabold text-[#111] leading-none">{info.percentual}%</span>
                  <span className="text-xs font-extrabold text-[#111] mt-1 uppercase">para você</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ */
/* 1b) Faixa iluminada fina logo abaixo do topo                        */
/* ------------------------------------------------------------------ */
export const IndiqueGanheFaixa: React.FC = () => {
  const info = useInfoIndicacao();
  if (!info?.ativo) return null;
  return (
    <button
      type="button"
      onClick={abrirIndiqueGanhe}
      data-testid="indique-faixa"
      className="group block w-full text-left"
      aria-label={`Indique um anunciante e ganhe ${info.percentual}% — ver como funciona`}
    >
      <div className="ig-palco rounded-none px-4 py-3">
        <div className="relative max-w-7xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center">
          <span className="ig-quica text-2xl" aria-hidden="true">🎁</span>
          <span className="text-sm md:text-base font-extrabold">
            Indique um anunciante e ganhe <span className="ig-texto-ouro text-lg md:text-xl">{info.percentual}%</span> da 1ª mensalidade
            {exemplo(info) ? <span className="hidden md:inline text-white/80 font-bold"> · {exemplo(info)}</span> : null}
          </span>
          <span className="ig-botao min-h-[38px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center">Pegar meu link →</span>
        </div>
      </div>
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* 1c) Cartão na "Minha conta"                                          */
/* ------------------------------------------------------------------ */
export const IndiqueGanheCartaoConta: React.FC = () => {
  const info = useInfoIndicacao();
  if (!info?.ativo) return null;
  return (
    <div className="ig-moldura">
      <div className="ig-palco px-4 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#39FF14]">Indique e Ganhe</p>
          <p className="font-extrabold">
            Ganhe <span className="ig-texto-ouro">{info.percentual}%</span> da 1ª mensalidade de cada anunciante que você trouxer
          </p>
        </div>
        <button type="button" onClick={abrirIndiqueGanhe} className="ig-botao relative min-h-[46px] px-5 rounded-xl text-sm font-extrabold">
          🎁 Ver meu link e ganhos
        </button>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 2) Botão brilhante no topo do site                                  */
/* ------------------------------------------------------------------ */
export const IndiqueGanheBotaoTopo: React.FC<{ variante?: 'topo' | 'barra' }> = ({ variante = 'topo' }) => {
  const info = useInfoIndicacao();
  if (!info?.ativo) return null;
  if (variante === 'barra') {
    return (
      <button
        type="button"
        onClick={abrirIndiqueGanhe}
        className="ig-botao min-h-[40px] inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0"
      >
        🎁 Indique e Ganhe {info.percentual}%
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={abrirIndiqueGanhe}
      aria-label={`Indique e ganhe ${info.percentual}%`}
      className="ig-botao min-h-[42px] px-3 sm:px-4 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
    >
      <span aria-hidden="true">🎁</span>
      <span className="hidden sm:inline">Ganhe {info.percentual}%</span>
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* 3) Aba lateral fixa (sempre à mão, em qualquer parte da página)     */
/* ------------------------------------------------------------------ */
export const IndiqueGanheAbaLateral: React.FC<{ escondido: boolean }> = ({ escondido }) => {
  const info = useInfoIndicacao();
  if (!info?.ativo || escondido) return null;
  return (
    <button
      type="button"
      onClick={abrirIndiqueGanhe}
      aria-label={`Indique e ganhe ${info.percentual}% — abrir`}
      className="ig-botao fixed right-0 top-[38%] z-[55] rounded-l-2xl rounded-r-none border-r-0 px-2 py-4 text-xs font-extrabold inline-flex flex-col items-center gap-2"
    >
      <span aria-hidden="true" className="text-lg">🎁</span>
      <span className="ig-aba-lateral tracking-wider">Ganhe {info.percentual}%</span>
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* 4) Pop-up (no máximo a cada 2 dias, um pop-up por vez)              */
/* ------------------------------------------------------------------ */
const POPUP_KEY = 'froc_indique_popup_v1';
const POPUP_A_CADA = 2 * 86400000;

export const IndiqueGanhePopup: React.FC<{ blocked: boolean; onVisibleChange?: (v: boolean) => void }> = ({
  blocked,
  onVisibleChange,
}) => {
  const info = useInfoIndicacao();
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    onVisibleChange?.(aberto && !blocked);
  }, [aberto, blocked, onVisibleChange]);

  useEffect(() => {
    if (!info?.ativo) return;
    const recente = () => {
      try {
        return Date.now() - Number(localStorage.getItem(POPUP_KEY) || 0) < POPUP_A_CADA;
      } catch {
        return true;
      }
    };
    if (recente()) return;
    const mostrar = () => {
      if (getConsent() === null || recente()) return; // primeiro o aviso de privacidade
      try {
        localStorage.setItem(POPUP_KEY, String(Date.now()));
      } catch {
        /* ok */
      }
      setAberto(true);
      limpar();
    };
    const onScroll = () => {
      const h = document.documentElement;
      if ((h.scrollTop + window.innerHeight) / h.scrollHeight > 0.4) mostrar();
    };
    const timer = window.setTimeout(mostrar, 25000);
    const limpar = () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return limpar;
  }, [info?.ativo]);

  useEffect(() => {
    if (!aberto || blocked) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aberto, blocked]);

  if (!aberto || blocked || !info?.ativo) return null;
  return (
    <div className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3" onClick={() => setAberto(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Indique e Ganhe"
        className="ig-moldura ig-entra w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ig-palco p-6 pt-7 text-center">
          <Luzes />
          <button
            type="button"
            onClick={() => setAberto(false)}
            aria-label="Fechar"
            className="absolute top-2 right-2 z-10 w-10 h-10 rounded-full hover:bg-white/10 inline-flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="relative space-y-3">
            <div className="ig-quica text-5xl" aria-hidden="true">🎁</div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#39FF14]">Indique e Ganhe</p>
            <h3 className="text-2xl font-extrabold leading-tight">
              Traga um anunciante e ganhe <span className="ig-texto-ouro text-4xl">{info.percentual}%</span>
            </h3>
            <p className="text-sm text-white/85">
              da primeira mensalidade que ele pagar. Comércios, passeios, hotéis, restaurantes — vale para todos.
            </p>
            {exemplo(info) && (
              <p className="inline-block px-3 py-1.5 rounded-lg bg-white/10 border border-white/25 text-xs font-bold">{exemplo(info)}</p>
            )}
            <button
              type="button"
              onClick={() => {
                setAberto(false);
                abrirIndiqueGanhe();
              }}
              className="ig-botao w-full min-h-[52px] rounded-2xl text-base font-extrabold"
            >
              🎁 Pegar meu link agora
            </button>
            <button type="button" onClick={() => setAberto(false)} className="text-xs text-white/70 underline min-h-[40px]">
              Agora não
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 5) Aviso no cadastro do anunciante: "Você chegou pelo convite de…"  */
/* ------------------------------------------------------------------ */
export const ConviteRecebido: React.FC<{ className?: string }> = ({ className = '' }) => {
  const info = useInfoIndicacao();
  if (!info?.ativo || !info.indicador) return null;
  return (
    <div className={`ig-moldura ${className}`} data-testid="convite-recebido">
      <div className="ig-palco px-4 py-3 flex items-center gap-3">
        <span className="ig-quica text-2xl" aria-hidden="true">🎁</span>
        <p className="text-sm font-bold relative">
          {info.indicador.nome ? (
            <>
              Você chegou pelo convite de <span className="ig-texto-ouro">{info.indicador.nome}</span>. Bem-vindo à Froc Rota!
            </>
          ) : (
            <>Você chegou por um convite. Bem-vindo à Froc Rota!</>
          )}
        </p>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* 6) A página do programa (link, ganhos, chave Pix e regulamento)     */
/* ------------------------------------------------------------------ */
interface MinhasIndicacoes {
  ativo: boolean;
  percentual: number;
  codigo: string;
  link: string;
  identidadeOk: boolean;
  pix: { tipo: string; chaveMascarada: string } | null;
  resumo: { indicados: number; aguardandoPagamentoDoAnunciante: number; liberandoCents: number; aPagarCents: number; pagoCents: number };
  indicacoes: Array<{
    anunciante: string;
    status: 'aguardando' | 'liberando' | 'a_pagar' | 'pago' | 'cancelada';
    comissaoCents: number | null;
    criadoEm: string;
    liberaEm: string | null;
    pagoEm: string | null;
  }>;
}

const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

export const STATUS_INDICACAO: Record<MinhasIndicacoes['indicacoes'][number]['status'], { rotulo: (i: MinhasIndicacoes['indicacoes'][number]) => string; cor: string }> = {
  aguardando: { rotulo: () => 'Esperando o 1º pagamento do anunciante', cor: 'bg-[#F2F2F2] text-[#111]' },
  liberando: { rotulo: (i) => `Liberando em ${data(i.liberaEm)}`, cor: 'bg-[#FFF4C2] text-[#5C4600]' },
  a_pagar: { rotulo: () => 'Pronto para receber por Pix', cor: 'bg-[#DFFFD6] text-[#0B5D1E]' },
  pago: { rotulo: (i) => `Pago em ${data(i.pagoEm)}`, cor: 'bg-[#0B5D1E] text-white' },
  cancelada: { rotulo: () => 'Cancelada', cor: 'bg-[#FFE4E4] text-[#9B1C1C]' },
};

export const IndiqueGanheModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { apiFetch, dbUser, notify, requestLogin } = useApp();
  const info = useInfoIndicacao();
  const [minhas, setMinhas] = useState<MinhasIndicacoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [pixTipo, setPixTipo] = useState('cpf');
  const [pixChave, setPixChave] = useState('');
  const [salvandoPix, setSalvandoPix] = useState(false);

  const carregar = useCallback(async () => {
    if (!dbUser) return;
    setErro(null);
    try {
      setMinhas(await apiFetch<MinhasIndicacoes>('/api/tourist/indicacao'));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar seu link agora.');
    }
  }, [apiFetch, dbUser]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const pct = minhas?.percentual ?? info?.percentual ?? 55;
  const textoConvite = minhas
    ? `Anuncie seu negócio de turismo na Froc Rota (passeios, hotéis, pousadas, restaurantes e comércios). Cadastre-se pelo meu link: ${minhas.link}`
    : '';

  const copiar = async () => {
    if (!minhas) return;
    try {
      await navigator.clipboard.writeText(minhas.link);
      setCopiado(true);
      notify('Link copiado! Agora é só mandar para o anunciante.', 'success');
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      notify('Não deu para copiar sozinho. Segure o dedo no link e copie.', 'error');
    }
  };
  const compartilhar = async () => {
    if (!minhas) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Anuncie na Froc Rota', text: textoConvite, url: minhas.link });
        return;
      } catch {
        /* cancelou */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(textoConvite)}`, '_blank', 'noopener');
  };
  const salvarPix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (salvandoPix) return;
    setSalvandoPix(true);
    try {
      const r = await apiFetch<{ pix: MinhasIndicacoes['pix'] }>('/api/tourist/indicacao/pix', {
        method: 'PUT',
        body: JSON.stringify({ tipo: pixTipo, chave: pixChave }),
      });
      setMinhas((m) => (m ? { ...m, pix: r.pix } : m));
      setPixChave('');
      notify('Chave Pix salva. É para ela que mandamos sua comissão.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Chave Pix inválida.', 'error');
    } finally {
      setSalvandoPix(false);
    }
  };

  const desligado = info !== null && !info.ativo && !(minhas && minhas.indicacoes.length > 0);

  return (
    <div className="fixed inset-0 z-[85] bg-black/70 backdrop-blur-xs overflow-y-auto p-3 md:p-8 flex justify-center items-start" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Indique e Ganhe"
        className="ig-moldura ig-entra w-full max-w-3xl my-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="rounded-[calc(1.5rem-3px)] overflow-hidden bg-white">
          {/* Cabeçalho iluminado */}
          <div className="ig-palco px-5 pt-8 pb-7 md:px-8 text-center">
            <Luzes />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="absolute top-3 right-3 z-10 w-11 h-11 rounded-full border border-white/30 hover:bg-white/10 inline-flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="relative space-y-3">
              <div className="ig-quica text-5xl" aria-hidden="true">🎁</div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.25em] text-[#39FF14]">Programa Indique e Ganhe</p>
              <h2 className="text-3xl md:text-4xl font-extrabold leading-tight">
                Você indica. O anunciante entra. <br className="hidden md:block" />
                Você ganha <span className="ig-texto-ouro">{pct}%</span>.
              </h2>
              <p className="text-sm text-white/85 max-w-xl mx-auto">
                {pct}% da primeira mensalidade de cada anunciante que entrar pelo seu link — uma única vez por anunciante, pago por Pix.
              </p>
            </div>
          </div>

          <div className="p-5 md:p-8 space-y-6 text-[#111]">
            {desligado && (
              <p className="p-4 rounded-xl border-2 border-[#111] bg-[#F2F2F2] text-sm font-bold">
                O programa está pausado no momento. Volte em breve!
              </p>
            )}

            {/* Meu link */}
            {!desligado && !dbUser && (
              <div className="p-5 rounded-2xl border-2 border-[#111] bg-[#FFFBE6] text-center space-y-3">
                <p className="font-extrabold">Entre na sua conta para pegar o seu link (é grátis e leva 1 minuto).</p>
                <button type="button" onClick={requestLogin} className="ig-botao min-h-[50px] px-7 rounded-2xl text-sm font-extrabold">
                  Entrar e pegar meu link
                </button>
              </div>
            )}
            {!desligado && dbUser && !minhas && !erro && <p className="text-sm font-bold animate-pulse">Preparando seu link…</p>}
            {erro && (
              <div className="p-4 rounded-xl border-2 border-[#FF1493] text-sm flex items-center justify-between gap-3">
                <span>{erro}</span>
                <button type="button" onClick={carregar} className="min-h-[42px] px-4 rounded-xl froc-btn-pink text-xs font-bold">
                  Tentar de novo
                </button>
              </div>
            )}
            {!desligado && minhas && (
              <div className="space-y-5">
                <div className="ig-caixa-link p-4 md:p-5 rounded-2xl border-2 border-[#111] bg-[#0b0620] text-white space-y-3">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFD700]">Seu link de indicação</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      readOnly
                      value={minhas.link}
                      aria-label="Seu link de indicação"
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 min-h-[48px] px-3 rounded-xl bg-white text-[#111] text-sm font-mono-tabular border-2 border-[#FFD700]"
                    />
                    <button
                      type="button"
                      onClick={copiar}
                      className="ig-botao min-h-[48px] px-5 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2"
                    >
                      {copiado ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copiado ? 'Copiado!' : 'Copiar'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(textoConvite)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 rounded-xl bg-[#25D366] text-[#111] border-2 border-[#111] text-sm font-extrabold inline-flex items-center gap-2"
                    >
                      💬 Mandar no WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={compartilhar}
                      className="min-h-[44px] px-4 rounded-xl border-2 border-white/40 text-sm font-bold inline-flex items-center gap-2 hover:bg-white/10"
                    >
                      <Share2 className="w-4 h-4" /> Compartilhar
                    </button>
                    <span className="min-h-[44px] px-4 rounded-xl bg-white/10 text-sm font-bold inline-flex items-center">
                      Código: <b className="ml-1 tracking-widest text-[#FFD700]">{minhas.codigo}</b>
                    </span>
                  </div>
                </div>

                {/* Meus ganhos */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { t: 'Anunciantes indicados', v: String(minhas.resumo.indicados), c: 'border-[#111]' },
                    { t: 'Liberando (7 dias)', v: reais(minhas.resumo.liberandoCents), c: 'border-[#FFD700]' },
                    { t: 'Pronto para receber', v: reais(minhas.resumo.aPagarCents), c: 'border-[#39FF14]' },
                    { t: 'Já recebido', v: reais(minhas.resumo.pagoCents), c: 'border-[#FF1493]' },
                  ].map((k) => (
                    <div key={k.t} className={`p-3 rounded-2xl border-2 ${k.c} bg-white`}>
                      <div className="text-[11px] font-bold text-[#111]/70">{k.t}</div>
                      <div className="text-xl font-extrabold font-mono-tabular mt-0.5">{k.v}</div>
                    </div>
                  ))}
                </div>

                {/* Para receber */}
                <div className="p-4 rounded-2xl border-2 border-[#111]/15 space-y-3">
                  <h3 className="font-extrabold">Onde você recebe</h3>
                  {!minhas.identidadeOk && (
                    <p className="text-xs p-3 rounded-xl bg-[#FFF4C2] border border-[#5C4600]/30">
                      Para receber, conclua a verificação de identidade no topo de <b>Minhas Viagens</b> (CPF + foto do documento + selfie). Isso protege
                      você e os anunciantes contra fraude.
                    </p>
                  )}
                  {minhas.pix ? (
                    <p className="text-sm">
                      Chave Pix cadastrada ({minhas.pix.tipo}): <b className="font-mono-tabular">{minhas.pix.chaveMascarada}</b>
                    </p>
                  ) : (
                    <p className="text-sm text-[#111]/75">Cadastre a chave Pix que vai receber suas comissões.</p>
                  )}
                  <form onSubmit={salvarPix} className="flex flex-col sm:flex-row gap-2">
                    <select
                      aria-label="Tipo de chave Pix"
                      value={pixTipo}
                      onChange={(e) => setPixTipo(e.target.value)}
                      className="min-h-[46px] px-3 rounded-xl border-2 border-[#111]/25 text-sm font-bold bg-white"
                    >
                      <option value="cpf">CPF</option>
                      <option value="cnpj">CNPJ</option>
                      <option value="email">E-mail</option>
                      <option value="celular">Celular</option>
                      <option value="aleatoria">Chave aleatória</option>
                    </select>
                    <input
                      aria-label="Chave Pix"
                      value={pixChave}
                      onChange={(e) => setPixChave(e.target.value)}
                      placeholder={minhas.pix ? 'Trocar a chave Pix' : 'Sua chave Pix'}
                      maxLength={80}
                      className="flex-1 min-w-0 min-h-[46px] px-3 rounded-xl border-2 border-[#111]/25 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={salvandoPix || !pixChave.trim()}
                      className="min-h-[46px] px-5 rounded-xl bg-[#111] text-[#39FF14] text-sm font-extrabold disabled:opacity-50"
                    >
                      {salvandoPix ? 'Salvando…' : 'Salvar chave'}
                    </button>
                  </form>
                </div>

                {/* Minhas indicações */}
                <div className="space-y-2">
                  <h3 className="font-extrabold">Seus anunciantes</h3>
                  {minhas.indicacoes.length === 0 ? (
                    <p className="text-sm text-[#111]/70 p-4 rounded-xl border border-dashed border-[#111]/30">
                      Ninguém entrou pelo seu link ainda. Que tal mandar agora para aquela pousada ou passeio que você conhece? 🚀
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#111]/10 rounded-2xl border-2 border-[#111]/15 overflow-hidden">
                      {minhas.indicacoes.map((i, n) => (
                        <li key={n} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white">
                          <div className="min-w-0">
                            <div className="font-bold truncate">{i.anunciante}</div>
                            <div className="text-[11px] text-[#111]/60">Entrou em {data(i.criadoEm)}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {i.comissaoCents ? <b className="font-mono-tabular">{reais(i.comissaoCents)}</b> : null}
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${STATUS_INDICACAO[i.status].cor}`}>
                              {STATUS_INDICACAO[i.status].rotulo(i)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {/* Como funciona */}
            <div className="grid md:grid-cols-3 gap-3">
              {[
                { n: '1', e: '🔗', t: 'Pegue seu link', d: 'Cada pessoa tem o seu. Copie ou mande direto no WhatsApp.' },
                { n: '2', e: '🏨', t: 'O anunciante se cadastra', d: 'Comércio, passeio, hotel, restaurante… entra pelo seu link ou digita seu código.' },
                { n: '3', e: '💸', t: 'Você recebe por Pix', d: `Pagou a 1ª mensalidade? ${pct}% é seu, liberado em ${info?.diasLiberacao ?? 7} dias.` },
              ].map((p) => (
                <div key={p.n} className="p-4 rounded-2xl border-2 border-[#111] bg-white relative overflow-hidden">
                  <span className="absolute -right-2 -top-4 text-7xl font-extrabold text-[#FFD700]/30" aria-hidden="true">{p.n}</span>
                  <div className="text-3xl" aria-hidden="true">{p.e}</div>
                  <div className="font-extrabold mt-1">{p.t}</div>
                  <p className="text-xs text-[#111]/75 mt-1">{p.d}</p>
                </div>
              ))}
            </div>

            {info && info.planos.length > 0 && (
              <div className="rounded-2xl border-2 border-[#111] overflow-hidden">
                <div className="px-4 py-2 bg-[#111] text-[#FFD700] text-xs font-extrabold uppercase tracking-wider">Quanto você ganha</div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] text-[#111]/60">
                      <th className="px-4 py-2">Plano do anunciante</th>
                      <th className="px-4 py-2">1ª mensalidade</th>
                      <th className="px-4 py-2">Você recebe</th>
                    </tr>
                  </thead>
                  <tbody>
                    {info.planos.map((p) => (
                      <tr key={p.nome} className="border-t border-[#111]/10">
                        <td className="px-4 py-2 font-bold">{p.nome}</td>
                        <td className="px-4 py-2 font-mono-tabular">{reais(p.precoCents)}</td>
                        <td className="px-4 py-2 font-mono-tabular font-extrabold text-[#0B5D1E]">{reais(p.comissaoCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <details className="rounded-2xl border border-[#111]/20 p-4 text-xs text-[#111]/80 leading-relaxed">
              <summary className="font-extrabold text-sm text-[#111] cursor-pointer">Regulamento</summary>
              <ol className="list-decimal pl-5 mt-2 space-y-1.5">
                <li>Vale para anunciantes novos (comércios, passeios, hotéis, pousadas, restaurantes e demais negócios de turismo) que se cadastram pelo seu link ou digitam o seu código no cadastro.</li>
                <li>O prêmio é um só por anunciante, para sempre: se ele apagar o anúncio, a empresa ou a conta e se cadastrar de novo (mesmo CPF/CNPJ ou mesmo dono), não gera outro prêmio.</li>
                <li>Você ganha {pct}% do valor da primeira mensalidade paga pelo anunciante, uma única vez por anunciante. As renovações seguintes não geram nova comissão.</li>
                <li>O valor fica liberando por {info?.diasLiberacao ?? 7} dias depois do pagamento (prazo de arrependimento do anunciante). Se a cobrança for devolvida ou contestada, a comissão é cancelada.</li>
                <li>Para receber: conta com identidade verificada e chave Pix cadastrada. A equipe Froc Rota paga por Pix para essa chave.</li>
                <li>Não vale indicar a si mesmo nem uma empresa no seu CPF, usar contas falsas ou receber numa chave Pix de outra pessoa. A equipe confere cada pagamento com o sistema antifraude; fraude cancela as comissões.</li>
                <li>Cada anunciante tem um só indicador: o primeiro link/código usado no cadastro. O link fica guardado por 60 dias no aparelho de quem clicou.</li>
                <li>A Froc Rota pode mudar ou encerrar o programa; quem já foi indicado mantém o percentual combinado no dia do cadastro.</li>
              </ol>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
};
