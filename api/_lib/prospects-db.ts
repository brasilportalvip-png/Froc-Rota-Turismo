import { adminDb } from './firebase-admin.js';
import { CAT_MODULO } from './prospects.js';

/**
 * Dados reais usados no convite do Radar de parceiros.
 * Em qualquer erro devolve null: o convite simplesmente não fala de concorrência (nunca inventa).
 */
export async function contarConcorrentes(destinoSlug: string, categoria: string): Promise<number | null> {
  const modulo = CAT_MODULO[categoria];
  if (!modulo || !/^[a-z0-9-]{2,60}$/.test(destinoSlug)) return null;
  try {
    const dest = await adminDb.collection('destinations').where('slug', '==', destinoSlug).limit(1).get();
    if (dest.empty) return null;
    const destinationId = Number(dest.docs[0].data().id ?? dest.docs[0].id);
    const ativos = await adminDb
      .collection('listings')
      .where('destinationId', '==', destinationId)
      .where('status', '==', 'active')
      .get();
    return ativos.docs.filter((x) => x.data().moduleType === modulo).length;
  } catch (err) {
    console.error('contarConcorrentes falhou:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Menor plano pago ativo (centavos). null = não deu para ler; o convite usa R$ 100. */
export async function menorPlanoPagoCents(): Promise<number | null> {
  try {
    const snap = await adminDb.collection('merchant_plans').where('active', '==', true).get();
    const precos = snap.docs.map((d) => Number(d.data().monthlyPriceCents)).filter((n) => Number.isFinite(n) && n > 0);
    return precos.length ? Math.min(...precos) : null;
  } catch {
    return null;
  }
}
