/**
 * Regras puras de ocupação (sem banco): usadas na criação da reserva e nos testes.
 */
/** Reserva que ainda ocupa a vaga: confirmada, em contestação ou aguardando pagamento dentro do prazo. */
export function reservaSeguraVaga(b: { status?: string; expiresAt?: string | null }, agoraIso: string): boolean {
  if (b.status === 'confirmed' || b.status === 'disputed') return true;
  if (b.status === 'pending_payment') return !b.expiresAt || b.expiresAt > agoraIso;
  return false;
}

/** Hospedagem: dois períodos se cruzam? (a saída de um pode ser a entrada do outro no mesmo dia). */
export function periodosSeCruzam(entradaA: string, saidaA: string | null, entradaB: string, saidaB: string): boolean {
  if (!entradaA) return false;
  const fimA = saidaA && saidaA > entradaA ? saidaA : somarUmDia(entradaA);
  return entradaA < saidaB && entradaB < fimA;
}

function somarUmDia(d: string): string {
  return new Date(Date.parse(`${d}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
}
