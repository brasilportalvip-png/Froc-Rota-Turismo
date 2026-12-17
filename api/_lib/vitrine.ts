/**
 * Ordem dos anúncios na vitrine (sem leilão de comissão, regra do dono dez/2026):
 * patrocinado → destaque → nota das avaliações → número de avaliações → mais novo.
 */
export function ordemDaVitrine<
  T extends { isSponsored?: boolean; isFeatured?: boolean; ratingAvg?: number; reviewCount?: number; createdAt?: string }
>(a: T, b: T): number {
  if (Boolean(b.isSponsored) !== Boolean(a.isSponsored)) return Number(Boolean(b.isSponsored)) - Number(Boolean(a.isSponsored));
  if (Boolean(b.isFeatured) !== Boolean(a.isFeatured)) return Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));
  const nota = Number(b.ratingAvg || 0) - Number(a.ratingAvg || 0);
  if (nota) return nota;
  const qtd = Number(b.reviewCount || 0) - Number(a.reviewCount || 0);
  if (qtd) return qtd;
  return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
}
