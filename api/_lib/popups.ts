import { skyscannerConfigurado } from './skyscanner.js';
import { adminDb } from './firebase-admin.js';
import { assetParaFotoReal } from './fotos.js';
import { nextSeqId } from './firestore-helpers.js';

export const POPUP_CATEGORIES = [
  'Passagens aéreas',
  'Promoções de voos',
  'Hospedagens',
  'Praias',
  'Passeios',
  'Restaurantes',
  'Destinos',
  'Eventos',
  'Cupons',
  'Anúncios patrocinados',
  'Oportunidades especiais',
  'Novidades',
] as const;

export type PopupCategory = (typeof POPUP_CATEGORIES)[number];

/** Categorias que o Admin pode usar em pop-ups novos (o site não oferece cupons de desconto). */
export const SELECTABLE_POPUP_CATEGORIES = POPUP_CATEGORIES.filter((c) => c !== 'Cupons');

export interface SeedPopupModel {
  code: string;
  title: string;
  description: string;
  ctaLabel: string;
  targetAction: string;
  category: PopupCategory;
  visualVariant: 'neon-emerald' | 'pink-pulse' | 'gold-luxury' | 'obsidian-neon' | 'prism-tropical';
  imageUrl: string;
  emoji: string;
  priority: number;
  durationMs: number;
  audience: 'all' | 'tourists' | 'merchants';
  campaignName: string;
  displayRule: string;
  validFrom: string;
  validUntil: string;
  active: boolean;
}

export interface PopupTemplateDoc extends SeedPopupModel {
  id: number;
  createdByEmail: string | null;
  createdAt: string;
}

// Fotos reais dos destinos (Wikimedia Commons) — nada de imagem gerada.
const IMG_NORONHA = '/api/foto?d=fernando-de-noronha&w=1280';
const IMG_RIO = '/api/foto?d=rio-de-janeiro&w=1280';
const IMG_LENCOIS = '/api/foto?d=lencois-maranhenses&w=1280';
const IMG_CHAPADA = '/api/foto?d=chapada-dos-veadeiros&w=1280';
const IMG_PARATY = '/api/foto?d=paraty&w=1280';

const VARIANTS: Array<SeedPopupModel['visualVariant']> = [
  'neon-emerald',
  'pink-pulse',
  'gold-luxury',
  'obsidian-neon',
  'prism-tropical',
];

function v(index: number): SeedPopupModel['visualVariant'] {
  return VARIANTS[index % VARIANTS.length];
}

