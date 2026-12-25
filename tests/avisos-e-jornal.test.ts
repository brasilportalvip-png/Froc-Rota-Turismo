// Avisos no celular (Web Push), jornal que tenta de novo e nome Froc X sem marca de terceiros.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { autorizacaoVapid, cifrar, enderecoDeAvisoValido, gerarChavesVapid, lerInscricao, mandar } from '../api/_lib/webpush.ts';
import { ehRascunhoAutomatico, motivoDaFalha, vagasDoDia, type EditorialPostDoc } from '../api/_lib/editorial.ts';
import { jornalEmDia } from '../api/_lib/jornal-em-dia.ts';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const b = (s: string) => Buffer.from(s, 'base64url');

test('cifra igual ao exemplo oficial da RFC 8291', () => {
  const saida = cifrar(
    'When I grow up, I want to be a watermelon',
    {
      endpoint: 'https://fcm.googleapis.com/x',
      p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
      auth: 'BTBZMqHH6r4Tts7J_aSIgg',
    },
    { salt: b('DGv6ra1nlYgDCS1FRnbzlw'), privateKey: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw') }
  );
  assert.equal(
    saida.toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
  );
});

test('assinatura do envio confere com a chave pública', () => {
  const k = gerarChavesVapid();
  const [, jwt, chave] = autorizacaoVapid('https://fcm.googleapis.com/fcm/send/abc', k, 'https://froc.exemplo').match(/^vapid t=(.+), k=(.+)$/)!;
  assert.equal(chave, k.publicKey);
  const [h, p, s] = jwt.split('.');
  const pub = b(k.publicKey);
  const key = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, b(s)));
  assert.equal(JSON.parse(b(p).toString()).aud, 'https://fcm.googleapis.com');
});

test('só aceita serviço de aviso de navegador e aparelho bem formado', async () => {
  for (const ruim of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/', 'https://fcm.googleapis.com.evil.com/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com:444/x', 'lixo'])
    assert.equal(enderecoDeAvisoValido(ruim), false, ruim);
  assert.ok(enderecoDeAvisoValido('https://web.push.apple.com/abc'));
  const k = gerarChavesVapid();
  const keys = { p256dh: k.publicKey, auth: crypto.randomBytes(16).toString('base64url') };
  const ins = lerInscricao({ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys })!;
  assert.ok(ins);
  assert.equal(lerInscricao({ endpoint: 'https://evil.com/a', keys }), null);
  assert.equal(lerInscricao({ endpoint: 'https://fcm.googleapis.com/a', keys: { ...keys, auth: 'x' } }), null);
  assert.equal(lerInscricao(null), null);
  const resp = (status: number) => (async () => new Response(null, { status })) as unknown as typeof fetch;
  assert.equal(await mandar(ins, '{}', k, 'https://x', resp(201)), 'ok');
  assert.equal(await mandar(ins, '{}', k, 'https://x', resp(410)), 'sumiu');
  assert.equal(await mandar(ins, '{}', k, 'https://x', resp(500)), 'falhou');
});

test('todo aviso da conta também vai para o celular, e excluir a conta apaga os aparelhos', () => {
  for (const f of ['api/admin.ts', 'api/bookings.ts', 'api/webhooks/mercadopago.ts', 'api/_lib/radar.ts', 'api/_lib/agent-jobs.ts']) {
    const s = ler(f);
    assert.match(s, /criarAviso\(\{/, f);
    assert.doesNotMatch(s, /collection\('notifications'\)\.doc\(String\(\w+\)\)\.set/, f);
  }
  const t = ler('api/tourist.ts');
  assert.match(t, /isStaff && cleanText && conv\.ownerUid !== user\.uid/);
  assert.match(t, /apagarOnde\('push_subscriptions', 'uid', user\.uid\)/);
  assert.match(ler('vite.config.ts'), /importScripts: \['\/push-sw\.js'\]/);
});

const post = (o: Partial<EditorialPostDoc>) => ({ authorAgentCode: 'AGT-026', status: 'published', destinationSlug: 'a', ...o }) as EditorialPostDoc;
const cinco = ['a', 'b', 'c', 'd', 'e'];

test('jornal: rascunho sem IA não ocupa a vaga do dia; matéria no ar ocupa', () => {
  assert.deepEqual(vagasDoDia([], cinco), [0, 1, 2, 3, 4]);
  assert.deepEqual(vagasDoDia(cinco.map((d) => post({ destinationSlug: d, status: 'pending_review', rascunhoAutomatico: true })), cinco), [0, 1, 2, 3, 4]);
  assert.deepEqual(vagasDoDia([post({ destinationSlug: 'b' }), post({ destinationSlug: 'a', status: 'pending_review', rascunhoAutomatico: true })], cinco), [0, 2, 3, 4]);
  assert.deepEqual(vagasDoDia(cinco.map((d) => post({ destinationSlug: d })), cinco), []);
  // texto da equipe esperando revisão nunca é tratado como rascunho da rotina (não pode ser apagado)
  assert.equal(ehRascunhoAutomatico(post({ status: 'pending_review', title: 'Paraty: guia de praias', body: 'texto meu' })), false);
  assert.equal(
    ehRascunhoAutomatico(post({ status: 'pending_review', title: 'Paraty: guia de praias para a sua viagem', body: 'Paraty é um destino.\n## O que ver\nTrindade.\n## Como chegar\nO aeroporto mais usado é GIG.' })),
    true
  );
  // matéria escrita à mão continua contando no limite de 5
  assert.equal(vagasDoDia([post({ destinationSlug: null, authorAgentCode: 'HUMANO' })], cinco).length, 4);
});

test('jornal: motivo em português e tentativas extras nas outras rotinas', () => {
  assert.match(motivoDaFalha({ code: 'quota_exhausted' }), /limite de uso/);
  assert.match(motivoDaFalha({ code: 'invalid_key' }), /recusada/);
  assert.match(motivoDaFalha(new Error('x')), /fora do ar/);
  assert.equal(ler('api/cron.ts').match(/completarJornal\(\)/g)?.length, 3);
});

test('"todos os dias" só aparece com matéria recente', () => {
  const agora = Date.parse('2026-12-25T18:00:00Z');
  assert.equal(jornalEmDia(['2026-12-14', '2026-12-13'], agora), false);
  assert.equal(jornalEmDia(['2026-12-24'], agora), true);
  assert.equal(jornalEmDia([], agora), false);
});

test('Froc X sem marca de outra empresa nos textos', () => {
  for (const f of ['src/components/FrocXPromo.tsx', 'src/components/BotaoFrocX.tsx', 'src/App.tsx', 'src/lib/frocX.ts'])
    assert.doesNotMatch(ler(f).replace(/froc-x-uber\.vercel\.app/g, ''), /uber/i, f);
});
