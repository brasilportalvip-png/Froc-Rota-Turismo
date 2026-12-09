// Indique e Ganhe (anunciantes): quem traz um anunciante ganha 55% da 1ª mensalidade, uma única vez.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  aplicarPrimeiraCobranca,
  calcularComissaoCents,
  decidirLiberacao,
  gerarCodigo,
  interpretarConfigIndicacao,
  montarLink,
  normalizarCodigo,
  validarChavePix,
} from '../api/_lib/indicacao-regras.ts';
import {
  atualizarLiberacoes,
  cancelarComissao,
  garantirCodigo,
  gravarComissaoNaTransacao,
  lerComissaoNaTransacao,
  listarParaAdmin,
  marcarComissaoPaga,
  minhasIndicacoes,
  quemIndicou,
  salvarConfigIndicacao,
  salvarPix,
  vincularAnunciante,
  type Db,
} from '../api/_lib/indicacao.ts';

const ler = (p: string) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

/** Banco de memória com as regras do Firestore que importam: leituras antes das gravações e tudo-ou-nada. */
function bancoMemoria() {
  const dados = new Map<string, Record<string, unknown>>();
  const chave = (c: string, id: string) => `${c}/${id}`;
  const ref = (c: string, id: string) => ({
    _k: chave(c, id),
    async get() {
      const d = dados.get(chave(c, id));
      return { exists: Boolean(d), data: () => (d ? structuredClone(d) : undefined) };
    },
    async set(v: Record<string, unknown>, o?: { merge?: boolean }) {
      const k = chave(c, id);
      dados.set(k, o?.merge ? { ...(dados.get(k) ?? {}), ...v } : { ...v });
    },
  });
  const docsDe = (c: string) =>
    [...dados.entries()].filter(([k]) => k.startsWith(`${c}/`)).map(([, v]) => ({ data: () => structuredClone(v) }));
  const db = {
    collection: (c: string) => ({
      doc: (id: string) => ref(c, id),
      where: (f: string, _op: '==', v: unknown) => ({ get: async () => ({ docs: docsDe(c).filter((d) => d.data()[f] === v) }) }),
      get: async () => ({ docs: docsDe(c) }),
    }),
    async runTransaction<T>(fn: (tx: never) => Promise<T>): Promise<T> {
      const pend: Array<() => void> = [];
      let gravou = false;
      const tx = {
        async get(r: ReturnType<typeof ref>) {
          if (gravou) throw new Error('Firestore: leitura depois de gravação na transação');
          return r.get();
        },
        set(r: ReturnType<typeof ref>, v: Record<string, unknown>, o?: { merge?: boolean }) {
          gravou = true;
          pend.push(() => {
            dados.set(r._k, o?.merge ? { ...(dados.get(r._k) ?? {}), ...v } : { ...v });
          });
        },
      };
      const out = await fn(tx as never);
      pend.forEach((f) => f());
      return out;
    },
  };
  return { db: db as unknown as Db, dados };
}

const ANA = { uid: 'uid-ana', id: 1, name: 'Ana Lucia Laurindo' };
const DONO = { uid: 'uid-pousada', id: 2, name: 'Carlos Pousada' };
const semMp = async () => null;

/* ---------------- Regras ---------------- */

test('55% da primeira mensalidade: R$ 100 → R$ 55; R$ 149 → R$ 81,95; R$ 349 → R$ 191,95', () => {
  assert.equal(interpretarConfigIndicacao(null).percentual, 55);
  assert.equal(interpretarConfigIndicacao(null).ativo, true);
  assert.equal(calcularComissaoCents(10000, 55), 5500);
  assert.equal(calcularComissaoCents(14900, 55), 8195);
  assert.equal(calcularComissaoCents(34900, 55), 19195);
  assert.equal(calcularComissaoCents(0, 55), 0);
});

