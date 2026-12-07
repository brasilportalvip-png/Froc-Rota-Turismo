import React, { useEffect, useState } from 'react';
import { BedDouble, Bus, ExternalLink, Plane } from 'lucide-react';
import { AVISO_AFILIADO, linkAwin, linkSkyscanner, parceirosAwin, urlSkyscannerVoos } from '../lib/afiliados.ts';

interface LinksBooking {
  hospedagem?: string;
  atracoes?: string;
  carros?: string;
  voos?: string;
}

interface Props {
  slug: string;
  cidade: string;
  /** Usado nos testes para não depender da rede. */
  bookingInicial?: LinksBooking;
}

/**
 * "Onde ficar e como chegar": Booking.com (afiliado CJ) e empresas de ônibus (afiliados Awin).
 * Aparece DEPOIS das ofertas dos anunciantes do Froc Rota. Não indexável (data-nosnippet).
 */
export const ParceirosViagem: React.FC<Props> = ({ slug, cidade, bookingInicial }) => {
  const [booking, setBooking] = useState<LinksBooking>(bookingInicial || {});

  useEffect(() => {
    if (bookingInicial) return;
    let ativo = true;
    fetch(`/api/hospedagens?d=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : { links: {} }))
      .then((data: { links?: LinksBooking }) => {
        if (ativo) setBooking(data.links && typeof data.links === 'object' ? data.links : {});
      })
      .catch(() => {
        if (ativo) setBooking({});
      });
    return () => {
      ativo = false;
    };
  }, [slug, bookingInicial]);

  const onibus = parceirosAwin('onibus');
  const hoteis = parceirosAwin('hospedagem');
  const voosNacionais = parceirosAwin('aereo').filter((p) => p.nacional);
  const extrasBooking = [
    { url: booking.atracoes, texto: 'Atrações' },
    { url: booking.carros, texto: 'Aluguel de carro' },
    { url: booking.voos, texto: 'Voos' },
  ].filter((x) => x.url);

  return (
    <section className="pt-4 border-t border-[#111111]/15" data-nosnippet="" data-testid="parceiros-viagem">
      <h3 className="text-lg font-semibold text-[#111111] mb-1">Onde ficar e como chegar em {cidade}</h3>
      <p className="text-[11px] text-[#111111]/60 mb-3">{AVISO_AFILIADO}</p>

      {booking.hospedagem ? (
        <div className="mb-3" data-testid="booking-links">
          <a
            href={booking.hospedagem}
            target="_blank"
            rel="sponsored noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#003580] text-white text-xs font-bold hover:opacity-90"
          >
            <BedDouble className="w-4 h-4" /> Ver hospedagens em {cidade} no Booking.com <ExternalLink className="w-3.5 h-3.5" />
          </a>
          {extrasBooking.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {extrasBooking.map((x) => (
                <a
                  key={x.texto}
                  href={x.url}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="font-semibold text-[#111111] underline underline-offset-2 hover:text-[#FF1493]"
                >
                  {x.texto} no Booking.com
                </a>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {hoteis.length > 0 ? (
        <div className="mb-3 flex flex-wrap gap-2" data-testid="hoteis-links">
          {hoteis.map((p) => (
            <a
              key={p.id}
              href={linkAwin(p, `froc-${slug}`, p.buscaPorCidade?.(cidade))}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border-2 border-[#111111] text-[#111111] text-xs font-bold hover:bg-[#111111] hover:text-white transition-colors"
            >
              <BedDouble className="w-4 h-4" /> Ver hotéis em {cidade} na {p.nome} <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ))}
        </div>
      ) : null}

      {/* Voos: Skyscanner compara todas as companhias; as aéreas parceiras vêm em seguida. */}
        <div className="mb-3" data-testid="voos-links">
          <div className="text-xs font-bold text-[#111111] mb-1.5 inline-flex items-center gap-1.5">
            <Plane className="w-4 h-4" /> Voos para {cidade}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <a
              href={linkSkyscanner(urlSkyscannerVoos(), `froc-${slug}`)}
              target="_blank"
              rel="sponsored noopener noreferrer"
              data-testid="skyscanner-destino"
              className="p-3 rounded-xl border border-[#111111]/15 hover:border-[#111111] bg-white transition-colors"
            >
              <div className="text-sm font-bold text-[#111111] inline-flex items-center gap-1">
                Skyscanner <ExternalLink className="w-3 h-3" />
              </div>
              <div className="text-[11px] text-[#111111]/70 mt-0.5">Compare voos de todas as companhias para {cidade}.</div>
            </a>
            {voosNacionais.map((p) => (
              <a
                key={p.id}
                href={linkAwin(p, `froc-${slug}`)}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="p-3 rounded-xl border border-[#111111]/15 hover:border-[#111111] bg-white transition-colors"
              >
                <div className="text-sm font-bold text-[#111111] inline-flex items-center gap-1">
                  {p.nome} <ExternalLink className="w-3 h-3" />
                </div>
                <div className="text-[11px] text-[#111111]/70 mt-0.5">{p.descricao}</div>
              </a>
            ))}
          </div>
        </div>

      {onibus.length > 0 ? (
        <div data-testid="onibus-links">
          <div className="text-xs font-bold text-[#111111] mb-1.5 inline-flex items-center gap-1.5">
            <Bus className="w-4 h-4" /> Passagem de ônibus para {cidade}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {onibus.map((p) => (
              <a
                key={p.id}
                href={linkAwin(p, `froc-${slug}`)}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="p-3 rounded-xl border border-[#111111]/15 hover:border-[#111111] bg-white transition-colors"
              >
                <div className="text-sm font-bold text-[#111111] inline-flex items-center gap-1">
                  {p.nome} <ExternalLink className="w-3 h-3" />
                </div>
                <div className="text-[11px] text-[#111111]/70 mt-0.5">{p.descricao}</div>
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
};
