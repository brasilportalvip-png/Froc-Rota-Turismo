import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { arrumarMateria } from '../api/_lib/texto-materia.ts';
import { termsHtml, textToHtml } from '../api/_lib/seo.ts';
import { umPorCodigo } from '../api/_lib/popups.ts';

// [como veio grudado, intertítulo esperado] — trechos reais das matérias publicadas
const CASOS: [string, string][] = [
  ['A história dos naufrágios A região é famosa por ser um dos', 'A história dos naufrágios'],
  ['Santuário das cachoeiras de Ilhabela Quando alguém pergunta o', 'Santuário das cachoeiras de Ilhabela'],
  ['O acesso à Baía dos Castelhanos A famosa Praia de Castelhanos é', 'O acesso à Baía dos Castelhanos'],
  ['Aventura na Praia do Jabaquara Outra dica essencial sobre', 'Aventura na Praia do Jabaquara'],
  ['O que fazer em Ilhabela com tranquilidade Ao planejar sua viagem, considere', 'O que fazer em Ilhabela com tranquilidade'],
  ['Tradição no Mercadão e na Liberdade. Começar sua jornada pelo Mercado', 'Tradição no Mercadão e na Liberdade'],
  ['A realidade das praias em Itatiaia Quando você busca por', 'A realidade das praias em Itatiaia'],
  ['Natureza e refrescância nas montanhas O Parque Nacional do Itatiaia é', 'Natureza e refrescância nas montanhas'],
  ['Explorando Penedo e arredores Além do parque, o distrito', 'Explorando Penedo e arredores'],
  ['Por que visitar este refúgio serrano Viajar para Itatiaia é uma', 'Por que visitar este refúgio serrano'],
  ['Explore a história da Cidade Imperial Ao explorar o que fazer', 'Explore a história da Cidade Imperial'],
  ['Arquitetura e lazer no Palácio Quitandinha O Palácio Quitandinha é', 'Arquitetura e lazer no Palácio Quitandinha'],
  ['Natureza e gastronomia no Vale do Cuiabá Se você prefere um', 'Natureza e gastronomia no Vale do Cuiabá'],
  ['Planeje sua experiência completa Conhecer o que fazer em Arraial', 'Planeje sua experiência completa'],
  ['A transformação do destino e o que fazer em Armação dos Búzios Antes de ser um destino', 'A transformação do destino e o que fazer em Armação dos Búzios'],
  ['Charme e sofisticação na Rua das Pedras A Rua das Pedras é', 'Charme e sofisticação na Rua das Pedras'],
  ['Delícias do mar em Angra dos Reis Os restaurantes locais aproveitam', 'Delícias do mar em Angra dos Reis'],
  ['Roteiros para amantes da boa mesa Viajantes que buscam vivenciar a', 'Roteiros para amantes da boa mesa'],
  ['Dicas para aproveitar o melhor de Angra Para desfrutar plenamente da', 'Dicas para aproveitar o melhor de Angra'],
  ['Por que visitar as praias na Ilha Grande? A Ilha Grande encanta', 'Por que visitar as praias na Ilha Grande?'],
  ['Dicas para uma viagem inesquecível Reserve seu tempo para conhecer', 'Dicas para uma viagem inesquecível'],
  ['Explorando o centro histórico de Paraty Caminhar pelo centro histórico', 'Explorando o centro histórico de Paraty'],
  ['Aventura no mar e nas ilhas O que fazer em Paraty também', 'Aventura no mar e nas ilhas'],
  ['Trindade e as cachoeiras da região Além do centro, os', 'Trindade e as cachoeiras da região'],
  ['Alternativas de lazer e cultura Além dos bancos de areia, a', 'Alternativas de lazer e cultura'],
  ['Como aproveitar o calor acreano O clima quente exige', 'Como aproveitar o calor acreano'],
  ['O que fazer em Macapá: Marco Zero e Equador. O ponto mais icônico', 'O que fazer em Macapá: Marco Zero e Equador'],
  ['História na Fortaleza de São José. Outra dica valiosa sobre', 'História na Fortaleza de São José'],
  ['O passado histórico e o garimpo curiosidades da Serra do Tepequém Antigamente, a serra foi um', 'O passado histórico e o garimpo curiosidades da Serra do Tepequém'],
  ['Um refúgio de clima ameno em Roraima Enquanto o restante do', 'Um refúgio de clima ameno em Roraima'],
  ['A aventura com os búfalos O símbolo máximo da região é', 'A aventura com os búfalos'],
  ['Explorando a culinária regional Saber o que fazer na Ilha', 'Explorando a culinária regional'],
  ['Conheça o Mercado Ver-o-Peso O Mercado Ver-o-Peso é, sem', 'Conheça o Mercado Ver-o-Peso'],
  ['Estação das Docas e pôr do sol Na hora de decidir', 'Estação das Docas e pôr do sol'],
  ['Saboreie o açaí de verdade Não se pode falar sobre', 'Saboreie o açaí de verdade'],
  ['Dicas para otimizar seus passeios Belém é uma cidade quente e', 'Dicas para otimizar seus passeios'],
  ['Dicas práticas para sua viagem Comece seu planejamento chegando pelo', 'Dicas práticas para sua viagem'],
  ['Por que incluir Anavilhanas no seu roteiro? Escolher este destino é', 'Por que incluir Anavilhanas no seu roteiro?'],
];
const RESTO = ' lugar muito visitado do país, com paisagens que agradam todo tipo de turista durante o ano. Outra frase do texto.';

