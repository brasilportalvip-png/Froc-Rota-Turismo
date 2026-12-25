/**
 * Arruma as matérias que vieram num bloco só ("...guia. ## Título O texto continua..."):
 * devolve cada intertítulo e cada parágrafo na sua linha, sem mudar nenhuma palavra.
 */
const COMECOS = new Set(
  ('A O As Os Ao Aos À Às Um Uma Uns Umas Se Em No Na Nos Nas De Do Da Para Por Pela Pelo Com Sem Entre Quando Enquanto Embora Além Antes Depois ' +
    'Após Durante Desde Já Hoje Agora Ali Aqui Lá Você Quem Outra Outro Outras Outros Muitos Muitas Cada Este Esta Estes Estas Esse Essa Esses Essas ' +
    'Não Nenhum Nenhuma Mesmo Também Como Caso Seja Mas Sua Seu Suas Seus Nossa Nosso Toda Todo Todos Todas Graças Devido É Há').split(' ')
);
const LIGACAO = new Set(
  'a o as os à às ao aos e ou de do da dos das em no na nos nas para por pelo pela pelos pelas com sem um uma seu sua seus suas este esta esse essa que entre'.split(' ')
);

const comecaFrase = (p: string) =>
  COMECOS.has(p.replace(/,$/, '')) || /^\p{Lu}\p{Ll}{2,}([aei]r|mente),?$/u.test(p);

/** Onde termina o intertítulo e começa o texto; null quando não dá para saber com segurança. */
function separarTitulo(trecho: string): [string, string] | null {
  const palavras = trecho.split(' ');
  const limite = Math.min(palavras.length - 1, 14);
  const cortar = (i: number): [string, string] => [palavras.slice(0, i).join(' '), palavras.slice(i).join(' ')];

  for (let i = 1; i <= limite; i++) {
    if (/\?$/.test(palavras[i - 1]) && i >= 2) return cortar(i);
    if (/[.!]$/.test(palavras[i - 1])) {
      const [t, r] = cortar(i);
      return i >= 2 ? [t.replace(/[.!]$/, ''), r] : null;
    }
    if (i >= 2 && !/:$/.test(palavras[i - 1]) && comecaFrase(palavras[i])) return cortar(i);
  }
  for (let i = 3; i <= limite; i++) {
    const [antes, atual, depois] = [palavras[i - 1], palavras[i], palavras[i + 1] || ''];
    if (
      /^\p{Ll}/u.test(antes) && !LIGACAO.has(antes) && /^\p{Lu}/u.test(atual) &&
      /^\p{Ll}/u.test(depois) && !/^(de|do|da|dos|das)$/.test(depois)
    ) return cortar(i);
  }
  return null;
}

export function arrumarMateria(texto: string): string {
  return String(texto || '')
    .replace(/\r\n?/g, '\n')
    .replace(/([^\n#])[ \t]*(#{2,3}[ \t]+)/g, '$1\n$2')
    .split('\n')
    .map((l) => l.trim())
    .map((l) => {
      const m = /^(#{2,3})\s+(.+)$/.exec(l);
      if (!m) return l;
      const conteudo = m[2].replace(/\s+/g, ' ');
      // Intertítulo de verdade é curto e sozinho na linha; o resto veio grudado no texto.
      if (conteudo.length <= 110 && !/[.!?]\s/.test(conteudo)) return `${m[1]} ${conteudo}`;
      const partes = separarTitulo(conteudo);
      return partes ? `${m[1]} ${partes[0]}\n${partes[1]}` : conteudo;
    })
    .join('\n')
    .trim();
}