test('código de 6 caracteres fácil de digitar; aceita o link inteiro colado', () => {
  const c = gerarCodigo('uid-ana');
  assert.match(c, /^[A-HJ-KMNP-Z2-9]{6}$/);
  assert.equal(gerarCodigo('uid-ana'), c);
  assert.notEqual(gerarCodigo('uid-ana', 1), c);
  assert.equal(normalizarCodigo(` ${c.toLowerCase()} `), c);
  assert.equal(normalizarCodigo(montarLink('https://froc-rota-turismo.vercel.app/', c)), c);
  assert.equal(normalizarCodigo('<>'), null);
  assert.equal(normalizarCodigo('a b'), null);
  assert.equal(montarLink('https://x.app/', 'ABC234'), 'https://x.app/?indica=ABC234&painel=anunciante');
});

test('comissão só nasce na PRIMEIRA cobrança; as seguintes não pagam de novo', () => {
  const agoraIso = '2027-01-10T12:00:00.000Z';
  const p = aplicarPrimeiraCobranca({ status: 'aguardando', percentual: 55 }, { paidCents: 10000, mpPaymentId: '1', agoraIso });
  assert.equal(p?.status, 'liberando');
  assert.equal(p?.comissaoCents, 5500);
  assert.equal(p?.liberaEm, '2027-01-17T12:00:00.000Z');
  assert.equal(aplicarPrimeiraCobranca({ status: 'liberando', percentual: 55 }, { paidCents: 10000, mpPaymentId: '2', agoraIso }), null);
  assert.equal(aplicarPrimeiraCobranca({ status: 'pago', percentual: 55 }, { paidCents: 10000, mpPaymentId: '3', agoraIso }), null);
  assert.equal(aplicarPrimeiraCobranca(null, { paidCents: 10000, mpPaymentId: '4', agoraIso }), null);
});

test('7 dias de espera; cobrança devolvida ou contestada cancela a comissão', () => {
  const c = { status: 'liberando' as const, liberaEm: '2027-01-17T12:00:00.000Z' };
  assert.equal(decidirLiberacao(c, Date.parse('2027-01-16T12:00:00Z'), 'approved'), 'esperar');
  assert.equal(decidirLiberacao(c, Date.parse('2027-01-18T12:00:00Z'), 'approved'), 'a_pagar');
  assert.equal(decidirLiberacao(c, Date.parse('2027-01-18T12:00:00Z'), null), 'a_pagar');
  assert.equal(decidirLiberacao(c, Date.parse('2027-01-12T12:00:00Z'), 'refunded'), 'cancelada');
  assert.equal(decidirLiberacao(c, Date.parse('2027-01-18T12:00:00Z'), 'charged_back'), 'cancelada');
});

test('chave Pix conferida pelo tipo', () => {
  assert.deepEqual(validarChavePix('email', ' Ana@Exemplo.com '), { tipo: 'email', chave: 'ana@exemplo.com' });
  assert.deepEqual(validarChavePix('celular', '(21) 99876-5432'), { tipo: 'celular', chave: '+5521998765432' });
  assert.deepEqual(validarChavePix('celular', '+55 21 99876-5432'), { tipo: 'celular', chave: '+5521998765432' });
  assert.deepEqual(validarChavePix('cpf', '529.982.247-25'), { tipo: 'cpf', chave: '52998224725' });
  assert.equal(validarChavePix('cpf', '111.111.111-11'), null);
  assert.equal(validarChavePix('email', 'semarroba'), null);
  assert.equal(validarChavePix('outro', 'x'), null);
  assert.ok(validarChavePix('aleatoria', '123e4567-e89b-12d3-a456-426614174000'));
});

/* ---------------- Fluxo completo no banco ---------------- */

async function cenario() {
  const { db, dados } = bancoMemoria();
  const codigo = await garantirCodigo(db, ANA);
  return { db, dados, codigo };
}

