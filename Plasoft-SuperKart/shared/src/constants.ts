/** Porta única do jogo: o servidor Colyseus (WebSocket) e o site já compilado. */
export const SERVER_PORT = 2567;

/** Número de voltas padrão da corrida (o anfitrião escolhe no lobby). */
export const LAPS = 3;
export const MIN_LAPS = 1;
export const MAX_LAPS = 10;
/** Máximo de karts numa corrida (jogadores + bots). */
export const MAX_RACERS = 8;
/** Dificuldade dos bots (o anfitrião escolhe no lobby). */
export type Difficulty = "normal" | "dificil" | "insano";
export const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "dificil", label: "Difícil" },
  { id: "insano", label: "Insano" },
];
export const DEFAULT_DIFFICULTY: Difficulty = "dificil";

/** Bots padrão para completar a corrida. */
export const DEFAULT_RACERS = 6;

/** Frequência da simulação no servidor (Hz). */
export const SIM_RATE = 60;
/** Frequência de envio de snapshots para os clientes (Hz). */
export const SNAPSHOT_RATE = 30;

/** Duração da contagem regressiva (s). */
export const COUNTDOWN_SECONDS = 3;
/** Tempo extra depois que o primeiro humano termina (s). */
export const FINISH_GRACE_SECONDS = 25;
/** Tempo na tela de resultados antes de voltar ao lobby (s). */
export const RESULTS_SECONDS = 12;

/** Conversão de unidades/s para km/h exibido no HUD. */
export const SPEED_TO_KMH = 3.6;
