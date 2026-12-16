/** Nome com acento de cada tipo de destino (o banco guarda sem acento: "historico"). */
export const CATEGORIA_PT: Record<string, string> = {
  praia: 'Praia',
  ilha: 'Ilha',
  cachoeira: 'Cachoeira',
  parque: 'Parque',
  historico: 'Histórico',
  serra: 'Serra',
  cidade: 'Cidade',
  ecoturismo: 'Ecoturismo',
};

export function categoriaPt(c: string | null | undefined): string {
  const k = String(c || '').trim();
  return CATEGORIA_PT[k] || (k ? k[0].toUpperCase() + k.slice(1) : '');
}
