import { adminDb } from './firebase-admin.js';

/** Média e quantidade só das avaliações visíveis (ocultadas pela moderação não contam). */
export function calcularNota(reviews: Array<{ rating?: unknown; hidden?: unknown }>): { ratingAvg: number; reviewCount: number } {
  const notas = reviews
    .filter((r) => r.hidden !== true)
    .map((r) => Number(r.rating))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  if (notas.length === 0) return { ratingAvg: 0, reviewCount: 0 };
  const media = notas.reduce((s, n) => s + n, 0) / notas.length;
  return { ratingAvg: Math.round(media * 100) / 100, reviewCount: notas.length };
}

/**
 * Recalcula a nota da oferta e/ou do destino a partir das avaliações reais.
 * Chamado depois de publicar, ocultar ou reexibir uma avaliação.
 */
export async function recalcularNotas(alvos: { listingId?: number | null; destinationId?: number | null }): Promise<void> {
  const tarefas: Promise<unknown>[] = [];
  if (alvos.listingId) {
    tarefas.push(
      adminDb
        .collection('reviews')
        .where('listingId', '==', Number(alvos.listingId))
        .get()
        .then((snap) =>
          adminDb
            .collection('listings')
            .doc(String(alvos.listingId))
            .set(calcularNota(snap.docs.map((d) => d.data())), { merge: true })
        )
    );
  }
  if (alvos.destinationId) {
    tarefas.push(
      adminDb
        .collection('reviews')
        .where('destinationId', '==', Number(alvos.destinationId))
        .get()
        .then((snap) =>
          adminDb
            .collection('destinations')
            .doc(String(alvos.destinationId))
            .set(calcularNota(snap.docs.map((d) => d.data())), { merge: true })
        )
    );
  }
  await Promise.all(tarefas);
}