test('Blog: intertítulo grudado no texto vira título na própria linha, sem perder palavra', () => {
  const erros: string[] = [];
  for (const [veio, titulo] of CASOS) {
    const texto = `Primeiro parágrafo do guia. ## ${veio}${RESTO}`;
    const r = arrumarMateria(texto);
    if (r.split('\n')[1] !== `## ${titulo}`) erros.push(`${titulo} => ${r.split('\n')[1].slice(0, 90)}`);
    const limpa = (s: string) => s.replace(/[#.\s]+/g, '');
    assert.equal(limpa(r), limpa(texto));
  }
  assert.deepEqual(erros, []);
});

test('Blog: nunca aparece ## na tela e matéria já certa não muda', () => {
  const html = textToHtml(arrumarMateria('Guia pronto.## Círio de Nazaré Belém é conhecida pela festa, uma das maiores do mundo inteiro, sem nenhuma dúvida possível. Fim.')).html;
  assert.doesNotMatch(html, /##/);
  const certa = 'Abertura.\n\n## Os cartões-postais\n\nNenhum roteiro está completo. Outra frase.\n\n## Existem praias no Jalapão de verdade?\n\nPara responder.';
  assert.equal(arrumarMateria(certa), certa);
  assert.equal(arrumarMateria(arrumarMateria(certa)), certa);
});

test('Pop-ups: um por modelo, e desligar no Painel vale para todas as cópias', () => {
  const r = umPorCodigo([
    { code: 'POP-002', id: 9, active: true }, { code: 'POP-001', id: 18, active: false },
    { code: 'POP-001', id: 2, active: true }, { code: 'POP-002', id: 27, active: true },
  ]);
  assert.deepEqual(r.map((p) => [p.code, p.id, p.active]), [['POP-001', 18, false], ['POP-002', 9, true]]);
});

test('Rodapé: a faixa "Ganhe 55%" saiu; as outras chamadas do Indique e Ganhe continuam', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(app, /IndiqueGanheAbaLateral/);
  for (const c of ['IndiqueGanheBotaoTopo', 'IndiqueGanheFaixa', 'IndiqueGanheBanner', 'IndiqueGanhePopup']) assert.match(app, new RegExp(`<${c}`));
});

test('Termos: sem contradição sobre comissão e com o nome real do botão', () => {
  const t = termsHtml();
  assert.match(t, /não cobra comissão sobre as reservas/);
  assert.doesNotMatch(t, /comissão da plataforma|Minha Conta/);
});