test('cada pessoa tem um código só seu, que não muda', async () => {
  const { db, codigo } = await cenario();
  assert.equal(await garantirCodigo(db, ANA), codigo);
  const outro = await garantirCodigo(db, DONO);
  assert.notEqual(outro, codigo);
  assert.deepEqual(await quemIndicou(db, codigo.toLowerCase()), { codigo, nome: 'Ana' });
  assert.equal(await quemIndicou(db, 'ZZZZZZ'), null);
});

test('fluxo completo: link → cadastro → 1ª mensalidade → 7 dias → Pix pago (uma única vez)', async () => {
  const { db, dados, codigo } = await cenario();
  const v = await vincularAnunciante(db, { codigo, merchantId: 10, merchantNome: 'Pousada Sol', donoUid: DONO.uid });
  assert.deepEqual(v, { ok: true, afiliadoNome: 'Ana' });

  // 1ª cobrança do plano de R$ 100 (dentro da transação do pagamento)
  const cobrar = (mpId: string, agoraIso: string) =>
    db.runTransaction(async (tx) => {
      const lido = await lerComissaoNaTransacao(db, tx, 10);
      return gravarComissaoNaTransacao(tx, lido, { paidCents: 10000, mpPaymentId: mpId, agoraIso });
    });
  const p1 = await cobrar('9001', '2027-01-10T12:00:00.000Z');
  assert.equal(p1?.comissaoCents, 5500);
  // Mercado Pago avisa de novo / 2ª mensalidade: nada muda
  assert.equal(await cobrar('9001', '2027-01-10T12:01:00.000Z'), null);
  assert.equal(await cobrar('9002', '2027-02-10T12:00:00.000Z'), null);
  assert.equal(dados.get('affiliate_commissions/10')?.comissaoCents, 5500);
  assert.equal(dados.get('affiliate_commissions/10')?.pagamentoMpId, '9001');

  // Antes dos 7 dias: ainda liberando
  let lista = await atualizarLiberacoes(db, [dados.get('affiliate_commissions/10') as never], async () => 'approved', Date.parse('2027-01-15T00:00:00Z'));
  assert.equal(lista[0].status, 'liberando');
  lista = await atualizarLiberacoes(db, lista, async () => 'approved', Date.parse('2027-01-18T00:00:00Z'));
  assert.equal(lista[0].status, 'a_pagar');

  // Para pagar: identidade aprovada e chave Pix cadastrada
  let r = await marcarComissaoPaga(db, '10', 'dona@froc', 'E2E123');
  assert.equal(r.ok, false);
  await db.collection('identity_checks').doc(ANA.uid).set({ status: 'approved', cpfHash: 'h-ana' });
  r = await marcarComissaoPaga(db, '10', 'dona@froc', 'E2E123');
  assert.equal(r.ok, false);
  assert.equal(await salvarPix(db, ANA.uid, 'email', 'nao-e-email'), null);
  assert.deepEqual(await salvarPix(db, ANA.uid, 'email', 'ana@exemplo.com'), { tipo: 'email', chaveMascarada: 'an***@exemplo.com' });

  const admin = await listarParaAdmin(db, semMp);
  assert.equal(admin.indicacoes[0].pix?.chave, 'ana@exemplo.com');
  assert.equal(admin.indicacoes[0].identidadeOk, true);
  assert.equal(admin.resumo.aPagarCents, 5500);

  r = await marcarComissaoPaga(db, '10', 'dona@froc', 'E2E123');
  assert.equal(r.ok, true);
  assert.equal((await marcarComissaoPaga(db, '10', 'dona@froc', 'outra')).ok, false, 'não paga duas vezes');
  assert.equal((await cancelarComissao(db, '10', 'dona@froc', 'x')).ok, false, 'paga não cancela');

  const minha = await minhasIndicacoes(db, ANA, 'https://froc-rota-turismo.vercel.app', semMp);
  assert.equal(minha.codigo, codigo);
  assert.equal(minha.resumo.pagoCents, 5500);
  assert.equal(minha.indicacoes[0].status, 'pago');
  assert.equal(minha.pix?.chaveMascarada, 'an***@exemplo.com');
  assert.equal(JSON.stringify(minha).includes('ana@exemplo.com'), false, 'a chave completa não volta para a tela');
});

