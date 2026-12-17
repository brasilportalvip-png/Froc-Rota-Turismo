import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aberturaValida,
  assuntoConvite,
  fallbackInvite,
  linkProposta,
  montarConvite,
} from '../api/_lib/prospects.ts';
import { celularBR, textoParaEmail, whatsappLink } from '../src/lib/radar.ts';

const PROIBIDO = /(últimas vagas|só restam|cupom|desconto|grátis|gratuito|garantimos|milhares de clientes)/i;

test('Convite do Radar: completo, persuasivo e verdadeiro (link, logo na prévia, vantagens, pergunta e SAIR)', () => {
  const t = montarConvite({
    businessName: 'Escuna Sol',
    destino: 'Paraty',
    destinoSlug: 'paraty',
    categoria: 'barco',
    rating: 4.8,
    ratings: 312,
    planoMinimoCents: 10000,
  });
  assert.match(t, /^Olá, \*Escuna Sol\*!/);
  assert.match(t, /nota 4,8 com 312 avaliações/);
  assert.match(t, /https:\/\/froc-rota-turismo\.vercel\.app\/anuncie\?d=paraty&c=barco&ref=radar/);
  assert.match(t, /WhatsApp, telefone e link do seu site/);
  assert.match(t, /até 10 fotos e 3 vídeos/);
  assert.match(t, /direto na sua conta Mercado Pago/);
  assert.match(t, /\*Sem comissão\*: você paga só o plano/);
  assert.doesNotMatch(t, /14% a 25%|leilão/i);
  assert.match(t, /R\$ 100 por mês/);
  assert.match(t, /sem fidelidade/);
  assert.match(t, /\?\n\nSe preferir não receber mensagens, é só responder SAIR\.$/);
  assert.equal((t.match(/✅/g) || []).length, 8);
  assert.doesNotMatch(t, PROIBIDO);
});

test('Convite nunca fala em ser o primeiro a anunciar nem conta concorrentes; nota baixa não aparece', () => {
  const t = montarConvite({ businessName: 'X', destino: 'Bonito', destinoSlug: 'bonito', categoria: 'pousada', rating: 3.2, ratings: 40 });
  assert.doesNotMatch(t, /seja o primeiro|primeir[oa] a anunciar|entra primeiro|não há nenhum|nenhum anúncio|📍|Já há \d/i);
  assert.doesNotMatch(t, /nota 3,2/);
  const semDado = montarConvite({ businessName: 'X', destino: 'Bonito', categoria: 'pousada', rating: 5, ratings: 2 });
  assert.doesNotMatch(semDado, /nota 5/);
});

test('Convite padrão (compatibilidade) e plano mínimo vindo do banco', () => {
  const inv = fallbackInvite('Escuna Sol', 'Paraty', 'barco');
  assert.match(inv, /SAIR/);
  assert.match(inv, /R\$ 100/);
  assert.match(montarConvite({ businessName: '', destino: 'Paraty', categoria: 'guia', planoMinimoCents: 14900 }), /R\$ 149 por mês/);
  assert.match(montarConvite({ businessName: '', destino: 'Paraty', categoria: 'guia', planoMinimoCents: 12990 }), /R\$ 129,90 por mês/);
});

test('Abertura da IA: só entra se respeitar as regras', () => {
  assert.equal(aberturaValida('curta'), '');
  assert.equal(aberturaValida('Olá! Temos desconto especial para a Escuna Sol neste verão em Paraty, aproveite agora mesmo esta chance.'), '');
  assert.equal(aberturaValida('A Escuna Sol tem nota alta e Paraty recebe turistas o ano todo: veja em https://x.com o que preparamos.'), '');
  const ok = 'A Escuna Sol leva turistas às ilhas de Paraty, um dos passeios mais procurados da Costa Verde. Quem planeja essa viagem precisa encontrar vocês.';
  assert.equal(aberturaValida(ok), ok);
  const t = montarConvite({ businessName: 'Escuna Sol', destino: 'Paraty', categoria: 'barco', abertura: ok });
  assert.ok(t.includes(ok));
});

test('Link da proposta e assunto do e-mail', () => {
  assert.equal(linkProposta('paraty', 'barco'), 'https://froc-rota-turismo.vercel.app/anuncie?d=paraty&c=barco&ref=radar');
  assert.equal(linkProposta('../x', 'hack'), 'https://froc-rota-turismo.vercel.app/anuncie?ref=radar');
  assert.equal(assuntoConvite('Escuna Sol', 'Paraty'), 'Escuna Sol: convite para a vitrine de Paraty na Froc Rota Turismo');
});

test('WhatsApp só para celular brasileiro; fixo e número estranho ficam de fora', () => {
  assert.equal(celularBR('(24) 99812-3456'), '5524998123456');
  assert.equal(celularBR('+55 24 99812-3456'), '5524998123456');
  assert.equal(celularBR('024 99812-3456'), '5524998123456');
  assert.equal(celularBR('(24) 3371-1234'), null);
  assert.equal(celularBR(''), null);
  assert.equal(whatsappLink('(24) 3371-1234', 'oi'), null);
  assert.equal(whatsappLink('(24) 99812-3456', 'Olá *A*'), 'https://wa.me/5524998123456?text=Ol%C3%A1%20*A*');
  assert.equal(textoParaEmail('Olá, *Escuna Sol*! Veja *agora*.'), 'Olá, Escuna Sol! Veja agora.');
});
