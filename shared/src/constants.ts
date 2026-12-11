/** Porta única do jogo: o servidor Colyseus (WebSocket) e o site já compilado. */
export const SERVER_PORT = 2567;

/** Máximo de pessoas na sala (2 jogam, o resto espera a vez assistindo). */
export const MAX_PLAYERS = 12;

/** Dificuldade dos bots (o anfitrião escolhe no lobby). */
export type Difficulty = "normal" | "dificil" | "insano";
export const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "dificil", label: "Difícil" },
  { id: "insano", label: "Insano" },
];
export const DEFAULT_DIFFICULTY: Difficulty = "dificil";

/** Linha de mira: completa (mostra o caminho das bolas), curta, ou sem mira nenhuma. */
export type AimGuide = "completa" | "curta" | "sem";
export const AIM_GUIDES: { id: AimGuide; label: string }[] = [
  { id: "completa", label: "Com mira (completa)" },
  { id: "curta", label: "Mira curta" },
  { id: "sem", label: "Sem mira (raiz)" },
];
export const DEFAULT_AIM_GUIDE: AimGuide = "completa";

/** Frequência da simulação no servidor (Hz). */
export const SIM_RATE = 60;
/** Subpassos da física das bolas em cada passo da simulação. */
export const PHYSICS_SUBSTEPS = 12;
/** Frequência de envio de snapshots para os clientes (Hz). */
export const SNAPSHOT_RATE = 30;

/** Tempo para dar a tacada (s). Estourou: falta, vez do outro com a branca na marca. */
export const SHOT_CLOCK = 60;
/** Tempo na tela de resultados antes de voltar ao lobby (s). */
export const RESULTS_SECONDS = 12;
/** Pequena pausa antes da primeira tacada da partida (s). */
export const INTRO_SECONDS = 2.5;

/** Modo da sala: fila ("quem ganha fica", 1×1) ou times (cada um escolhe o lado; pode 2×1, 3×2…). */
export type GameMode = "fila" | "times";
export const GAME_MODES: { id: GameMode; label: string }[] = [
  { id: "fila", label: "Rei da mesa (1×1, fila)" },
  { id: "times", label: "Times (cada um escolhe o lado)" },
];
export const DEFAULT_GAME_MODE: GameMode = "fila";
export const TEAM_NAMES = ["Time A", "Time B"] as const;
export const TEAM_COLORS = ["#2f7be6", "#e82028"] as const;