test('cobrança devolvida no prazo de 7 dias: a comissão é cancelada em vez de ir para pagamento', async () => {
  const { db, dados, codigo } = await cenario();
  await vincularAnunciante(db, { codigo, merchantId: 11, merchantNome: 'Barco Azul', donoUid: DONO.uid });
  await db.runTransaction(async (tx) => {
    const lido = await lerComissaoNaTransacao(db, tx, 11);
    return gravarComissaoNaTransacao(tx, lido, { paidCents: 14900, mpPaymentId: '777', agoraIso: '2027-01-10T12:00:00.000Z' });
  });
  const [c] = await atualizarLiberacoes(db, [dados.get('affiliate_commissions/11') as never], async () => 'refunded', Date.parse('2027-01-18T00:00:00Z'));
  assert.equal(c.status, 'cancelada');
});

test('anti-fraude: próprio código, mesma pessoa (CPF), anunciante já indicado e programa desligado', async () => {
  const { db, codigo } = await cenario();
  assert.deepEqual(await vincularAnunciante(db, { codigo, merchantId: 20, merchantNome: 'X', donoUid: ANA.uid }), { ok: false, motivo: 'proprio_codigo' });

  await db.collection('identity_checks').doc(ANA.uid).set({ status: 'approved', cpfHash: 'h-ana' });
  assert.deepEqual(
    await vincularAnunciante(db, { codigo, merchantId: 21, merchantNome: 'X', donoUid: DONO.uid, documentoAnuncianteHash: 'h-ana' }),
    { ok: false, motivo: 'mesma_pessoa' }
  );

  assert.equal((await vincularAnunciante(db, { codigo, merchantId: 22, merchantNome: 'X', donoUid: DONO.uid })).ok, true);
  const outro = await garantirCodigo(db, { uid: 'uid-bia', id: 3, name: 'Bia' });
  assert.deepEqual(await vincularAnunciante(db, { codigo: outro, merchantId: 22, merchantNome: 'X', donoUid: DONO.uid }), { ok: false, motivo: 'ja_indicado' });

  assert.deepEqual(await vincularAnunciante(db, { codigo: 'NAOEXISTE', merchantId: 23, merchantNome: 'X', donoUid: DONO.uid }), { ok: false, motivo: 'codigo_invalido' });

  await salvarConfigIndicacao(db, { ativo: false }, 'dona@froc');
  assert.deepEqual(await vincularAnunciante(db, { codigo, merchantId: 24, merchantNome: 'X', donoUid: DONO.uid }), { ok: false, motivo: 'programa_desligado' });
});

test('percentual da indicação fica travado no dia em que o anunciante entrou', async () => {
  const { db, dados, codigo } = await cenario();
  await vincularAnunciante(db, { codigo, merchantId: 30, merchantNome: 'Restaurante Mar', donoUid: DONO.uid });
  const cfg = await salvarConfigIndicacao(db, { percentual: 300 }, 'dona@froc');
  assert.equal(cfg.percentual, 80, 'limite de segurança');
  await db.runTransaction(async (tx) => {
    const lido = await lerComissaoNaTransacao(db, tx, 30);
    return gravarComissaoNaTransacao(tx, lido, { paidCents: 10000, mpPaymentId: '1', agoraIso: '2027-01-10T12:00:00.000Z' });
  });
  assert.equal(dados.get('affiliate_commissions/30')?.comissaoCents, 5500);
});

