/**
 * Regras da bola 8 (versão de boteco, sem cantar caçapa):
 * - Mesa aberta até alguém caçapar depois da saída: o grupo da primeira bola caçapada é dele.
 * - Continua jogando quem caçapa bola do próprio grupo sem fazer falta.
 * - Falta: branca caçapada, não acertar nada, ou acertar primeiro bola do outro grupo (ou a 8 fora
 *   de hora). Falta = vez do outro, com a branca de volta na marca (sinuca BR: sem bola na mão),
 *   e cai de brinde a bola de número menor do oponente (se ele já tem grupo).
 * - A 8: ganha quem caçapa a 8 depois de limpar o grupo, sem falta. Caçapou antes da hora,
 *   ou com falta, perde. Na saída, a 8 volta para a marca.
 */
import type { ShotLog, TableState } from "./physics.js";
import { ballsOfGroup, groupOf, type Group } from "./table.js";

export interface RulesState {
  /** Grupo de cada jogador (null = mesa aberta). */
  groups: [Group | null, Group | null];
  turn: 0 | 1;
  breakShot: boolean;
}

export interface ShotOutcome {
  /** Motivo da falta (null = sem falta). */
  foul: string | null;
  /** Quem ganhou a partida com esta tacada. */
  win: 0 | 1 | null;
  winReason?: string;
  /** O mesmo jogador continua. */
  keepTurn: boolean;
  /** Falta: a branca volta para a marca de saída. */
  respotCue: boolean;
  /** Falta: bola do oponente (a de número menor) que sai da mesa de brinde. */
  penaltyBall: number | null;
  /** A 8 caiu na saída e volta para a marca. */
  respot8: boolean;
  /** Grupo que o jogador da vez ganhou nesta tacada. */
  assignGroup: Group | null;
  /** Bolas do próprio grupo caçapadas nesta tacada. */
  pottedOwn: number[];
}

/** O jogador já limpou o grupo dele (está "na 8")? Avalia o estado ANTES da tacada. */
export function isOnEight(state: TableState, group: Group | null, pocketedThisShot: number[] = []) {
  if (!group) return false;
  return ballsOfGroup(group).every((n) => !state.balls[n].on && !pocketedThisShot.includes(n));
}

/** Bola que o jogador precisa acertar primeiro (para a mira e para o bot). null = qualquer uma (menos a 8). */
export function legalTargets(state: TableState, group: Group | null): number[] {
  if (!group) return state.balls.filter((b) => b.on && b.n !== 0 && b.n !== 8).map((b) => b.n);
  const own = ballsOfGroup(group).filter((n) => state.balls[n].on);
  return own.length ? own : [8];
}

/** Sinuca BR: na falta, cai a bola de número menor do grupo do oponente (null = mesa aberta ou só falta a 8). */
export function penaltyBallFor(state: TableState, opponentGroup: Group | null): number | null {
  if (!opponentGroup) return null;
  return ballsOfGroup(opponentGroup).find((n) => state.balls[n].on) ?? null;
}

export function evaluateShot(rs: RulesState, after: TableState, log: ShotLog): ShotOutcome {
  const me = rs.turn;
  const other = (1 - me) as 0 | 1;
  const g = rs.groups[me];
  const pocketed = log.pocketed;
  const scratch = pocketed.includes(0);
  const eight = pocketed.includes(8);
  const onEight = isOnEight(after, g, pocketed);

  let foul: string | null = null;
  if (scratch) foul = "branca caçapada";
  else if (log.firstHit < 0) foul = "não acertou nenhuma bola";
  else if (!rs.breakShot) {
    if (g === null) {
      if (log.firstHit === 8) foul = "acertou a 8 primeiro";
    } else if (onEight) {
      if (log.firstHit !== 8) foul = "tinha que acertar a 8 primeiro";
    } else if (log.firstHit === 8) {
      foul = "acertou a 8 primeiro";
    } else if (groupOf(log.firstHit) !== g) {
      foul = g === "lisas" ? "acertou uma listrada primeiro" : "acertou uma lisa primeiro";
    }
  }

  const base: ShotOutcome = { foul, win: null, keepTurn: false, respotCue: !!foul, penaltyBall: foul ? penaltyBallFor(after, rs.groups[other]) : null, respot8: false, assignGroup: null, pottedOwn: [] };

  if (eight) {
    if (rs.breakShot) {
      base.respot8 = true;
    } else if (onEight && !foul) {
      return { ...base, win: me, winReason: "matou a bola 8" };
    } else {
      return { ...base, win: other, winReason: onEight ? `matou a 8 com falta (${foul})` : "matou a 8 antes da hora" };
    }
  }

  let myGroup = g;
  if (g === null && !rs.breakShot && !foul) {
    const first = pocketed.find((n) => groupOf(n) !== null);
    if (first !== undefined) {
      base.assignGroup = groupOf(first);
      myGroup = base.assignGroup;
    }
  }
  base.pottedOwn = pocketed.filter((n) => n !== 0 && n !== 8 && (myGroup ? groupOf(n) === myGroup : true));
  base.keepTurn = !foul && (rs.breakShot ? pocketed.some((n) => n !== 0) : base.pottedOwn.length > 0);
  return base;
}
