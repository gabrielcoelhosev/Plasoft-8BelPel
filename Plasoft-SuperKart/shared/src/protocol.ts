/** Mensagens trocadas entre cliente e servidor (JSON simples via Colyseus). */
import type { InputState } from "./physics.js";
import type { ItemType } from "./items.js";
import type { Difficulty } from "./constants.js";

export type Phase = "lobby" | "countdown" | "racing" | "results";

export interface JoinOptions {
  name: string;
  character: string;
}

/** Cliente → servidor */
export interface ClientMessages {
  input: InputState;
  /** Usar item. `backward` = jogador olhando para trás (Q). */
  useItem: { backward: boolean };
  /** Só o anfitrião: começar a corrida. */
  start: { racers: number };
  /** Só o anfitrião, no lobby: número de voltas da próxima corrida. */
  setLaps: { laps: number };
  /** Só o anfitrião, no lobby: dificuldade dos bots. */
  setDifficulty: { difficulty: Difficulty };
  /** Só o anfitrião, no lobby: pista da próxima corrida (id de TRACKS). */
  setTrack: { track: string };
  /** Só o anfitrião: voltar ao lobby. */
  backToLobby: undefined;
  /** Trocar personagem no lobby. */
  setCharacter: { character: string };
  ping: number;
}

export interface KartSnap {
  id: string;
  name: string;
  character: string;
  bot: boolean;
  x: number;
  z: number;
  /** Altura do asfalto embaixo do kart (ponte). */
  y: number;
  heading: number;
  speed: number;
  spin: number;
  boost: number;
  lap: number;
  /** Colocação atual (1 = primeiro). */
  place: number;
  item: ItemType | null;
  /** Sorteio do item em andamento (s restantes). */
  rolling: number;
  lookBack: boolean;
  /** Empurrão das batidas (para a predição do próprio kart). */
  pushX: number;
  pushZ: number;
  /** Deslize lateral na curva (para a predição do próprio kart). */
  slip: number;
  /** Está acelerando (kart parado sem acelerar fica "plantado"). */
  drive: boolean;
  /** Fumaça do narguilé na cara (s restantes). */
  smoke: number;
  /** Camisinha (escudo) vestida (s restantes; 0 = sem escudo). */
  shield: number;
  finished: boolean;
  finishTime: number;
}

export interface ObjectSnap {
  id: number;
  type: "bola" | "banana" | "trello";
  x: number;
  /** Altura do asfalto embaixo do item (ponte). */
  y: number;
  z: number;
  /** Cartão do Trello: em quem ele está mirando. */
  target?: string;
}

export interface PlayerInfo {
  id: string;
  name: string;
  character: string;
  host: boolean;
  /** Está na corrida atual (false = entrou no meio e está assistindo). */
  racing: boolean;
}

export interface Snapshot {
  phase: Phase;
  /** Segundos restantes da contagem / dos resultados. */
  timer: number;
  raceTime: number;
  /** Voltas da corrida atual (no lobby: da próxima corrida). */
  laps: number;
  /** Dificuldade dos bots. */
  difficulty: Difficulty;
  /** Pista atual (id de TRACKS). */
  track: string;
  players: PlayerInfo[];
  karts: KartSnap[];
  objects: ObjectSnap[];
  /** Caixas de item ativas (mesma ordem de itemBoxPositions). */
  boxes: boolean[];
}

/** Evento pontual (efeitos/sons no cliente). */
export interface GameEvent {
  /** "block": a camisinha de `kartId` segurou um item (`item`). */
  type: "hit" | "block" | "pickup" | "use" | "lap" | "finish" | "smoke" | "bump";
  kartId: string;
  item?: ItemType;
  /** "smoke": quem soltou a fumaça. "bump": em quem bateu. "hit"/"block": dono do item. */
  byId?: string;
  /** "use" do narguilé: quantos foram atingidos. "bump": força da batida. */
  count?: number;
  /** "use" do cartão do Trello: o alvo. */
  targetId?: string;
}