test('anunciante que apaga anúncio/empresa/conta e cadastra de novo NÃO gera outro prêmio', async () => {
  const { db, dados, codigo } = await cenario();
  const outro = await garantirCodigo(db, { uid: 'uid-bia', id: 3, name: 'Bia' });
  assert.equal((await vincularAnunciante(db, { codigo, merchantId: 40, merchantNome: 'Pousada', donoUid: DONO.uid, documentoEmpresaHash: 'cnpj-1' })).ok, true);
  // Apagou a empresa (comissão some do banco) e cadastrou de novo, com o mesmo dono, pelo link de outra pessoa
  dados.delete('affiliate_commissions/40');
  assert.deepEqual(
    await vincularAnunciante(db, { codigo: outro, merchantId: 41, merchantNome: 'Pousada Nova', donoUid: DONO.uid, documentoEmpresaHash: 'cnpj-1' }),
    { ok: false, motivo: 'ja_indicado_antes' }
  );
  // Conta nova (outro login), mas a mesma empresa (mesmo CNPJ)
  assert.deepEqual(
    await vincularAnunciante(db, { codigo: outro, merchantId: 42, merchantNome: 'Pousada', donoUid: 'uid-conta-nova', documentoEmpresaHash: 'cnpj-1' }),
    { ok: false, motivo: 'ja_indicado_antes' }
  );
  // A marca guarda só o código do documento, nunca o número
  assert.ok(dados.has('affiliate_registry/doc-cnpj-1'));
  assert.ok(dados.has(`affiliate_registry/dono-${DONO.uid}`));
});

/* ---------------- Ligações no servidor ---------------- */

test('servidor: comissão gravada na MESMA transação da mensalidade (lida antes das gravações)', () => {
  const s = ler('api/webhooks/mercadopago.ts');
  const ini = s.indexOf('export async function creditSubscriptionCharge');
  const corpo = s.slice(ini, s.indexOf('if (!result.ok)', ini));
  const leitura = corpo.indexOf('lerComissaoNaTransacao(');
  assert.ok(leitura > 0);
  assert.ok(leitura < corpo.indexOf('tx.set(\n      subRef'), 'leitura antes de gravar a assinatura');
  assert.ok(leitura < corpo.indexOf('tx.set(merchantRef'), 'leitura antes de gravar o anunciante');
  assert.ok(corpo.indexOf('gravarComissaoNaTransacao(') > leitura);
});

