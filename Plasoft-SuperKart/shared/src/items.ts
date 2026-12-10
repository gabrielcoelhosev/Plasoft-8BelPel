/**
 * Itens das caixas "?".
 * - Bola de papel: vai para FRENTE por padrão; olhando para trás (Q) ao usar, vai para TRÁS.
 * - Casca de banana: sempre cai ATRÁS do kart (não precisa olhar para trás).
 * - Café: turbo instantâneo; no turbo você arremessa quem estiver na frente.
 *   Não protege de itens: ser atingido corta o turbo.
 * - Narguilé: cortina de fumaça em todo mundo que está À FRENTE de quem usou.
 * - Cartão do Trello: task teleguiada que persegue o kart mais próximo à frente.
 * - Camisinha: escudo. O piloto fica "vestido" com ela e o próximo item (bola, banana ou
 *   task) que acertaria o kart estoura nela em vez de fazer rodar.
 */
export type ItemType = "bola" | "banana" | "cafe" | "narguile" | "trello" | "camisinha";

export interface ItemDef {
  id: ItemType;
  name: string;
  /** Emoji de reserva (o HUD usa os ícones desenhados em client/src/itemIcons.ts). */
  icon: string;
  throwable: boolean;
}

export const ITEMS: Record<ItemType, ItemDef> = {
  bola: { id: "bola", name: "Bola de papel", icon: "📄", throwable: true },
  banana: { id: "banana", name: "Casca de banana", icon: "🍌", throwable: false },
  cafe: { id: "cafe", name: "Café (turbo)", icon: "☕", throwable: false },
  narguile: { id: "narguile", name: "Narguilé (fumaça)", icon: "💨", throwable: false },
  trello: { id: "trello", name: "Cartão do Trello (teleguiado)", icon: "📋", throwable: false },
  camisinha: { id: "camisinha", name: "Camisinha (escudo)", icon: "🎈", throwable: false },
};

export const ITEM_TUNING = {
  /** Velocidade da bola de papel. */
  ballSpeed: 55,
  /** Vida útil da bola de papel (s). */
  ballLifetime: 4,
  /** Quanto tempo a banana fica na pista (s). */
  bananaLifetime: 40,
  /** Distância atrás do kart quando jogada para trás. */
  bananaDropBack: 3,
  /** Tempo rodando quando atingido (s). */
  hitSpin: 1.2,
  /** Duração do turbo do café (s). */
  boostTime: 2.6,
  /** Raio de colisão de cada objeto na pista (do tamanho do desenho). */
  objectRadius: { bola: 0.75, banana: 0.8, trello: 0.95 } as Record<"bola" | "banana" | "trello", number>,
  /** Distância do centro do kart onde o item nasce (fora da caixa do kart). */
  spawnOffset: 3.0,
  /** Tempo para a caixa de item reaparecer (s). */
  boxRespawn: 3,
  /** Tempo de sorteio do item no HUD (s). */
  rouletteTime: 1.2,
  /** Quanto tempo dura a fumaça do narguilé em quem foi atingido (s). */
  smokeTime: 5.5,
  /** Velocidade do cartão do Trello (um pouco mais rápido que o turbo). */
  trelloSpeed: 50,
  /** Vida útil do cartão (s). */
  trelloLifetime: 9,
  /** A partir desta distância do alvo, o cartão para de seguir a pista e mira direto. */
  trelloLockDistance: 10,
  /** Quanto tempo a camisinha protege se nada acertar (s). Bloqueia um item só. */
  shieldTime: 12,
};

/**
 * Sorteia um item. Quem está mais atrás tem mais chance de turbo, cartão e narguilé.
 * O líder nunca recebe narguilé nem cartão (não tem ninguém na frente dele).
 */
export function rollItem(position: number, racers: number): ItemType {
  const behind = racers <= 1 ? 0 : (position - 1) / (racers - 1); // 0 = líder, 1 = último
  const table: [ItemType, number][] = [
    ["cafe", 0.15 + 0.45 * behind],
    ["narguile", position > 1 ? 0.02 + 0.06 * behind : 0],
    ["trello", position > 1 ? 0.06 + 0.14 * behind : 0],
    ["bola", 0.33],
    ["banana", Math.max(0.03, 0.52 - 0.5 * behind)],
    ["camisinha", 0.12],
  ];
  const total = table.reduce((t, [, p]) => t + p, 0);
  let r = Math.random() * total;
  for (const [item, p] of table) {
    if ((r -= p) < 0) return item;
  }
  return "bola";
}
