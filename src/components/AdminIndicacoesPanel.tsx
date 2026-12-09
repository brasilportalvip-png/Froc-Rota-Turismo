import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { reais } from '../lib/indicacao.ts';

type Status = 'aguardando' | 'liberando' | 'a_pagar' | 'pago' | 'cancelada';
interface Linha {
  id: string;
  merchantNome: string;
  afiliadoNome: string;
  codigo: string;
  percentual: number;
  status: Status;
  criadoEm: string;
  baseCents?: number;
  comissaoCents?: number;
  liberaEm?: string;
  pagoEm?: string;
  pagoPor?: string;
  comprovante?: string;
  motivoCancelamento?: string;
  identidadeOk: boolean | null;
  alertas?: string[];
  pix: { tipo: string; chave: string } | null;
}
interface Dados {
  config: { ativo: boolean; percentual: number; atualizadoEm: string | null; atualizadoPor: string | null };
  resumo: { indicados: number; aguardandoPagamentoDoAnunciante: number; liberandoCents: number; aPagarCents: number; pagoCents: number };
  indicacoes: Linha[];
}

const ROTULO: Record<Status, string> = {
  aguardando: 'Esperando o anunciante pagar',
  liberando: 'Liberando (7 dias)',
  a_pagar: 'A PAGAR',
  pago: 'Pago',
  cancelada: 'Cancelada',
};
const COR: Record<Status, string> = {
  aguardando: 'bg-[#F2F2F2] text-[#111]',
  liberando: 'bg-[#FFF4C2] text-[#5C4600]',
  a_pagar: 'bg-[#39FF14] text-[#111]',
  pago: 'bg-[#0B5D1E] text-white',
  cancelada: 'bg-[#FFE4E4] text-[#9B1C1C]',
};
const dataBr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');

