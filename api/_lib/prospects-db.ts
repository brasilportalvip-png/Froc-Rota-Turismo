import { adminDb } from './firebase-admin.js';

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