export const READY_POPUP_MODELS: SeedPopupModel[] = [
  // 1. Passagens aéreas (POP-001 .. POP-005)
  {
    code: 'POP-001',
    title: 'Busca Aérea Conectada em Tempo Real',
    description: 'Consulte rotas ida, ida e volta ou multi-trecho com transparência tarifária total.',
    ctaLabel: 'Consultar voos',
    targetAction: 'section:#viagens',
    category: 'Passagens aéreas',
    visualVariant: v(0),
    imageUrl: IMG_RIO,
    emoji: '✈️',
    priority: 92,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Malha Aérea 2030+',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-002',
    title: 'Conexão Direta Recife ↔ Noronha',
    description: 'Planeje sua chegada ao arquipélago com alertas de tarifa em Minhas Viagens.',
    ctaLabel: 'Monitorar rota REC → FEN',
    targetAction: 'section:#viagens',
    category: 'Passagens aéreas',
    visualVariant: v(1),
    imageUrl: IMG_NORONHA,
    emoji: '🛫',
    priority: 85,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Rotas Insulares',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-003',
    title: 'Voos Multi-Trecho pelo Brasil',
    description: 'Combine Rio de Janeiro, Lençóis Maranhenses e Chapada em um único roteiro aéreo.',
    ctaLabel: 'Montar multi-trecho',
    targetAction: 'section:#viagens',
    category: 'Passagens aéreas',
    visualVariant: v(2),
    imageUrl: IMG_LENCOIS,
    emoji: '🗺️',
    priority: 78,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Multi-Destinos Brasil',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-004',
    title: 'Motor Aéreo com Idempotency-Key',
    description: 'Proteção automática contra cobranças duplicadas em todas as emissões aéreas.',
    ctaLabel: 'Ver módulo aéreo',
    targetAction: 'section:#viagens',
    category: 'Passagens aéreas',
    visualVariant: v(3),
    imageUrl: IMG_RIO,
    emoji: '🛡️',
    priority: 74,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Segurança Tarifária',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-005',
    title: 'Simulador de Taxa & Tarifa Aérea',
    description: 'Visualize antes de pagar a composição exata entre companhia e taxa Froc Rota.',
    ctaLabel: 'Simular tarifa',
    targetAction: 'section:#viagens',
    category: 'Passagens aéreas',
    visualVariant: v(4),
    imageUrl: IMG_PARATY,
    emoji: '💠',
    priority: 70,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Transparência Financeira',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },

  // 2. Promoções de voos (POP-006 .. POP-010)
  {
    code: 'POP-006',
    title: 'Radar da Madrugada Ativo (00h–05h59)',
    description: 'Ative seu alerta personalizado para acompanhar tarifas noturnas no seu destino.',
    ctaLabel: 'Ativar Radar Madrugada',
    targetAction: 'section:#viagens',
    category: 'Promoções de voos',
    visualVariant: v(1),
    imageUrl: IMG_NORONHA,
    emoji: '🌙',
    priority: 95,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Radar Noturno',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-007',
    title: 'Alertas de Queda de Preço Aéreo',
    description: 'Defina o valor-alvo em R$ e receba aviso quando a rota atingir sua meta.',
    ctaLabel: 'Criar alerta de voo',
    targetAction: 'section:#viagens',
    category: 'Promoções de voos',
    visualVariant: v(0),
    imageUrl: IMG_RIO,
    emoji: '🔔',
    priority: 88,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Alerta Inteligente',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-008',
    title: 'Rota São Paulo → São Luís (Lençóis)',
    description: 'Acompanhe janelas de melhor temporada entre maio e setembro com lagoas cheias.',
    ctaLabel: 'Explorar rota MA',
    targetAction: 'dest:lencois-maranhenses',
    category: 'Promoções de voos',
    visualVariant: v(2),
    imageUrl: IMG_LENCOIS,
    emoji: '⚡',
    priority: 82,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Temporada Lençóis',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-009',
    title: 'Voos para Brasília rumo à Chapada',
    description: 'Chegue via BSB e siga para Alto Paraíso e São Jorge no período de céu limpo.',
    ctaLabel: 'Ver Chapada dos Veadeiros',
    targetAction: 'dest:chapada-dos-veadeiros',
    category: 'Promoções de voos',
    visualVariant: v(3),
    imageUrl: IMG_CHAPADA,
    emoji: '🧭',
    priority: 76,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Rota Cerrado',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-010',
    title: 'Acompanhamento Aéreo via IA 24h',
    description: 'Nossos agentes de Voos e Oportunidades verificam disponibilidade oficial para você.',
    ctaLabel: 'Consultar Froc Rota AI',
    targetAction: 'modal:ai',
    category: 'Promoções de voos',
    visualVariant: v(4),
    imageUrl: IMG_NORONHA,
    emoji: '🤖',
    priority: 80,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Agentes Aéreos',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },

  // 3. Hospedagens (POP-011 .. POP-015)
  {
    code: 'POP-011',
    title: 'Refúgio Quartzito — Chalés na Chapada',
    description: 'Chalés arquitetônicos no Cerrado com piscina aquecida e trilha privativa.',
    ctaLabel: 'Ver hospedagem',
    targetAction: 'listing:refugio-quartzito-chales-chapada',
    category: 'Hospedagens',
    visualVariant: v(2),
    imageUrl: IMG_CHAPADA,
    emoji: '🏡',
    priority: 90,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Coleção Refúgios',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-012',
    title: 'Solar do Cais Boutique em Paraty',
    description: 'Casarão colonial a 150 m do cais de embarque com café da manhã incluído.',
    ctaLabel: 'Conhecer hotel boutique',
    targetAction: 'listing:solar-do-cais-boutique-paraty',
    category: 'Hospedagens',
    visualVariant: v(0),
    imageUrl: IMG_PARATY,
    emoji: '🏨',
    priority: 89,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Paraty Boutique',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-013',
    title: 'Hospedagens com Cancelamento CDC Claro',
    description: 'Consulte regras transparentes de check-in e reembolso antes de confirmar sua reserva.',
    ctaLabel: 'Filtrar hospedagens',
    targetAction: 'filter:accommodation',
    category: 'Hospedagens',
    visualVariant: v(3),
    imageUrl: IMG_CHAPADA,
    emoji: '🛎️',
    priority: 77,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Estadias Verificadas',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-014',
    title: 'Pousadas & Chalés com Energia Solar',
    description: 'Curadoria de hospedagens comprometidas com sustentabilidade e conforto.',
    ctaLabel: 'Explorar estadias eco',
    targetAction: 'filter:accommodation',
    category: 'Hospedagens',
    visualVariant: v(4),
    imageUrl: IMG_PARATY,
    emoji: '🌿',
    priority: 75,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Eco Luxury Brasil',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-015',
    title: 'Anuncie sua Pousada ou Hotel por R$ 100',
    description: 'Plano Básico 30 dias com calendário de diárias e pagamento direto na sua conta Mercado Pago.',
    ctaLabel: 'Cadastrar hospedagem',
    targetAction: 'modal:merchant',
    category: 'Hospedagens',
    visualVariant: v(1),
    imageUrl: IMG_CHAPADA,
    emoji: '💎',
    priority: 83,
    durationMs: 6000,
    audience: 'merchants',
    campaignName: 'Parceiros Hoteleiros',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },

  // 4. Praias (POP-016 .. POP-020)
  {
    code: 'POP-016',
    title: 'Baía do Sancho & Águas Esmeralda',
    description: 'Descubra o calendário ideal de mar calmo e visibilidade de 40 m em Noronha.',
    ctaLabel: 'Explorar Noronha',
    targetAction: 'dest:fernando-de-noronha',
    category: 'Praias',
    visualVariant: v(0),
    imageUrl: IMG_NORONHA,
    emoji: '🏖️',
    priority: 94,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Praias Paradisíacas',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-017',
    title: 'Litoral Carioca: Ipanema a Guanabara',
    description: 'Combine praias oceânicas, mirantes do Pão de Açúcar e floresta urbana no Rio.',
    ctaLabel: 'Descobrir Rio de Janeiro',
    targetAction: 'dest:rio-de-janeiro',
    category: 'Praias',
    visualVariant: v(1),
    imageUrl: IMG_RIO,
    emoji: '🌊',
    priority: 86,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Rio Futurista',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-018',
    title: 'Praia do Sono e Costa Verde Protegida',
    description: 'Navegue por enseadas de águas calmas e Mata Atlântica preservada em Paraty.',
    ctaLabel: 'Ver Paraty e ilhas',
    targetAction: 'dest:paraty',
    category: 'Praias',
    visualVariant: v(4),
    imageUrl: IMG_PARATY,
    emoji: '🌴',
    priority: 81,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Costa Verde 2030',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-019',
    title: 'Mapa Interativo das Praias Brasileiras',
    description: 'Use "Perto de mim" para localizar praias, quiosques e embarques próximos.',
    ctaLabel: 'Abrir mapa turístico',
    targetAction: 'section:#mapa',
    category: 'Praias',
    visualVariant: v(3),
    imageUrl: IMG_NORONHA,
    emoji: '📍',
    priority: 79,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Bússola Litoral',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-020',
    title: 'Lagoas Azul e Bonita entre Dunas Brancas',
    description: 'Piscinas naturais de água doce no Parque Nacional dos Lençóis Maranhenses.',
    ctaLabel: 'Ver Lençóis',
    targetAction: 'dest:lencois-maranhenses',
    category: 'Praias',
    visualVariant: v(2),
    imageUrl: IMG_LENCOIS,
    emoji: '☀️',
    priority: 87,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Águas do Maranhão',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },

  // 5. Passeios (POP-021 .. POP-025)
  {
    code: 'POP-021',
    title: 'Lancha Privativa no Saco do Mamanguá',
    description: '5 horas de navegação com marinheiro habilitado e paradas para snorkeling.',
    ctaLabel: 'Ver passeio de lancha',
    targetAction: 'listing:expedicao-lancha-saco-do-mamangua',
    category: 'Passeios',
    visualVariant: v(0),
    imageUrl: IMG_PARATY,
    emoji: '🚤',
    priority: 93,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Experiências Náuticas',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-022',
    title: 'Catamarã & Batismo Submarino em Noronha',
    description: 'Navegue pelas ilhas secundárias e mergulhe com instrutores certificados PADI.',
    ctaLabel: 'Conhecer mergulho',
    targetAction: 'listing:catamara-mergulho-fernando-noronha',
    category: 'Passeios',
    visualVariant: v(1),
    imageUrl: IMG_NORONHA,
    emoji: '🤿',
    priority: 91,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Mergulho Brasil',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-023',
    title: 'Travessia 4x4 ao Pôr do Sol em Atins',
    description: 'Expedição autorizada ICMBio pelas dunas e lagoas do circuito Lagoa Bonita.',
    ctaLabel: 'Explorar travessia 4x4',
    targetAction: 'listing:travessia-4x4-lagoa-bonita-atins',
    category: 'Passeios',
    visualVariant: v(2),
    imageUrl: IMG_LENCOIS,
    emoji: '🚙',
    priority: 88,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Aventura 4x4',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-024',
    title: 'Operadores com Cadastur Verificado',
    description: 'Passeios náuticos e trilhas avaliados com segurança documental pela Froc Rota.',
    ctaLabel: 'Filtrar experiências',
    targetAction: 'filter:experience',
    category: 'Passeios',
    visualVariant: v(3),
    imageUrl: IMG_PARATY,
    emoji: '🧭',
    priority: 76,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Operação Segura',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-025',
    title: 'Trilhas e Cânions na Chapada dos Veadeiros',
    description: 'Cachoeira Santa Bárbara, Vale da Lua e mirantes com águas verde-esmeralda.',
    ctaLabel: 'Planejar Chapada',
    targetAction: 'dest:chapada-dos-veadeiros',
    category: 'Passeios',
    visualVariant: v(4),
    imageUrl: IMG_CHAPADA,
    emoji: '🥾',
    priority: 84,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Ecoturismo Cerrado',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },

  // 6. Restaurantes (POP-026 .. POP-029)
  {
    code: 'POP-026',
    title: 'Bistrô Mirante Guanabara — Santa Teresa',
    description: 'Menu degustação de frutos do mar brasileiros com vista para o Pão de Açúcar.',
    ctaLabel: 'Reservar mesa',
    targetAction: 'listing:bistro-mirante-guanabara-rio',
    category: 'Restaurantes',
    visualVariant: v(2),
    imageUrl: IMG_RIO,
    emoji: '🍽️',
    priority: 89,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Alta Gastronomia',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-027',
    title: 'Quiosque Mesa de Maré em Noronha',
    description: 'Peixe na folha de bananeira pé na areia com drinks autorais do Nordeste.',
    ctaLabel: 'Conhecer quiosque',
    targetAction: 'listing:quiosque-mesa-de-mare-noronha',
    category: 'Restaurantes',
    visualVariant: v(0),
    imageUrl: IMG_NORONHA,
    emoji: '🍹',
    priority: 85,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Sabores da Ilha',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-028',
    title: 'Gastronomia Regional com Reserva Prévia',
    description: 'Confira cardápios completos e reserve horários sem fila no marketplace.',
    ctaLabel: 'Ver restaurantes',
    targetAction: 'filter:gastronomy',
    category: 'Restaurantes',
    visualVariant: v(1),
    imageUrl: IMG_RIO,
    emoji: '🥂',
    priority: 79,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Sabores do Brasil',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-029',
    title: 'Culinária Caiçara e do Cerrado Brasileiro',
    description: 'Leia nossos guias editoriais sobre ingredientes locais, moquecas, baru e pequi.',
    ctaLabel: 'Ler guia gastronômico',
    targetAction: 'section:#publicacoes',
    category: 'Restaurantes',
    visualVariant: v(4),
    imageUrl: IMG_CHAPADA,
    emoji: '🌶️',
    priority: 73,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Cultura à Mesa',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },

  // 7. Destinos (POP-030 .. POP-034)
  {
    code: 'POP-030',
    title: 'Bússola Turística: 5 Regiões do Brasil',
    description: 'Compare melhor época, acesso aéreo, cultura e orçamento médio por dia.',
    ctaLabel: 'Explorar destinos',
    targetAction: 'section:#destinos',
    category: 'Destinos',
    visualVariant: v(0),
    imageUrl: IMG_LENCOIS,
    emoji: '🧭',
    priority: 87,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Brasil Completo',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-031',
    title: 'Patrimônio UNESCO: Paraty & Ilhas',
    description: 'Centro histórico colonial do século XVIII diante de 65 ilhas tropicais.',
    ctaLabel: 'Abrir guia de Paraty',
    targetAction: 'dest:paraty',
    category: 'Destinos',
    visualVariant: v(2),
    imageUrl: IMG_PARATY,
    emoji: '🏛️',
    priority: 82,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Patrimônios UNESCO',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-032',
    title: 'Roteiro Personalizado em Segundos',
    description: 'Informe seu orçamento e dias disponíveis para a Froc Rota AI organizar sua rota.',
    ctaLabel: 'Gerar roteiro IA',
    targetAction: 'modal:ai',
    category: 'Destinos',
    visualVariant: v(3),
    imageUrl: IMG_NORONHA,
    emoji: '✨',
    priority: 90,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Concierge Inteligente',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-033',
    title: 'Rio de Janeiro: Cultura, Samba & Mar',
    description: 'Do Cristo Redentor à Floresta da Tijuca, organize cada parada no mapa.',
    ctaLabel: 'Ver Rio de Janeiro',
    targetAction: 'dest:rio-de-janeiro',
    category: 'Destinos',
    visualVariant: v(1),
    imageUrl: IMG_RIO,
    emoji: '🌴',
    priority: 80,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Maravilhas do Brasil',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-034',
    title: 'Chapada dos Veadeiros: Cristais & Quedas',
    description: 'Formações rochosas bilionárias e cachoeiras translúcidas no coração do país.',
    ctaLabel: 'Explorar Goiás',
    targetAction: 'dest:chapada-dos-veadeiros',
    category: 'Destinos',
    visualVariant: v(4),
    imageUrl: IMG_CHAPADA,
    emoji: '💎',
    priority: 79,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Destinos Naturais',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },

  // 8. Eventos (POP-035 .. POP-038)
  {
    code: 'POP-035',
    title: 'Temporada Cultural & FLIP em Paraty',
    description: 'Planeje sua estadia na Costa Verde durante festivais literários e musicais.',
    ctaLabel: 'Ver Paraty',
    targetAction: 'dest:paraty',
    category: 'Eventos',
    visualVariant: v(1),
    imageUrl: IMG_PARATY,
    emoji: '🎭',
    priority: 78,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Agenda Cultural',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-036',
    title: 'Festivais Gastronômicos à Beira-Mar',
    description: 'Confira os horários de funcionamento e mesas ao ar livre em destinos litorâneos.',
    ctaLabel: 'Explorar gastronomia',
    targetAction: 'filter:gastronomy',
    category: 'Eventos',
    visualVariant: v(2),
    imageUrl: IMG_NORONHA,
    emoji: '🎶',
    priority: 75,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Experiências ao Vivo',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-037',
    title: 'Observação Astronômica no Cerrado',
    description: 'Noites de céu aberto entre abril e outubro na Chapada dos Veadeiros.',
    ctaLabel: 'Conhecer Chapada',
    targetAction: 'dest:chapada-dos-veadeiros',
    category: 'Eventos',
    visualVariant: v(3),
    imageUrl: IMG_CHAPADA,
    emoji: '🌌',
    priority: 74,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Céu do Brasil',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-038',
    title: 'Jornal Froc Rota: Agenda de Temporadas',
    description: 'Roteiros, clima e eventos regionais no Jornal Froc Rota.',
    ctaLabel: 'Ler Jornal Diário',
    targetAction: 'section:#publicacoes',
    category: 'Eventos',
    visualVariant: v(0),
    imageUrl: IMG_LENCOIS,
    emoji: '📰',
    priority: 81,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Editorial Diário',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },

  // 9. Cupons (POP-039 .. POP-042)
  {
    code: 'POP-039',
    title: 'Cupom de Boas-Vindas FROC10',
    description: 'Utilize o código oficial FROC10 no checkout para obter 10% de desconto em reservas.',
    ctaLabel: 'Aplicar no Marketplace',
    targetAction: 'coupon:FROC10',
    category: 'Cupons',
    visualVariant: v(1),
    imageUrl: IMG_NORONHA,
    emoji: '🎟️',
    priority: 96,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Boas-Vindas FROC10',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // sem cupons de desconto (regra do dono)
  },
  {
    code: 'POP-040',
    title: 'Economize em Passeios Náuticos com FROC10',
    description: 'Válido para experiências qualificadas de lancha, mergulho e expedições.',
    ctaLabel: 'Ver passeios elegíveis',
    targetAction: 'filter:experience',
    category: 'Cupons',
    visualVariant: v(0),
    imageUrl: IMG_PARATY,
    emoji: '🏷️',
    priority: 84,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Náutica FROC10',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // sem cupons de desconto (regra do dono)
  },
  {
    code: 'POP-041',
    title: 'Consulte seus Cupons em Minhas Viagens',
    description: 'Veja todos os cupons ativos da plataforma na aba Notificações & Cupons.',
    ctaLabel: 'Abrir Minhas Viagens',
    targetAction: 'modal:account',
    category: 'Cupons',
    visualVariant: v(2),
    imageUrl: IMG_RIO,
    emoji: '🎁',
    priority: 79,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Carteira de Cupons',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // sem cupons de desconto (regra do dono)
  },
  {
    code: 'POP-042',
    title: 'Desconto Direto Validado no Servidor',
    description: 'O cálculo de desconto FROC10 é validado em tempo real no servidor antes do pagamento.',
    ctaLabel: 'Explorar ofertas',
    targetAction: 'section:#marketplace',
    category: 'Cupons',
    visualVariant: v(4),
    imageUrl: IMG_CHAPADA,
    emoji: '✅',
    priority: 75,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Checkout Transparente',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // sem cupons de desconto (regra do dono)
  },

  // 10. Anúncios patrocinados (POP-043 .. POP-046)
  {
    code: 'POP-043',
    title: 'Patrocinado: Atlântico Náutica Paraty',
    description: 'Operadora homologada pela Marinha e Cadastur para lanchas privativas.',
    ctaLabel: 'Ver operação náutica',
    targetAction: 'listing:expedicao-lancha-saco-do-mamangua',
    category: 'Anúncios patrocinados',
    visualVariant: v(2),
    imageUrl: IMG_PARATY,
    emoji: '⭐',
    priority: 88,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Patrocínio Oficial',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-044',
    title: 'Patrocinado: Bistrô Mirante Guanabara',
    description: 'Selo Parceiro Verificado · Reserva de varanda ao pôr do sol em Santa Teresa.',
    ctaLabel: 'Conhecer bistrô',
    targetAction: 'listing:bistro-mirante-guanabara-rio',
    category: 'Anúncios patrocinados',
    visualVariant: v(1),
    imageUrl: IMG_RIO,
    emoji: '🌟',
    priority: 85,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Vitrine Rio',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-045',
    title: 'Patrocinado: Coleção Refúgios Eco Brasil',
    description: 'Chalés arquitetônicos na Chapada dos Veadeiros com café regional incluso.',
    ctaLabel: 'Explorar refúgio',
    targetAction: 'listing:refugio-quartzito-chales-chapada',
    category: 'Anúncios patrocinados',
    visualVariant: v(0),
    imageUrl: IMG_CHAPADA,
    emoji: '🏡',
    priority: 83,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Coleção Refúgios VIP',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-046',
    title: 'Destaque sua Marca no Ecossistema Froc Rota',
    description: 'Plano Profissional ou Premium com espaços patrocinados e geração de copy com IA.',
    ctaLabel: 'Abrir Painel do Anunciante',
    targetAction: 'modal:merchant',
    category: 'Anúncios patrocinados',
    visualVariant: v(3),
    imageUrl: IMG_LENCOIS,
    emoji: '📣',
    priority: 86,
    durationMs: 6000,
    audience: 'merchants',
    campaignName: 'Froc Ads B2B',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },

  // 11. Oportunidades especiais (POP-047 .. POP-050)
  {
    code: 'POP-047',
    title: 'Plano Anunciante Básico: R$ 100 por mês',
    description: '1 anúncio no ar com mapa, fotos, calendário e pagamento pelo Mercado Pago. Renova sozinho todo mês.',
    ctaLabel: 'Começar a anunciar',
    targetAction: 'modal:merchant',
    category: 'Oportunidades especiais',
    visualVariant: v(2),
    imageUrl: IMG_PARATY,
    emoji: '🚀',
    priority: 92,
    durationMs: 6000,
    audience: 'merchants',
    campaignName: 'Plano Básico 100',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-048',
    title: 'Concierge Sob Medida Froc Rota',
    description: 'Nossa equipe organiza voos, hospedagens, passeios e transfers em proposta única.',
    ctaLabel: 'Solicitar Concierge',
    targetAction: 'section:#concierge',
    category: 'Oportunidades especiais',
    visualVariant: v(3),
    imageUrl: IMG_NORONHA,
    emoji: '🎩',
    priority: 91,
    durationMs: 6000,
    audience: 'tourists',
    campaignName: 'Concierge Luxo',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-049',
    title: 'Conecte Google Business Profile (OAuth)',
    description: 'Sincronize sua ficha oficial do Google com segurança e zero preenchimento repetido.',
    ctaLabel: 'Conectar Google Business',
    targetAction: 'modal:merchant',
    category: 'Oportunidades especiais',
    visualVariant: v(0),
    imageUrl: IMG_RIO,
    emoji: '🔗',
    priority: 81,
    durationMs: 6000,
    audience: 'merchants',
    campaignName: 'Integração GBP',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-050',
    title: 'Mercado Pago Split OAuth para Parceiros',
    description: 'Receba repasses líquidos automáticos com conciliação auditável em tempo real.',
    ctaLabel: 'Configurar recebimentos',
    targetAction: 'modal:merchant',
    category: 'Oportunidades especiais',
    visualVariant: v(4),
    imageUrl: IMG_CHAPADA,
    emoji: '💳',
    priority: 80,
    durationMs: 6000,
    audience: 'merchants',
    campaignName: 'Split Financeiro',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },

  // 12. Novidades (POP-051 .. POP-054)
  {
    code: 'POP-051',
    title: 'Experiência 2030+: Novo Visual Futurista',
    description: 'Luxury Neon Tropical Futurism com contraste nítido e navegação ultrarrápida.',
    ctaLabel: 'Explorar plataforma',
    targetAction: 'section:#destinos',
    category: 'Novidades',
    visualVariant: v(4),
    imageUrl: IMG_NORONHA,
    emoji: '⚡',
    priority: 89,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Lançamento 2030+',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-052',
    title: 'Chat Ao Vivo: Firestore + IA + Humano',
    description: 'Converse em tempo real com nossa equipe humana ou com a inteligência Froc Rota AI.',
    ctaLabel: 'Abrir Chat Ao Vivo',
    targetAction: 'modal:chat',
    category: 'Novidades',
    visualVariant: v(0),
    imageUrl: IMG_RIO,
    emoji: '💬',
    priority: 90,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'Atendimento Instantâneo',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
  {
    code: 'POP-053',
    title: 'App Froc Rota PWA — Acesso Offline',
    description: 'Instale o aplicativo direto na tela inicial do seu celular ou computador.',
    ctaLabel: 'Como instalar PWA',
    targetAction: 'modal:pwa',
    category: 'Novidades',
    visualVariant: v(1),
    imageUrl: IMG_LENCOIS,
    emoji: '📲',
    priority: 84,
    durationMs: 6000,
    audience: 'all',
    campaignName: 'PWA Mobile First',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: true,
  },
  {
    code: 'POP-054',
    title: 'Ecossistema com 200 Agentes Especializados',
    description: '12 departamentos operacionais com travas financeiras e monitoramento auditado.',
    ctaLabel: 'Conhecer Froc Rota AI',
    targetAction: 'modal:ai',
    category: 'Novidades',
    visualVariant: v(3),
    imageUrl: IMG_CHAPADA,
    emoji: '🌐',
    priority: 87,
    durationMs: 6000,
    audience: 'all',
    campaignName: '200 Agentes 2030+',
    displayRule: 'engaged_scroll',
    validFrom: '2025-01-01',
    validUntil: '2028-12-31',
    active: false, // anúncio sem oferta real ou com termo técnico (pop-ups verdadeiros v1)
  },
];

/** Pop-ups que anunciavam ofertas inexistentes (empresas de exemplo) ou termos técnicos: saem do ar no banco. */
export const POPUPS_FORA_DO_AR_V1 = [
  'POP-004', 'POP-005', 'POP-010', 'POP-011', 'POP-012', 'POP-013', 'POP-014', 'POP-021', 'POP-022', 'POP-023',
  'POP-024', 'POP-026', 'POP-027', 'POP-028', 'POP-043', 'POP-044', 'POP-045', 'POP-046', 'POP-049', 'POP-050',
  'POP-051', 'POP-052', 'POP-054',
];

/** Correção dos textos dos pop-ups já gravados no banco (roda uma vez). */
export async function migrarPopupsVerdadeirosV1(): Promise<void> {
  const markerRef = adminDb.collection('_meta').doc('popups_verdadeiros_v1');
  const marker = await markerRef.get();
  if (marker.exists && marker.data()?.completed === true) return;
  const now = new Date().toISOString();
  const fora = new Set(POPUPS_FORA_DO_AR_V1);
  const textos = new Map(
    READY_POPUP_MODELS.filter((m) => m.code === 'POP-038' || m.code === 'POP-047').map((m) => [m.code, { title: m.title, description: m.description }])
  );
  const snap = await adminDb.collection('popup_templates').get();
  const batch = adminDb.batch();
  for (const d of snap.docs) {
    const code = String((d.data() as { code?: string }).code);
    if (fora.has(code)) batch.set(d.ref, { active: false, updatedAt: now }, { merge: true });
    const novo = textos.get(code);
    if (novo) batch.set(d.ref, { ...novo, updatedAt: now }, { merge: true });
  }
  batch.set(markerRef, { completed: true, migratedAt: now }, { merge: true });
  await batch.commit();
}

export async function ensurePopupsSeeded(): Promise<void> {
  const countSnap = await adminDb.collection('popup_templates').count().get();
  if (countSnap.data().count >= READY_POPUP_MODELS.length) {
    return;
  }

  const existingSnap = await adminDb.collection('popup_templates').get();
  const existingCodes = new Set(existingSnap.docs.map((d) => String(d.data()?.code || '')));

  const now = new Date().toISOString();
  const batch = adminDb.batch();
  let inserted = 0;

  for (const model of READY_POPUP_MODELS) {
    if (existingCodes.has(model.code)) continue;
    const id = await nextSeqId('popup_templates');
    const docData: PopupTemplateDoc = {
      ...model,
      id,
      createdByEmail: 'system@frocrota.example',
      createdAt: now,
    };
    batch.set(adminDb.collection('popup_templates').doc(String(id)), docData);
    inserted += 1;
  }

  if (inserted > 0) {
    await batch.commit();
  }
}

/** Pop-ups que prometem alerta de preço (só fazem sentido com o Radar ligado). */
export const POPUPS_DO_RADAR = ['POP-006', 'POP-007'];

/**
 * A biblioteca foi gravada mais de uma vez no primeiro acesso, então o mesmo modelo existe repetido no banco.
 * Vale um por código; se qualquer cópia foi desligada no Painel, o pop-up fica desligado.
 */
export function umPorCodigo<T extends { code: string; id?: number; active?: boolean }>(lista: T[]): T[] {
  const porCodigo = new Map<string, T>();
  for (const p of [...lista].sort((a, b) => Number(a.id || 0) - Number(b.id || 0))) {
    const atual = porCodigo.get(p.code);
    if (!atual) porCodigo.set(p.code, p);
    else if (atual.active !== false && p.active === false) porCodigo.set(p.code, p);
  }
  return [...porCodigo.values()].sort((a, b) => String(a.code).localeCompare(String(b.code)));
}

export async function listActivePopups(): Promise<PopupTemplateDoc[]> {
  const today = new Date().toISOString().slice(0, 10);
  const snap = await adminDb.collection('popup_templates').get();
  const rows = umPorCodigo(snap.docs.map((d) => d.data() as PopupTemplateDoc)).filter((p) => p.active === true);

  // Pop-ups do Radar de tarifas só aparecem quando o Radar funciona de verdade (chave do Skyscanner na Vercel).
  const radarLigado = skyscannerConfigurado();
  return rows
    .filter((p) => radarLigado || !POPUPS_DO_RADAR.includes(p.code))
    .filter((p) => {
      const afterStart = !p.validFrom || p.validFrom <= today;
      const beforeEnd = !p.validUntil || p.validUntil >= today;
      return afterStart && beforeEnd;
    })
    .map((p) => ({
      ...p,
      // Texto antigo ainda gravado no banco.
      description: String(p.description || '').replace('pagamento Split seguro', 'pagamento direto na sua conta Mercado Pago'),
      imageUrl: assetParaFotoReal(p.imageUrl),
      createdByEmail: null,
    }));
}