/** Painel do Admin → 🎁 Indicações: chave liga/desliga, percentual e pagamento das comissões por Pix. */
export const AdminIndicacoesPanel: React.FC = () => {
  const { apiFetch, notify } = useApp();
  const [d, setD] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [pct, setPct] = useState('');
  const [pagando, setPagando] = useState<string | null>(null);
  const [comprovante, setComprovante] = useState('');
  const [conferi, setConferi] = useState(false);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      const r = await apiFetch<Dados>('/api/admin/indicacoes');
      setD(r);
      setPct(String(r.config.percentual));
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar.');
    }
  }, [apiFetch]);
  useEffect(() => {
    carregar();
  }, [carregar]);

  const salvarConfig = async (mudanca: { ativo?: boolean; percentual?: number }) => {
    if (salvando) return;
    setSalvando(true);
    try {
      const r = await apiFetch<{ config: Dados['config'] }>('/api/admin/indicacoes/config', {
        method: 'PATCH',
        body: JSON.stringify(mudanca),
      });
      setD((x) => (x ? { ...x, config: r.config } : x));
      setPct(String(r.config.percentual));
      notify(
        mudanca.ativo !== undefined
          ? r.config.ativo
            ? 'Indique e Ganhe LIGADO: aparece no site inteiro.'
            : 'Indique e Ganhe DESLIGADO: some do site. Quem já foi indicado continua valendo.'
          : `Percentual salvo: ${r.config.percentual}% para as próximas indicações.`,
        'success'
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Erro ao salvar.', 'error');
    } finally {
      setSalvando(false);
    }
  };

  const acao = async (id: string, tipo: 'pago' | 'cancelar') => {
    if (tipo === 'cancelar' && !window.confirm('Cancelar esta comissão? Quem indicou não vai receber.')) return;
    try {
      await apiFetch(`/api/admin/indicacoes/${id}/${tipo}`, {
        method: 'POST',
        body: JSON.stringify(tipo === 'pago' ? { comprovante, alertasConferidos: conferi } : { motivo: 'Cancelada pela equipe.' }),
      });
      notify(tipo === 'pago' ? 'Comissão marcada como paga.' : 'Comissão cancelada.', 'success');
      setPagando(null);
      setComprovante('');
      setConferi(false);
      await carregar();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Erro.', 'error');
    }
  };

  if (erro) {
    return (
      <div className="p-4 rounded-xl border-2 border-[#FF1493] text-sm flex justify-between gap-3">
        <span>{erro}</span>
        <button type="button" onClick={carregar} className="min-h-[40px] px-4 rounded-xl froc-btn-pink text-xs font-bold">
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!d) return <p className="text-sm">Carregando indicações…</p>;

  const ligado = d.config.ativo;
  return (
    <div className="space-y-6" data-testid="admin-indicacoes">
      {/* Chave grande */}
      <div className="ig-moldura">
        <div className="ig-palco p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="relative min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#39FF14]">Botão principal</p>
            <h4 className="text-xl font-extrabold">🎁 Indique e Ganhe (anunciantes)</h4>
            <p className="text-xs text-white/80 mt-1 max-w-xl">
              {ligado
                ? `LIGADO: botões, faixa, pop-up e aba lateral aparecem no site. Quem traz um anunciante ganha ${d.config.percentual}% da 1ª mensalidade.`
                : 'DESLIGADO: o programa some do site e novos links não valem. Quem já foi indicado continua valendo.'}
            </p>
            {d.config.atualizadoEm && (
              <p className="text-[11px] text-white/60 mt-1">
                Alterado em {new Date(d.config.atualizadoEm).toLocaleString('pt-BR')}
                {d.config.atualizadoPor ? ` por ${d.config.atualizadoPor}` : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={ligado}
            aria-label="Ligar ou desligar o Indique e Ganhe"
            disabled={salvando}
            onClick={() => salvarConfig({ ativo: !ligado })}
            className={`relative inline-flex h-14 w-[150px] shrink-0 items-center rounded-full border-[3px] border-white transition-colors disabled:opacity-50 ${
              ligado ? 'bg-[#1E9E3E] ig-chave-acesa' : 'bg-[#5A5A5A]'
            }`}
          >
            <span className={`absolute text-base font-extrabold text-white ${ligado ? 'left-4' : 'right-4'}`}>{ligado ? 'LIGADO' : 'DESLIGADO'}</span>
            <span
              className={`inline-block h-10 w-10 rounded-full bg-white border-2 border-[#111] shadow transition-transform ${
                ligado ? 'translate-x-[100px]' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl border border-[#111]/15">
        <label className="text-xs font-bold">
          Percentual para quem indica (10% a 80%)
          <input
            type="number"
            min={10}
            max={80}
            value={pct}
            onChange={(e) => setPct(e.target.value)}
            className="mt-1 block w-28 min-h-[42px] px-3 rounded-lg border-2 border-[#111]/25 text-sm font-mono-tabular"
          />
        </label>
        <button
          type="button"
          disabled={salvando || Number(pct) === d.config.percentual}
          onClick={() => salvarConfig({ percentual: Number(pct) })}
          className="min-h-[42px] px-4 rounded-lg bg-[#111] text-[#39FF14] text-xs font-extrabold disabled:opacity-40"
        >
          Salvar percentual
        </button>
        <p className="text-[11px] text-[#111]/60 max-w-sm">Vale para as próximas indicações. Quem já foi indicado mantém o percentual do dia.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['Indicados', String(d.resumo.indicados)],
          ['Esperando 1º pagamento', String(d.resumo.aguardandoPagamentoDoAnunciante)],
          ['Liberando', reais(d.resumo.liberandoCents)],
          ['A pagar agora', reais(d.resumo.aPagarCents)],
          ['Já pago', reais(d.resumo.pagoCents)],
        ].map(([t, v]) => (
          <div key={t} className="p-3 rounded-xl border-2 border-[#111]/15">
            <div className="text-[11px] font-bold text-[#111]/65">{t}</div>
            <div className="text-lg font-extrabold font-mono-tabular">{v}</div>
          </div>
        ))}
      </div>

      {d.indicacoes.length === 0 ? (
        <p className="text-sm text-[#111]/70 p-4 rounded-xl border border-dashed border-[#111]/30">Nenhuma indicação ainda.</p>
      ) : (
        <div className="space-y-2">
          {d.indicacoes.map((c) => (
            <div key={c.id} className="p-3 rounded-xl border-2 border-[#111]/15 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold">{c.merchantNome}</div>
                  <div className="text-[11px] text-[#111]/65">
                    Indicado por <b>{c.afiliadoNome || '—'}</b> (código {c.codigo}) em {dataBr(c.criadoEm)} · {c.percentual}%
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {c.comissaoCents ? (
                    <span className="text-sm font-mono-tabular">
                      <b>{reais(c.comissaoCents)}</b>
                      <span className="text-[11px] text-[#111]/60"> de {reais(c.baseCents || 0)}</span>
                    </span>
                  ) : null}
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${COR[c.status]}`}>
                    {ROTULO[c.status]}
                    {c.status === 'liberando' ? ` até ${dataBr(c.liberaEm)}` : c.status === 'pago' ? ` em ${dataBr(c.pagoEm)}` : ''}
                  </span>
                </div>
              </div>

              {c.alertas && c.alertas.length > 0 && (
                <div className="p-3 rounded-lg bg-[#FFF0F0] border-2 border-[#D92D20] text-xs text-[#7A1010] space-y-1" data-testid="alerta-fraude">
                  <p className="font-extrabold">🚨 Antifraude: confira antes de pagar</p>
                  <ul className="list-disc pl-5">
                    {c.alertas.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}
              {c.status === 'a_pagar' && (
                <div className="p-3 rounded-lg bg-[#F3FFF0] border border-[#1E9E3E]/40 text-xs space-y-2">
                  {c.pix ? (
                    <p>
                      Pix ({c.pix.tipo}): <b className="font-mono-tabular select-all">{c.pix.chave}</b> — confira se o nome do recebedor é o de{' '}
                      <b>{c.afiliadoNome}</b> antes de enviar.
                    </p>
                  ) : (
                    <p className="text-[#9B1C1C] font-bold">Quem indicou ainda não cadastrou a chave Pix.</p>
                  )}
                  {c.identidadeOk === false && <p className="text-[#9B1C1C] font-bold">Identidade de quem indicou ainda não verificada.</p>}
                  {pagando === c.id ? (
                    <div className="flex flex-wrap gap-2">
                      <input
                        value={comprovante}
                        onChange={(e) => setComprovante(e.target.value)}
                        placeholder="Código do comprovante do Pix (opcional)"
                        aria-label="Comprovante do Pix"
                        maxLength={120}
                        className="flex-1 min-w-[200px] min-h-[40px] px-3 rounded-lg border border-[#111]/25"
                      />
                      {c.alertas && c.alertas.length > 0 && (
                        <label className="w-full flex items-center gap-2 font-bold text-[#7A1010]">
                          <input type="checkbox" checked={conferi} onChange={(e) => setConferi(e.target.checked)} className="w-5 h-5" />
                          Conferi os alertas e quero pagar mesmo assim
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={Boolean(c.alertas?.length) && !conferi}
                        onClick={() => acao(c.id, 'pago')}
                        className="min-h-[40px] px-4 rounded-lg bg-[#1E9E3E] text-white font-extrabold disabled:opacity-40"
                      >
                        Confirmar: já enviei o Pix
                      </button>
                      <button type="button" onClick={() => setPagando(null)} className="min-h-[40px] px-3 rounded-lg border border-[#111]/25">
                        Voltar
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!c.pix || c.identidadeOk === false}
                        onClick={() => setPagando(c.id)}
                        className="min-h-[40px] px-4 rounded-lg bg-[#111] text-[#39FF14] font-extrabold disabled:opacity-40"
                      >
                        Marcar como pago
                      </button>
                      <button type="button" onClick={() => acao(c.id, 'cancelar')} className="min-h-[40px] px-3 rounded-lg border border-[#9B1C1C] text-[#9B1C1C] font-bold">
                        Cancelar comissão
                      </button>
                    </div>
                  )}
                </div>
              )}
              {(c.status === 'aguardando' || c.status === 'liberando') && (
                <button type="button" onClick={() => acao(c.id, 'cancelar')} className="text-[11px] text-[#9B1C1C] underline min-h-[32px]">
                  Cancelar (fraude ou erro)
                </button>
              )}
              {c.status === 'cancelada' && c.motivoCancelamento && <p className="text-[11px] text-[#9B1C1C]">{c.motivoCancelamento}</p>}
              {c.status === 'pago' && (
                <p className="text-[11px] text-[#111]/60">
                  Pago por {c.pagoPor}
                  {c.comprovante ? ` · comprovante ${c.comprovante}` : ''}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
