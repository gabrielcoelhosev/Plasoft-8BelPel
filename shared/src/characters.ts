/**
 * Jogadores da Plasoft Sinuca: a galera da empresa, em versão caricatura
 * (os mesmos bonecos do Plasoft Superkart). Todos jogam igual; só muda a aparência.
 *
 * Para adicionar alguém: inclua uma entrada nesta lista. O boneco é montado a partir
 * de `look` em client/src/caricature.ts.
 */

export type HairStyle =
  /** Liso, curtinho, com franja penteada de lado. */
  | "liso-curto"
  /** Curto meio bagunçado. */
  | "curto"
  /** Crespo baixinho (máquina), com textura de cachinhos. */
  | "crespo-baixo"
  /** Cacheado com bastante volume. */
  | "cacheado"
  /** Laterais em degradê e topete em cima. */
  | "topete-degrade"
  /** Laterais em degradê e cabelo curtinho penteado em cima (sem topete). */
  | "degrade"
  | "careca";

export type BeardStyle = "nenhuma" | "cheia" | "curta" | "cavanhaque";
export type EyeStyle = "aberto" | "sorrindo";
export type MouthStyle = "sorrisao" | "sorriso" | "neutro";
/**
 * "cueca" = sem camisa e sem calça (só de cueca samba-canção).
 * "gorila" = fantasia de gorila peluda, com o rosto à mostra e a máscara levantada na cabeça.
 */
export type OutfitStyle = "camiseta" | "camisa" | "jaqueta" | "cueca" | "gorila";

export interface CharacterLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beard: BeardStyle;
  /** Cor da barba (padrão: cor do cabelo). */
  beardColor?: string;
  eyes: EyeStyle;
  /** Cor da íris. */
  iris: string;
  /** Espessura da sobrancelha (1 = normal). */
  brows: number;
  mouth: MouthStyle;
  /** Tamanho do nariz (1 = normal). */
  nose: number;
  /** Proporções do cabeção (1 = padrão). */
  head: { w: number; h: number; d: number };
  /** Bochechas salientes (sorriso largo). */
  cheeks: boolean;
  /** Largura do corpo (1 = normal). */
  build: number;
  /** Barriga (0 = nenhuma, 1 = barrigão). */
  belly?: number;
  /** Papada. */
  doubleChin?: boolean;
  /** Calça arriada nos tornozelos (pernas de fora). */
  pantsDown?: boolean;
  outfit: {
    style: OutfitStyle;
    color: string;
    /** Segunda cor: estampa da camisa, camiseta por baixo da jaqueta, logo da camiseta. */
    detail?: string;
    /** Estampa floral na camisa. */
    floral?: boolean;
    pants: string;
  };
  /** Cor das lentes, se usa óculos escuros. */
  sunglasses?: string;
  chain?: boolean;
  neckTattoo?: boolean;
}

