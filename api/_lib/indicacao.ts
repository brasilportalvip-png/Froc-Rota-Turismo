/**
 * Indique e Ganhe (anunciantes) — gravação no banco.
 * Não importa o firebase-admin: quem chama passa o banco (adminDb). Assim os testes usam um banco de memória.
 *
 * Coleções (só o servidor lê e grava; o firestore.rules nega tudo ao navegador):
 *  - affiliate_codes/{CODIGO}        → { uid, userId, nome }
 *  - affiliate_profiles/{uid}        → { codigo, pixTipo, pixChave, ... }
 *  - affiliate_commissions/{merchantId} → ComissaoDoc (uma por anunciante, para sempre)
 *  - site_settings/indicacao         → { ativo, percentual }
 *  - affiliate_registry/{doc-HASH | dono-UID} → marca permanente "já foi indicado uma vez".
 *    Anunciante que apaga anúncio, empresa ou conta e cadastra de novo NÃO gera outro prêmio.
 *    Guarda só o código (hash) do CPF/CNPJ, nunca o número.
 */
import {
  alertasFraude,
  aplicarPrimeiraCobranca,
  ComissaoDoc,
  ConfigIndicacao,
  decidirLiberacao,
  gerarCodigo,
  interpretarConfigIndicacao,
  limitarPercentual,
  mascararPix,
  montarLink,
  motivoParaRecusarVinculo,
  normalizarCodigo,
  primeiroNome,
  resumoComissoes,
  validarChavePix,
} from './indicacao-regras.js';

