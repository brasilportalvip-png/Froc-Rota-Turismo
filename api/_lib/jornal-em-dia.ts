/** O texto só promete matéria nova todo dia quando isso está mesmo acontecendo (última matéria de até 2 dias). */
export function jornalEmDia(datas: Array<string | null | undefined>, agora = Date.now()): boolean {
  const ultima = Math.max(0, ...datas.map((d) => Date.parse(`${String(d || '').slice(0, 10)}T12:00:00Z`) || 0));
  return ultima > 0 && agora - ultima < 3 * 86400000;
}