export interface CharacterDef {
  id: string;
  name: string;
  /** Cor do jogador (plaquinha de nome, placar, banquinho). */
  color: string;
  /** Cor de detalhe (taco e banquinho). */
  accent: string;
  /** Apelido / frase que aparece na vitrine. */
  tagline: string;
  look: CharacterLook;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: "tio-cleiton",
    tagline: "Joga de cueca, mas não perde a pose",
    name: "Tio Cleiton",
    color: "#d62828",
    accent: "#f4f4f4",
    look: {
      skin: "#f0c4a2",
      hair: "#2b1a12",
      hairStyle: "liso-curto",
      beard: "nenhuma",
      eyes: "aberto",
      iris: "#5a3b22",
      brows: 1.5,
      mouth: "sorrisao",
      nose: 1.05,
      head: { w: 1.08, h: 1.02, d: 1 },
      cheeks: true,
      build: 1.05,
      outfit: { style: "cueca", color: "#ffffff", detail: "#e63946", pants: "#3a5d8f" },
      pantsDown: true,
      belly: 0.35,
    },
  },
  {
    id: "gabriel-coelho",
    tagline: "Volta do banheiro e mata a 8",
    name: "Gabriel Coelho",
    color: "#2f7be6",
    accent: "#ffd23f",
    look: {
      skin: "#dcaa84",
      hair: "#1c1410",
      hairStyle: "curto",
      beard: "cheia",
      eyes: "aberto",
      iris: "#3b2a1c",
      brows: 1.7,
      mouth: "neutro",
      nose: 1.1,
      head: { w: 1.06, h: 1.04, d: 1 },
      cheeks: false,
      build: 1.2,
      outfit: { style: "jaqueta", color: "#1f2a44", detail: "#151515", pants: "#22252b" },
      pantsDown: true,
    },
  },
  {
    id: "zelazowki",
    tagline: "X-Zela: barriga na tabela",
    name: "Zelazowki",
    color: "#2a9d3f",
    accent: "#111111",
    look: {
      skin: "#efc6ad",
      hair: "#5b4331",
      hairStyle: "cacheado",
      beard: "nenhuma",
      eyes: "aberto",
      iris: "#2a1d14",
      brows: 1.3,
      mouth: "neutro",
      nose: 1.3,
      head: { w: 1.12, h: 1.08, d: 1.04 },
      cheeks: true,
      build: 1.55,
      belly: 1,
      doubleChin: true,
      outfit: { style: "camiseta", color: "#3d4752", pants: "#2b2f36" },
    },
  },
  {
    id: "frantchelle",
    tagline: "Gorilão da tacada forte",
    name: "Frantchelle",
    color: "#7b2cbf",
    accent: "#ffb703",
    look: {
      skin: "#a8704c",
      hair: "#141010",
      hairStyle: "crespo-baixo",
      beard: "curta",
      eyes: "sorrindo",
      iris: "#1d140e",
      brows: 1.1,
      mouth: "sorrisao",
      nose: 1.1,
      head: { w: 1, h: 1.06, d: 1 },
      cheeks: true,
      // Apelido "gorilão": alto e peludo → fantasia de gorila
      build: 1.3,
      outfit: { style: "gorila", color: "#2a2a2e", detail: "#6b6b72", pants: "#2a2a2e" },
    },
  },
  {
    id: "luiz-felipe",
    tagline: "Malandro do efeito",
    name: "Luiz Felipe",
    color: "#a4133c",
    accent: "#d9d9d9",
    look: {
      skin: "#ddb08f",
      hair: "#1b1411",
      hairStyle: "topete-degrade",
      beard: "cavanhaque",
      eyes: "aberto",
      iris: "#2a1d14",
      brows: 1,
      mouth: "neutro",
      nose: 1,
      head: { w: 0.94, h: 1.08, d: 0.98 },
      cheeks: false,
      build: 0.9,
      outfit: { style: "camisa", color: "#6b1730", detail: "#3a0a18", floral: true, pants: "#c9c2b2" },
      sunglasses: "#d0102b",
      chain: true,
      neckTattoo: true,
    },
  },
  {
    id: "jose",
    tagline: "Milho verde e bola na caçapa",
    name: "José",
    color: "#d49a00",
    accent: "#3f8f2f",
    look: {
      skin: "#e0b48e",
      hair: "#16110e",
      hairStyle: "degrade",
      // Barba rala (cavanhaque e bigode por fazer): mais clara que o cabelo
      beard: "curta",
      beardColor: "#5a4636",
      eyes: "aberto",
      iris: "#3a2516",
      brows: 1.2,
      mouth: "neutro",
      nose: 1.05,
      head: { w: 0.98, h: 1.06, d: 1 },
      cheeks: false,
      build: 1,
      // Camisa polo preta
      outfit: { style: "camisa", color: "#151515", detail: "#0c0c0c", pants: "#2b2f36" },
    },
  },
  {
    id: "felipao",
    tagline: "Bate mais que o carro dele",
    name: "Felipão",
    color: "#5b6b3a",
    accent: "#b8bcc2",
    look: {
      skin: "#e8bf9c",
      hair: "#1a1310",
      hairStyle: "degrade",
      beard: "cavanhaque",
      eyes: "aberto",
      iris: "#3a2516",
      brows: 1.3,
      mouth: "neutro",
      nose: 1.05,
      head: { w: 0.96, h: 1.08, d: 1 },
      cheeks: false,
      build: 1.05,
      // Camiseta verde-oliva com logo branquinho e bermuda preta
      outfit: { style: "camiseta", color: "#56653a", detail: "#f2f2f2", pants: "#1a1a1a" },
      // Óculos espelhados azuis
      sunglasses: "#1e6fd9",
    },
  },
  {
    id: "mateus",
    tagline: "Assopra aqui antes de tacar",
    name: "Mateus",
    color: "#1d8fb3",
    accent: "#f2c230",
    look: {
      skin: "#d9a582",
      hair: "#141010",
      hairStyle: "degrade",
      // Barba cheia baixinha no queixo, bigode e cavanhaque
      beard: "curta",
      beardColor: "#0e0b09",
      eyes: "aberto",
      iris: "#3a2516",
      brows: 1.6,
      mouth: "neutro",
      nose: 1.15,
      head: { w: 1.06, h: 1.04, d: 1.02 },
      cheeks: true,
      build: 1.15,
      // Camiseta preta lisa
      outfit: { style: "camiseta", color: "#141414", pants: "#2b3445" },
    },
  },
];

export function getCharacter(id: string): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