/* Tipos mínimos do Firestore que usamos (o adminDb cumpre). */
export interface Snap {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
export interface DocRef {
  get(): Promise<Snap>;
  set(d: Record<string, unknown>, o?: { merge?: boolean }): Promise<unknown>;
}
export interface Tx {
  get(ref: DocRef): Promise<Snap>;
  set(ref: DocRef, d: Record<string, unknown>, o?: { merge?: boolean }): unknown;
}
export interface Db {
  collection(n: string): {
    doc(id: string): DocRef;
    where(f: string, op: '==', v: unknown): { get(): Promise<{ docs: Array<{ data(): Record<string, unknown> }> }> };
    get(): Promise<{ docs: Array<{ data(): Record<string, unknown> }> }>;
  };
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

const cfgRef = (db: Db) => db.collection('site_settings').doc('indicacao');
const codRef = (db: Db, c: string) => db.collection('affiliate_codes').doc(c);
const perfilRef = (db: Db, uid: string) => db.collection('affiliate_profiles').doc(uid);
export const comissaoRef = (db: Db, merchantId: number | string) =>
  db.collection('affiliate_commissions').doc(String(merchantId));

export async function lerConfigIndicacao(db: Db): Promise<ConfigIndicacao> {
  const s = await cfgRef(db).get();
  return interpretarConfigIndicacao(s.exists ? s.data() : null);
}

export async function salvarConfigIndicacao(
  db: Db,
  mudanca: { ativo?: unknown; percentual?: unknown },
  email: string
): Promise<ConfigIndicacao> {
  const atual = await lerConfigIndicacao(db);
  const novo = {
    ativo: typeof mudanca.ativo === 'boolean' ? mudanca.ativo : atual.ativo,
    percentual:
      mudanca.percentual !== undefined && Number.isFinite(Number(mudanca.percentual))
        ? limitarPercentual(Number(mudanca.percentual))
        : atual.percentual,
    atualizadoEm: new Date().toISOString(),
    atualizadoPor: email,
  };
  await cfgRef(db).set(novo, { merge: true });
  return novo;
}

/** Devolve o código da pessoa, criando na primeira vez (sem repetir o de ninguém). */
export async function garantirCodigo(db: Db, u: { uid: string; id: number | string; name?: string }): Promise<string> {
  return db.runTransaction(async (tx) => {
    const perfil = await tx.get(perfilRef(db, u.uid));
    const existente = perfil.exists ? String(perfil.data()?.codigo || '') : '';
    if (existente) return existente;
    for (let semente = 0; semente < 12; semente++) {
      const c = gerarCodigo(u.uid, semente);
      const snap = await tx.get(codRef(db, c));
      if (snap.exists && snap.data()?.uid !== u.uid) continue;
      const agora = new Date().toISOString();
      tx.set(codRef(db, c), { codigo: c, uid: u.uid, userId: u.id, nome: primeiroNome(u.name), criadoEm: agora });
      tx.set(perfilRef(db, u.uid), { uid: u.uid, userId: u.id, codigo: c, criadoEm: agora }, { merge: true });
      return c;
    }
    throw new Error('Não foi possível gerar o código de indicação.');
  });
}

/** Para o convidado ver "Indicado por Ana" (só o primeiro nome). */
export async function quemIndicou(db: Db, codigo: unknown): Promise<{ codigo: string; nome: string } | null> {
  const c = normalizarCodigo(codigo);
  if (!c) return null;
  const s = await codRef(db, c).get();
  if (!s.exists) return null;
  // Nome de agora do DONO do link (se ele trocou o nome no perfil, já aparece o novo).
  const uid = String(s.data()?.uid || '');
  const u = uid ? await db.collection('users').doc(uid).get() : null;
  const atual = u?.exists ? primeiroNome(u.data()?.name || u.data()?.displayName) : '';
  return { codigo: c, nome: atual || primeiroNome(s.data()?.nome) };
}

/**
 * Liga um anunciante recém-cadastrado a quem indicou. Chamado no cadastro da empresa.
 * Nunca derruba o cadastro: devolve o motivo quando não liga.
 */
export async function vincularAnunciante(
  db: Db,
  p: {
    codigo: unknown;
    merchantId: number;
    merchantNome: string;
    donoUid: string;
    documentoAnuncianteHash?: string | null;
    /** Hash do CPF ou CNPJ da empresa (qualquer um dos dois). */
    documentoEmpresaHash?: string | null;
  }
): Promise<{ ok: true; afiliadoNome: string } | { ok: false; motivo: string }> {
  const codigo = normalizarCodigo(p.codigo);
  if (!codigo) return { ok: false, motivo: 'sem_codigo' };
  return db.runTransaction(async (tx) => {
    const regDono = db.collection('affiliate_registry').doc(`dono-${p.donoUid}`);
    const regDoc = p.documentoEmpresaHash ? db.collection('affiliate_registry').doc(`doc-${p.documentoEmpresaHash}`) : null;
    const [cfgSnap, codSnap, comSnap, donoId, regDonoSnap, regDocSnap] = await Promise.all([
      tx.get(cfgRef(db)),
      tx.get(codRef(db, codigo)),
      tx.get(comissaoRef(db, p.merchantId)),
      tx.get(db.collection('identity_checks').doc(p.donoUid)),
      tx.get(regDono),
      regDoc ? tx.get(regDoc) : Promise.resolve({ exists: false, data: () => undefined } as Snap),
    ]);
    const cfg = interpretarConfigIndicacao(cfgSnap.exists ? cfgSnap.data() : null);
    const cod = codSnap.exists ? codSnap.data() ?? {} : null;
    const afiliadoUid = cod ? String(cod.uid || '') || null : null;
    const afiliadoId = afiliadoUid ? await tx.get(db.collection('identity_checks').doc(afiliadoUid)) : null;
    const motivo = motivoParaRecusarVinculo({
      programaAtivo: cfg.ativo,
      afiliadoUid,
      donoUid: p.donoUid,
      afiliadoCpfHash: afiliadoId?.exists ? String(afiliadoId.data()?.cpfHash || '') || null : null,
      donoCpfHash: donoId.exists ? String(donoId.data()?.cpfHash || '') || null : null,
      documentoAnuncianteHash: p.documentoAnuncianteHash ?? null,
      jaTemComissao: comSnap.exists,
      jaFoiIndicadoAntes: regDonoSnap.exists || regDocSnap.exists,
    });
    if (motivo) return { ok: false as const, motivo };
    const doc: ComissaoDoc = {
      id: String(p.merchantId),
      merchantId: p.merchantId,
      merchantNome: String(p.merchantNome || '').slice(0, 120),
      afiliadoUid: afiliadoUid!,
      afiliadoUserId: (cod!.userId as number | string) ?? '',
      afiliadoNome: String(cod!.nome || ''),
      codigo,
      percentual: cfg.percentual, // vale o percentual do dia da indicação
      status: 'aguardando',
      criadoEm: new Date().toISOString(),
    };
    tx.set(comissaoRef(db, p.merchantId), doc as unknown as Record<string, unknown>);
    const marca = { merchantId: p.merchantId, codigo, em: doc.criadoEm };
    tx.set(regDono, marca);
    if (regDoc) tx.set(regDoc, marca);
    return { ok: true as const, afiliadoNome: doc.afiliadoNome };
  });
}

/**
 * Parte da transação da cobrança do plano: lê a comissão ANTES das gravações e devolve a gravação a fazer.
 * Fica na mesma transação do pagamento: se o Mercado Pago avisar duas vezes, só a primeira conta.
 */
export async function lerComissaoNaTransacao(db: Db, tx: Tx, merchantId: number) {
  const ref = comissaoRef(db, merchantId);
  const snap = await tx.get(ref);
  return { ref, atual: snap.exists ? (snap.data() as unknown as ComissaoDoc) : null };
}
export function gravarComissaoNaTransacao(
  tx: Tx,
  lido: { ref: DocRef; atual: ComissaoDoc | null },
  p: { paidCents: number; mpPaymentId: string; agoraIso: string }
): Partial<ComissaoDoc> | null {
  const patch = aplicarPrimeiraCobranca(lido.atual, p);
  if (patch) tx.set(lido.ref, patch as Record<string, unknown>, { merge: true });
  return patch;
}

/** Comissões com os 7 dias vencidos viram "a pagar" (ou "cancelada" se a cobrança foi devolvida). */
export async function atualizarLiberacoes(
  db: Db,
  lista: ComissaoDoc[],
  statusDoPagamento: (mpId: string) => Promise<string | null>,
  agoraMs = Date.now()
): Promise<ComissaoDoc[]> {
  const out: ComissaoDoc[] = [];
  for (const c of lista) {
    if (c.status !== 'liberando' || decidirLiberacao(c, agoraMs, null) === 'esperar') {
      out.push(c);
      continue;
    }
    const st = c.pagamentoMpId ? await statusDoPagamento(c.pagamentoMpId).catch(() => null) : null;
    const decisao = decidirLiberacao(c, agoraMs, st);
    if (decisao === 'esperar') {
      out.push(c);
      continue;
    }
    const novo = await db.runTransaction(async (tx) => {
      const ref = comissaoRef(db, c.merchantId);
      const s = await tx.get(ref);
      const atual = s.data() as unknown as ComissaoDoc | undefined;
      if (!atual || atual.status !== 'liberando') return atual ?? c;
      const patch: Partial<ComissaoDoc> =
        decisao === 'cancelada'
          ? { status: 'cancelada', canceladaEm: new Date(agoraMs).toISOString(), motivoCancelamento: 'A cobrança do anunciante foi devolvida.' }
          : { status: 'a_pagar' };
      tx.set(ref, patch as Record<string, unknown>, { merge: true });
      return { ...atual, ...patch } as ComissaoDoc;
    });
    out.push(novo);
  }
  return out;
}

async function comissoesDoAfiliado(db: Db, uid: string): Promise<ComissaoDoc[]> {
  const s = await db.collection('affiliate_commissions').where('afiliadoUid', '==', uid).get();
  return s.docs.map((d) => d.data() as unknown as ComissaoDoc).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

export async function minhasIndicacoes(
  db: Db,
  u: { uid: string; id: number | string; name?: string },
  baseUrl: string,
  statusDoPagamento: (mpId: string) => Promise<string | null>
) {
  const [cfg, codigo] = await Promise.all([lerConfigIndicacao(db), garantirCodigo(db, u)]);
  const [perfil, lista0] = await Promise.all([perfilRef(db, u.uid).get(), comissoesDoAfiliado(db, u.uid)]);
  const lista = await atualizarLiberacoes(db, lista0, statusDoPagamento);
  const pf = perfil.data() ?? {};
  const ident = await db.collection('identity_checks').doc(u.uid).get();
  return {
    identidadeOk: ident.exists && ident.data()?.status === 'approved',
    ativo: cfg.ativo,
    percentual: cfg.percentual,
    codigo,
    link: montarLink(baseUrl, codigo),
    pix: pf.pixChave ? { tipo: String(pf.pixTipo), chaveMascarada: mascararPix(String(pf.pixChave)) } : null,
    resumo: resumoComissoes(lista),
    indicacoes: lista.map((c) => ({
      anunciante: c.merchantNome,
      status: c.status,
      percentual: c.percentual,
      comissaoCents: c.comissaoCents ?? null,
      baseCents: c.baseCents ?? null,
      criadoEm: c.criadoEm,
      liberaEm: c.liberaEm ?? null,
      pagoEm: c.pagoEm ?? null,
    })),
  };
}

export async function salvarPix(db: Db, uid: string, tipo: unknown, chave: unknown) {
  const v = validarChavePix(tipo, chave);
  if (!v) return null;
  await perfilRef(db, uid).set(
    { pixTipo: v.tipo, pixChave: v.chave, pixAtualizadoEm: new Date().toISOString() },
    { merge: true }
  );
  return { tipo: v.tipo, chaveMascarada: mascararPix(v.chave) };
}

/** Painel do Admin: todas as indicações, com a chave Pix completa só quando há valor a pagar. */
export async function listarParaAdmin(db: Db, statusDoPagamento: (mpId: string) => Promise<string | null>) {
  const s = await db.collection('affiliate_commissions').get();
  const lista = await atualizarLiberacoes(
    db,
    s.docs.map((d) => d.data() as unknown as ComissaoDoc).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)),
    statusDoPagamento
  );
  const abertas = lista.filter((c) => c.status === 'aguardando' || c.status === 'liberando' || c.status === 'a_pagar');
  const uids = [...new Set(abertas.map((c) => c.afiliadoUid))];
  const perfis = new Map<string, Record<string, unknown>>();
  const usuarios = new Map<string, Record<string, unknown>>();
  const anunciantes = new Map<string, Record<string, unknown>>();
  const identidadeOk = new Set<string>();
  // Quantas contas usam cada chave Pix (contas falsas costumam receber na mesma chave).
  const todosPerfis = await db.collection('affiliate_profiles').get();
  const usoPix = new Map<string, number>();
  for (const d of todosPerfis.docs) {
    const k = String(d.data().pixChave || '');
    if (k) usoPix.set(k, (usoPix.get(k) || 0) + 1);
  }
  await Promise.all([
    ...uids.map(async (uid) => {
      const [p, i, u] = await Promise.all([
        perfilRef(db, uid).get(),
        db.collection('identity_checks').doc(uid).get(),
        db.collection('users').doc(uid).get(),
      ]);
      if (p.exists) perfis.set(uid, p.data() ?? {});
      if (u.exists) usuarios.set(uid, u.data() ?? {});
      if (i.exists && i.data()?.status === 'approved') identidadeOk.add(uid);
    }),
    ...abertas.map(async (c) => {
      const m = await db.collection('merchants').doc(String(c.merchantId)).get();
      if (!m.exists) return;
      const md = m.data() ?? {};
      const dono = md.userUid ? await db.collection('users').doc(String(md.userUid)).get() : null;
      anunciantes.set(String(c.merchantId), { ...md, donoEmail: dono?.exists ? dono.data()?.email : null, donoTelefone: dono?.exists ? dono.data()?.phone : null });
    }),
  ]);
  const em24h = (c: ComissaoDoc) => {
    const t = Date.parse(c.criadoEm);
    return lista.filter((x) => x.afiliadoUid === c.afiliadoUid && Math.abs(Date.parse(x.criadoEm) - t) <= 86400000).length;
  };
  return {
    config: await lerConfigIndicacao(db),
    resumo: resumoComissoes(lista),
    indicacoes: lista.map((c) => ({
      ...c,
      identidadeOk: c.status === 'a_pagar' ? identidadeOk.has(c.afiliadoUid) : null,
      alertas: ['aguardando', 'liberando', 'a_pagar'].includes(c.status)
        ? alertasFraude({
            pixChave: perfis.get(c.afiliadoUid)?.pixChave as string | undefined,
            contasComMesmoPix: usoPix.get(String(perfis.get(c.afiliadoUid)?.pixChave || '')) || 0,
            documentoAnunciante: anunciantes.get(String(c.merchantId))?.documentNumber as string | undefined,
            telefoneAfiliado: usuarios.get(c.afiliadoUid)?.phone as string | undefined,
            telefoneAnunciante: (anunciantes.get(String(c.merchantId))?.phone ?? anunciantes.get(String(c.merchantId))?.donoTelefone) as string | undefined,
            emailAfiliado: usuarios.get(c.afiliadoUid)?.email as string | undefined,
            emailAnunciante: anunciantes.get(String(c.merchantId))?.donoEmail as string | undefined,
            indicacoesDoAfiliadoEm24h: em24h(c),
          })
        : [],
      pix:
        c.status === 'a_pagar' && perfis.get(c.afiliadoUid)?.pixChave
          ? { tipo: String(perfis.get(c.afiliadoUid)!.pixTipo), chave: String(perfis.get(c.afiliadoUid)!.pixChave) }
          : null,
    })),
  };
}

/** Alertas de uma comissão só (usado na hora de pagar, fora da transação). */
export async function alertasDaComissao(db: Db, merchantId: string): Promise<string[]> {
  const cs = await comissaoRef(db, merchantId).get();
  const c = cs.data() as unknown as ComissaoDoc | undefined;
  if (!c) return [];
  const [perfil, afiliado, merchant, todos, doAfiliado] = await Promise.all([
    perfilRef(db, c.afiliadoUid).get(),
    db.collection('users').doc(c.afiliadoUid).get(),
    db.collection('merchants').doc(String(c.merchantId)).get(),
    db.collection('affiliate_profiles').get(),
    db.collection('affiliate_commissions').where('afiliadoUid', '==', c.afiliadoUid).get(),
  ]);
  const pix = String(perfil.data()?.pixChave || '');
  const md = merchant.data() ?? {};
  const dono = md.userUid ? await db.collection('users').doc(String(md.userUid)).get() : null;
  const t = Date.parse(c.criadoEm);
  return alertasFraude({
    pixChave: pix,
    contasComMesmoPix: pix ? todos.docs.filter((d) => d.data().pixChave === pix).length : 0,
    documentoAnunciante: md.documentNumber as string | undefined,
    telefoneAfiliado: afiliado.data()?.phone as string | undefined,
    telefoneAnunciante: (md.phone ?? dono?.data()?.phone) as string | undefined,
    emailAfiliado: afiliado.data()?.email as string | undefined,
    emailAnunciante: dono?.data()?.email as string | undefined,
    indicacoesDoAfiliadoEm24h: doAfiliado.docs.filter((d) => Math.abs(Date.parse(String(d.data().criadoEm)) - t) <= 86400000).length,
  });
}

export async function marcarComissaoPaga(db: Db, merchantId: string, email: string, comprovante: unknown, alertasConferidos = false) {
  if (!alertasConferidos) {
    const alertas = await alertasDaComissao(db, merchantId);
    if (alertas.length) {
      return { ok: false as const, erro: `Confira os alertas de fraude antes de pagar: ${alertas.join(' ')}`, alertas };
    }
  }
  return db.runTransaction(async (tx) => {
    const ref = comissaoRef(db, merchantId);
    const s = await tx.get(ref);
    const c = s.data() as unknown as ComissaoDoc | undefined;
    if (!c) return { ok: false as const, erro: 'Indicação não encontrada.' };
    if (c.status !== 'a_pagar') return { ok: false as const, erro: 'Só dá para marcar como paga uma comissão com status "a pagar".' };
    const [ident, perfil] = await Promise.all([
      tx.get(db.collection('identity_checks').doc(c.afiliadoUid)),
      tx.get(perfilRef(db, c.afiliadoUid)),
    ]);
    if (!(ident.exists && ident.data()?.status === 'approved')) {
      return { ok: false as const, erro: 'Quem indicou ainda não concluiu a verificação de identidade. Pague só depois.' };
    }
    if (!perfil.data()?.pixChave) return { ok: false as const, erro: 'Quem indicou ainda não cadastrou a chave Pix.' };
    const patch = {
      status: 'pago',
      pagoEm: new Date().toISOString(),
      pagoPor: email,
      comprovante: String(comprovante ?? '').trim().slice(0, 120),
    };
    tx.set(ref, patch, { merge: true });
    return { ok: true as const, comissao: { ...c, ...patch } };
  });
}

export async function cancelarComissao(db: Db, merchantId: string, email: string, motivo: unknown) {
  return db.runTransaction(async (tx) => {
    const ref = comissaoRef(db, merchantId);
    const s = await tx.get(ref);
    const c = s.data() as unknown as ComissaoDoc | undefined;
    if (!c) return { ok: false as const, erro: 'Indicação não encontrada.' };
    if (c.status === 'pago' || c.status === 'cancelada') return { ok: false as const, erro: 'Esta comissão já foi encerrada.' };
    const patch = {
      status: 'cancelada',
      canceladaEm: new Date().toISOString(),
      motivoCancelamento: String(motivo ?? '').trim().slice(0, 200) || `Cancelada pela equipe (${email}).`,
    };
    tx.set(ref, patch, { merge: true });
    return { ok: true as const };
  });
}

/** Consulta o status de um pagamento no Mercado Pago (approved, refunded, charged_back...). */
export async function statusPagamentoMercadoPago(mpId: string): Promise<string | null> {
  const token = process.env.MERCADOPAGO_ACCESS_TOKEN;
  if (!token || !/^\d+$/.test(mpId)) return null;
  const r = await fetch(`https://api.mercadopago.com/v1/payments/${mpId}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  const j = (await r.json()) as { status?: string };
  return j.status ? String(j.status) : null;
}