test('servidor: cadastro da empresa liga o link; rotas protegidas; rotina diária libera', () => {
  const m = ler('api/merchant.ts');
  assert.match(m, /indicacao\?: string;/);
  assert.match(m, /vincularAnunciante\(adminDb as unknown as Db, \{/);
  assert.match(m, /documentoEmpresaHash: cpfHash\(docDigits\)/);
  const a = ler('api/admin.ts');
  for (const rota of ["route === '/admin/indicacoes'", "route === '/admin/indicacoes/config'", '(pago|cancelar)']) {
    const i = a.indexOf(rota);
    assert.ok(i > 0, rota);
    assert.match(a.slice(i, i + 400), /requireAdminContext\(req, res, 'finance'\)/, rota);
  }
  const t = ler('api/tourist.ts');
  assert.match(t, /route === '\/tourist\/indicacao'/);
  assert.match(t, /route === '\/tourist\/indicacao\/pix'/);
  assert.match(ler('api/catalog.ts'), /route === '\/indicacao\/info'/);
  const v = JSON.parse(ler('vercel.json'));
  assert.ok(v.rewrites.some((r: { source: string; destination: string }) => r.source === '/api/indicacao/(.*)' && r.destination.includes('/api/catalog?route=/indicacao/$1')));
  assert.match(ler('api/cron.ts'), /listarParaAdmin\(/);
});

test('antifraude: alertas de Pix repetido, Pix/telefone/e-mail do anunciante e muitas indicações em 24 h', async () => {
  const { alertasFraude } = await import('../api/_lib/indicacao-regras.ts');
  assert.deepEqual(alertasFraude({ pixChave: 'ana@x.com', contasComMesmoPix: 1, indicacoesDoAfiliadoEm24h: 1 }), []);
  const a = alertasFraude({
    pixChave: '12345678000199',
    contasComMesmoPix: 3,
    documentoAnunciante: '12.345.678/0001-99',
    telefoneAfiliado: '(21) 99876-5432',
    telefoneAnunciante: '+55 21 99876-5432',
    emailAfiliado: 'joao@pousadasol.com.br',
    emailAnunciante: 'maria@pousadasol.com.br',
    indicacoesDoAfiliadoEm24h: 6,
  });
  assert.equal(a.length, 5, a.join(' | '));
  // e-mail de provedor comum não acusa
  assert.deepEqual(alertasFraude({ contasComMesmoPix: 0, emailAfiliado: 'a@gmail.com', emailAnunciante: 'b@gmail.com', indicacoesDoAfiliadoEm24h: 1 }), []);
});

test('antifraude: com alerta, a equipe só paga marcando "conferi os alertas"', async () => {
  const { db, dados, codigo } = await cenario();
  await db.collection('users').doc(ANA.uid).set({ phone: '21998765432', email: 'ana@exemplo.com' });
  await db.collection('merchants').doc('50').set({ id: 50, userUid: DONO.uid, phone: '(21) 99876-5432', documentNumber: '52998224725' });
  await vincularAnunciante(db, { codigo, merchantId: 50, merchantNome: 'Pousada', donoUid: DONO.uid });
  await db.runTransaction(async (tx) => {
    const lido = await lerComissaoNaTransacao(db, tx, 50);
    return gravarComissaoNaTransacao(tx, lido, { paidCents: 10000, mpPaymentId: '5', agoraIso: '2027-01-10T12:00:00.000Z' });
  });
  await atualizarLiberacoes(db, [dados.get('affiliate_commissions/50') as never], async () => 'approved', Date.parse('2027-01-20T00:00:00Z'));
  await db.collection('identity_checks').doc(ANA.uid).set({ status: 'approved', cpfHash: 'h-ana' });
  await salvarPix(db, ANA.uid, 'cpf', '529.982.247-25');
  const admin = await listarParaAdmin(db, semMp);
  const linha = admin.indicacoes.find((x) => x.id === '50')!;
  assert.ok(linha.alertas.some((t) => /mesmo telefone/.test(t)));
  assert.ok(linha.alertas.some((t) => /CPF\/CNPJ do próprio anunciante/.test(t)));
  const r1 = await marcarComissaoPaga(db, '50', 'dona@froc', 'x');
  assert.equal(r1.ok, false);
  const r2 = await marcarComissaoPaga(db, '50', 'dona@froc', 'x', true);
  assert.equal(r2.ok, true);
});

test('convite mostra o primeiro nome do DONO do link (João), o nome atual, e nunca e-mail', async () => {
  const { db } = bancoMemoria();
  const JOAO = { uid: 'uid-joao', id: 9, name: 'joão pedro silva' };
  await db.collection('users').doc(JOAO.uid).set({ name: JOAO.name });
  const cJoao = await garantirCodigo(db, JOAO);
  const cAna = await garantirCodigo(db, ANA);
  assert.equal((await quemIndicou(db, cJoao))?.nome, 'João');
  assert.equal((await quemIndicou(db, cAna))?.nome, 'Ana');
  // Trocou o nome no perfil: o convite acompanha
  await db.collection('users').doc(JOAO.uid).set({ name: 'Joaquim Pedro' }, { merge: true });
  assert.equal((await quemIndicou(db, cJoao))?.nome, 'Joaquim');
  // Conta só com e-mail: não expõe o e-mail
  const MAIL = { uid: 'uid-mail', id: 10, name: 'fulano@gmail.com' };
  await db.collection('users').doc(MAIL.uid).set({ name: MAIL.name });
  const cMail = await garantirCodigo(db, MAIL);
  assert.equal((await quemIndicou(db, cMail))?.nome, '');
  // A comissão fica com o dono do link usado
  const v = await vincularAnunciante(db, { codigo: cJoao, merchantId: 60, merchantNome: 'Pousada', donoUid: DONO.uid });
  assert.deepEqual(v, { ok: true, afiliadoNome: 'João' });
});
