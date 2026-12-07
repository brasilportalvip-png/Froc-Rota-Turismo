/** Regra pura da chave do jornal (sem banco). */
export interface ConfigJornal {
  postsDiariosAtivos: boolean;
  atualizadoEm: string | null;
  atualizadoPor: string | null;
}

/** Lê a chave. Sem registro no banco = ligado (como o site sempre funcionou). */
export function interpretarConfigJornal(dados: Record<string, unknown> | undefined | null): ConfigJornal {
  return {
    postsDiariosAtivos: dados?.postsDiariosAtivos !== false,
    atualizadoEm: typeof dados?.atualizadoEm === 'string' ? dados.atualizadoEm : null,
    atualizadoPor: typeof dados?.atualizadoPor === 'string' ? dados.atualizadoPor : null,
  };
}
