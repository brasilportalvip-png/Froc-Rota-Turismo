/**
 * Parceiro real = empresa ligada a uma conta de verdade no site (userUid).
 * As empresas de exemplo criadas na montagem do site (CNPJ e Cadastur inventados) não têm dono:
 * nunca aparecem no Painel Admin, não podem ser aprovadas e os anúncios delas nunca vão ao ar.
 */
export function ehParceiroReal(m: { userUid?: unknown } | null | undefined): boolean {
  return typeof m?.userUid === 'string' && m.userUid.trim().length > 0;
}
