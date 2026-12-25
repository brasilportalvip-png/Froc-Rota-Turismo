/** Liga e desliga os avisos deste aparelho (alerta de voo, reserva e resposta do chat). */
type ApiFetch = <T>(url: string, options?: RequestInit) => Promise<T>;

export function avisosDisponiveis(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
}

export function chaveEmBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64u.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64u.length / 4) * 4, '='));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const mesmaChave = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

async function registro(): Promise<ServiceWorkerRegistration> {
  const pronto = navigator.serviceWorker.ready;
  const prazo = new Promise<never>((_, r) => setTimeout(() => r(new Error('O app ainda está carregando. Tente de novo em instantes.')), 10_000));
  return Promise.race([pronto, prazo]);
}

/** Guarda este aparelho na conta de quem está logado. Precisa da permissão já dada. */
export async function ligarAvisos(apiFetch: ApiFetch): Promise<void> {
  const reg = await registro();
  const { publicKey } = await apiFetch<{ publicKey: string }>('/api/tourist/avisos/chave');
  const chave = chaveEmBytes(publicKey);
  let ins = await reg.pushManager.getSubscription();
  if (ins && !mesmaChave(ins.options.applicationServerKey, chave)) {
    await ins.unsubscribe();
    ins = null;
  }
  ins ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave });
  await apiFetch('/api/tourist/avisos/aparelho', { method: 'POST', body: JSON.stringify({ inscricao: ins.toJSON() }) });
}

/** Ao sair da conta: este aparelho para de receber os avisos dela. */
export async function desligarAvisos(apiFetch: ApiFetch): Promise<void> {
  if (!avisosDisponiveis()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const ins = await reg?.pushManager.getSubscription();
  if (!ins) return;
  await apiFetch('/api/tourist/avisos/aparelho', { method: 'DELETE', body: JSON.stringify({ endpoint: ins.endpoint }) }).catch(() => undefined);
  await ins.unsubscribe();
}
