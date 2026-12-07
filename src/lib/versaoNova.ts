/**
 * Quando sai uma versão nova do site, o service worker (app instalável) apaga as peças antigas.
 * Quem estava com a página aberta clicava num destino e a peça da tela não existia mais:
 * aparecia "Recuperação Segura Froc Rota". Aqui a página se atualiza sozinha (uma vez) nesse caso.
 */
const CHAVE = 'froc-recarregou-versao';
const JANELA_MS = 30_000;

export function ehErroDeVersaoAntiga(erro: unknown): boolean {
  const msg = erro instanceof Error ? `${erro.name} ${erro.message}` : String(erro ?? '');
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Loading chunk|ChunkLoadError|Failed to load module script|Unable to preload CSS/i.test(
    msg
  );
}

/** Recarrega a página uma única vez a cada 30 s (evita ficar recarregando sem parar). Retorna true se recarregou. */
export function recarregarParaVersaoNova(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const ultimo = Number(window.sessionStorage.getItem(CHAVE) || 0);
    if (ultimo && Date.now() - ultimo < JANELA_MS) return false;
    window.sessionStorage.setItem(CHAVE, String(Date.now()));
  } catch {
    // sessionStorage bloqueado: recarrega mesmo assim (uma vez por carregamento desta página)
    if ((window as unknown as { __frocRecarregou?: boolean }).__frocRecarregou) return false;
    (window as unknown as { __frocRecarregou?: boolean }).__frocRecarregou = true;
  }
  window.location.reload();
  return true;
}

/** Envolve o import() das telas: se a peça sumiu por causa de versão nova, recarrega em vez de quebrar. */
export function importComRecarga<T>(carregar: () => Promise<T>): () => Promise<T> {
  return () =>
    carregar().catch((erro: unknown) => {
      if (ehErroDeVersaoAntiga(erro) && recarregarParaVersaoNova()) {
        return new Promise<T>(() => {}); // a página já está recarregando
      }
      throw erro;
    });
}
