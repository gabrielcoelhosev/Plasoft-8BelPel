/** Mensagens trocadas entre cliente e servidor (JSON simples via Colyseus). */
import type { AimGuide, Difficulty, GameMode } from "./constants.js";
import type { Group } from "./table.js";

export type Phase = "lobby" | "playing" | "results";

export interface JoinOptions {
  name: string;
  character: string;
}

export interface AimMsg {
  angle: number;
  power: number;
  spinX: number;
  spinY: number;
}

/** Cliente → servidor */
export interface ClientMessages {
  /** Mira ao vivo (para os outros verem o taco). */
  aim: AimMsg;
  /** Tacada. */
  shoot: AimMsg;
  /** Bola na mão: mover a branca (`final` = confirmar o lugar). */
  placeCue: { x: number; z: number; final: boolean };
  /** Só o anfitrião: começar a partida. */
  start: undefined;
  setDifficulty: { difficulty: Difficulty };
  setAimGuide: { guide: AimGuide };
  /** Só o anfitrião: modo da sala. */
  setMode: { mode: GameMode };
  /** Escolher o time (modo times). */
  setTeam: { team: 0 | 1 };
  /** Só o anfitrião: voltar ao lobby. */
  backToLobby: undefined;
  /** Desistir da partida (quem está jogando). */
  concede: undefined;
  /** Trocar personagem no lobby. */
  setCharacter: { character: string };
  ping: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  character: string;
  host: boolean;
  /** Posição na fila (0 e 1 jogam a próxima). */
  queue: number;
  /** Está jogando a partida atual. */
  playing: boolean;
  /** Vitórias seguidas na mesa ("rei da mesa"). */
  streak: number;
  wins: number;
  /** Time escolhido (modo times). */
  team: 0 | 1;
}

export interface MemberSnap {
  id: string;
  name: string;
  character: string;
  bot: boolean;
}

/** Um lado da mesa. id/name/character/bot = quem está tacando agora por esse lado. */
export interface SeatSnap {
  /** Nome do time ("" no modo fila). */
  label: string;
  members: MemberSnap[];
  id: string;
  name: string;
  character: string;
  bot: boolean;
  group: Group | null;
  streak: number;
}

export type MatchState = "intro" | "aiming" | "rolling" | "over";

export interface MatchSnap {
  seats: [SeatSnap, SeatSnap];
  turn: 0 | 1;
  state: MatchState;
  /** Quem joga tem bola na mão. */
  ballInHand: boolean;
  /** Bola na mão só atrás da linha (saída). */
  kitchen: boolean;
  breakShot: boolean;
  /** Tempo restante da tacada (s). */
  clock: number;
  /** Mira ao vivo de quem joga. */
  aim: AimMsg;
  /** Fim: quem ganhou e por quê. */
  winner: 0 | 1 | null;
  reason: string;
  shots: number;
}

/** Bola: [número, x, z, na mesa (1/0)]. */
export type BallSnap = [number, number, number, number];

/** Som de choque: tipo (b = bola, r = tabela, p = caçapa, c = taco), força, x, z. */
export type SoundSnap = ["b" | "r" | "p" | "c", number, number, number];

export interface Snapshot {
  phase: Phase;
  /** Segundos restantes dos resultados. */
  timer: number;
  difficulty: Difficulty;
  aimGuide: AimGuide;
  mode: GameMode;
  players: PlayerInfo[];
  match: MatchSnap | null;
  balls: BallSnap[];
  sounds: SoundSnap[];
}

/** Evento pontual (aviso na tela e no histórico). */
export interface GameEvent {
  type: "shot" | "foul" | "turn" | "group" | "win" | "respot" | "info" | "streak";
  text: string;
  /** Quem fez (para destacar no histórico). */
  playerId?: string;
}
