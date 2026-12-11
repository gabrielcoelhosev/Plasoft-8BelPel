import { Room, type Client } from "@colyseus/core";
import {
  AIM_GUIDES,
  applyShot,
  canPlaceCue,
  CHARACTERS,
  clampCuePlacement,
  DEFAULT_AIM_GUIDE,
  DEFAULT_GAME_MODE,
  GAME_MODES,
  TEAM_NAMES,
  type GameMode,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  emptyState,
  evaluateShot,
  penaltyBallFor,
  FOOT_SPOT,
  getCharacter,
  GROUP_LABEL,
  HEAD_SPOT,
  INTRO_SECONDS,
  isMoving,
  MAX_PLAYERS,
  newShotLog,
  PHYSICS_SUBSTEPS,
  rackPositions,
  RESULTS_SECONDS,
  SHOT_CLOCK,
  SIM_RATE,
  SNAPSHOT_RATE,
  spotBall,
  stepTable,
  type AimGuide,
  type AimMsg,
  type BallSnap,
  type Difficulty,
  type GameEvent,
  type Group,
  type JoinOptions,
  type MatchSnap,
  type MatchState,
  type Phase,
  type PhysEvent,
  type PlayerInfo,
  type ShotLog,
  type Snapshot,
  type SoundSnap,
  type TableState,
} from "@plasoft/shared";
import { planShot, type BotPlan } from "./bot.js";

interface Player {
  id: string;
  name: string;
  character: string;
  host: boolean;
  joinOrder: number;
  streak: number;
  wins: number;
  team: 0 | 1;
}

interface Member {
  id: string;
  name: string;
  character: string;
  bot: boolean;
}

/** Um lado da mesa (um jogador ou um time). id/name/character/bot = quem taca agora. */
interface Seat extends Member {
  label: string;
  members: Member[];
  cur: number;
  /** Já pegou a mesa alguma vez (a primeira vez taca o primeiro do time). */
  started: boolean;
  group: Group | null;
}

function makeSeat(members: Member[], label: string): Seat {
  return { ...members[0], label, members, cur: 0, started: false, group: null };
}

/** Passa a vez para o próximo do time. */
function rotate(seat: Seat) {
  if (!seat.started) {
    seat.started = true;
    return;
  }
  if (seat.members.length < 2) return;
  seat.cur = (seat.cur + 1) % seat.members.length;
  Object.assign(seat, seat.members[seat.cur]);
}

/** Nome do lado (time ou jogador). */
function sideName(seat: Seat) {
  return seat.label || seat.name;
}

interface BotTurn {
  plan: BotPlan | null;
  /** Tempo desde o começo da vez. */
  t: number;
  think: number;
  startAngle: number;
  startPlace?: { x: number; z: number };
}

interface Match {
  seats: [Seat, Seat];
  turn: 0 | 1;
  state: MatchState;
  ballInHand: boolean;
  kitchen: boolean;
  breakShot: boolean;
  clock: number;
  aim: AimMsg;
  winner: 0 | 1 | null;
  reason: string;
  shots: number;
  log: ShotLog;
  intro: number;
  bot: BotTurn | null;
}

let joinCounter = 0;

const finite = (v: unknown, def = 0) => (typeof v === "number" && Number.isFinite(v) ? v : def);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function sanitizeAim(m: Partial<AimMsg> | undefined, prev: AimMsg): AimMsg {
  return {
    angle: finite(m?.angle, prev.angle),
    power: clamp(finite(m?.power, 0), 0, 1),
    spinX: clamp(finite(m?.spinX, 0), -1, 1),
    spinY: clamp(finite(m?.spinY, 0), -1, 1),
  };
}

export class PoolRoom extends Room {
  maxClients = MAX_PLAYERS;
  maxMessagesPerSecond = 120;

  private players = new Map<string, Player>();
  /** Fila da mesa: quem ganha fica, quem perde vai pro fim. */
  private queue: string[] = [];
  private phase: Phase = "lobby";
  private timer = 0;
  private table: TableState = emptyState();
  private match: Match | null = null;
  private difficulty: Difficulty = DEFAULT_DIFFICULTY;
  private aimGuide: AimGuide = DEFAULT_AIM_GUIDE;
  private mode: GameMode = DEFAULT_GAME_MODE;
  private sounds: SoundSnap[] = [];
  private snapshotAccumulator = 0;
  /** Bot que ganhou a última partida continua na mesa ("o bot é o rei"). */
  private botKing: { character: string; streak: number } | null = null;

  onCreate() {
    this.rackTable();

    this.onMessage("aim", (client, msg: AimMsg) => {
      const m = this.match;
      if (!m || m.state !== "aiming" || !this.isShooter(client.sessionId)) return;
      m.aim = sanitizeAim(msg, m.aim);
    });

    this.onMessage("placeCue", (client, msg: { x?: number; z?: number }) => {
      const m = this.match;
      if (!m || m.state !== "aiming" || !m.ballInHand || !this.isShooter(client.sessionId)) return;
      const x = finite(msg?.x, NaN);
      const z = finite(msg?.z, NaN);
      if (!canPlaceCue(this.table, x, z, m.kitchen)) return;
      Object.assign(this.table.balls[0], { x, z, on: true, vx: 0, vz: 0 });
    });

    this.onMessage("shoot", (client, msg: AimMsg) => {
      const m = this.match;
      if (!m || m.state !== "aiming" || !this.isShooter(client.sessionId)) return;
      this.shoot(sanitizeAim(msg, m.aim));
    });

    this.onMessage("concede", (client) => {
      const m = this.match;
      if (!m || m.state === "over") return;
      const seat = m.seats.findIndex((s) => s.members.some((x) => !x.bot && x.id === client.sessionId));
      if (seat < 0) return;
      this.emit({ type: "info", text: `${this.players.get(client.sessionId)?.name ?? "Alguém"} desistiu: ${sideName(m.seats[seat])} entrega a partida.`, playerId: client.sessionId });
      this.finishMatch((1 - seat) as 0 | 1, "o adversário desistiu");
    });

    this.onMessage("setCharacter", (client, msg: { character?: string }) => {
      const p = this.players.get(client.sessionId);
      if (p && this.phase === "lobby" && msg?.character) p.character = getCharacter(msg.character).id;
    });

    this.onMessage("start", (client) => {
      const p = this.players.get(client.sessionId);
      if (!p?.host || this.phase !== "lobby") return;
      this.startMatch();
    });

    this.onMessage("setDifficulty", (client, msg: { difficulty?: string }) => {
      const p = this.players.get(client.sessionId);
      const d = DIFFICULTIES.find((x) => x.id === msg?.difficulty);
      if (p?.host && this.phase === "lobby" && d) this.difficulty = d.id;
    });

    this.onMessage("setAimGuide", (client, msg: { guide?: string }) => {
      const p = this.players.get(client.sessionId);
      const g = AIM_GUIDES.find((x) => x.id === msg?.guide);
      if (p?.host && g) this.aimGuide = g.id;
    });

    this.onMessage("setMode", (client, msg: { mode?: string }) => {
      const p = this.players.get(client.sessionId);
      const g = GAME_MODES.find((x) => x.id === msg?.mode);
      if (p?.host && this.phase === "lobby" && g) this.mode = g.id;
    });

    this.onMessage("setTeam", (client, msg: { team?: number }) => {
      const p = this.players.get(client.sessionId);
      if (p && this.phase === "lobby" && (msg?.team === 0 || msg?.team === 1)) p.team = msg.team;
    });

    this.onMessage("backToLobby", (client) => {
      const p = this.players.get(client.sessionId);
      if (p?.host && this.phase !== "lobby") this.toLobby();
    });

    this.onMessage("ping", (client, t: number) => client.send("pong", t));

    this.setSimulationInterval((ms) => {
      try {
        this.tick(Math.min(0.1, ms / 1000));
      } catch (err) {
        // Um erro numa partida não pode derrubar o servidor de todo mundo
        console.error("[sala] erro na simulação, voltando ao lobby:", err);
        this.toLobby();
      }
    }, 1000 / SIM_RATE);
  }

  onJoin(client: Client, options: JoinOptions) {
    const name = String(options?.name ?? "").trim().slice(0, 18) || "Jogador";
    const player: Player = {
      id: client.sessionId,
      name,
      character: getCharacter(String(options?.character ?? "")).id,
      host: this.players.size === 0,
      joinOrder: joinCounter++,
      streak: 0,
      wins: 0,
      // Entra no time com menos gente
      team: [...this.players.values()].filter((p) => p.team === 0).length <= [...this.players.values()].filter((p) => p.team === 1).length ? 0 : 1,
    };
    this.players.set(client.sessionId, player);
    this.queue.push(client.sessionId);
    console.log(`[sala] ${name} entrou (${this.players.size} jogador(es))`);
  }

  onLeave(client: Client) {
    const p = this.players.get(client.sessionId);
    this.players.delete(client.sessionId);
    this.queue = this.queue.filter((id) => id !== client.sessionId);
    if (p?.host) {
      const next = [...this.players.values()].sort((a, b) => a.joinOrder - b.joinOrder)[0];
      if (next) next.host = true;
    }
    const m = this.match;
    if (m && m.state !== "over") {
      const seat = m.seats.findIndex((s) => s.members.some((x) => !x.bot && x.id === client.sessionId));
      if (seat >= 0) {
        const mine = m.seats[seat];
        const wasShooting = mine.id === client.sessionId;
        mine.members = mine.members.filter((x) => x.id !== client.sessionId);
        const other = m.seats[1 - seat];
        const otherHumans = other.members.some((x) => !x.bot && this.players.has(x.id));
        if (mine.members.length) {
          // O time continua com quem sobrou
          mine.cur = mine.cur % mine.members.length;
          Object.assign(mine, mine.members[mine.cur]);
          if (wasShooting && m.state === "aiming" && m.turn === seat) this.beginTurn();
        } else if (otherHumans) {
          this.emit({ type: "info", text: `${p?.name ?? "Alguém"} saiu da sala: vitória de ${sideName(other)} por W.O.` });
          this.finishMatch((1 - seat) as 0 | 1, "W.O. (o adversário saiu)");
        } else {
          this.toLobby();
        }
      }
    }
    if (!this.players.size) this.toLobby();
    console.log(`[sala] ${p?.name ?? client.sessionId} saiu (${this.players.size} jogador(es))`);
  }

  // ---------------------------------------------------------------- partida

  private rackTable() {
    this.table = emptyState();
    for (const r of rackPositions()) Object.assign(this.table.balls[r.n], { x: r.x, z: r.z, on: true });
    Object.assign(this.table.balls[0], { x: HEAD_SPOT.x, z: HEAD_SPOT.z, on: true });
  }

  /** Sinuca BR: em falta a branca volta para a marca de saída (ou o mais perto livre). */
  private respotCue() {
    const p = clampCuePlacement(this.table, HEAD_SPOT.x, HEAD_SPOT.z, false);
    Object.assign(this.table.balls[0], { x: p.x, z: p.z, on: true, vx: 0, vz: 0 });
  }

  /** Sinuca BR: falta dá de brinde a bola de número menor do oponente. */
  private dropPenaltyBall(n: number, to: Seat) {
    Object.assign(this.table.balls[n], { on: false, vx: 0, vz: 0 });
    this.emit({ type: "shot", text: `Falta: a ${n} de ${sideName(to)} cai de brinde.` });
  }

  private member(id: string): Member {
    const p = this.players.get(id)!;
    return { id, name: p.name, character: p.character, bot: false };
  }

  private botMember(avoid: string[], character?: string): Member {
    let id = character;
    if (!id) {
      const free = CHARACTERS.filter((c) => !avoid.includes(c.id));
      id = (free.length ? free : CHARACTERS)[Math.floor(Math.random() * (free.length || CHARACTERS.length))].id;
    }
    const c = getCharacter(id);
    return { id: "bot", name: `${c.name} (bot)`, character: c.id, bot: true };
  }

  private startMatch() {
    const humans = this.queue.filter((id) => this.players.has(id));
    if (!humans.length) return;
    let seats: [Seat, Seat];
    const used = humans.map((id) => this.players.get(id)!.character);
    if (this.mode === "times") {
      this.botKing = null;
      const teams: Member[][] = [[], []];
      for (const id of humans) teams[this.players.get(id)!.team].push(this.member(id));
      for (const t of teams) if (!t.length) t.push(this.botMember(used));
      seats = [makeSeat(teams[0], TEAM_NAMES[0]), makeSeat(teams[1], TEAM_NAMES[1])];
      // Sorteia quem sai
      if (Math.random() < 0.5) seats.reverse();
    } else if (humans.length >= 2) {
      this.botKing = null;
      seats = [makeSeat([this.member(humans[0])], ""), makeSeat([this.member(humans[1])], "")];
    } else {
      const me = makeSeat([this.member(humans[0])], "");
      const bot = makeSeat([this.botMember(used, this.botKing?.character)], "");
      // Quem é o rei da mesa sai jogando
      seats = this.botKing ? [bot, me] : [me, bot];
    }

    seats[0].started = true;
    this.rackTable();
    this.match = {
      seats,
      turn: 0,
      state: "intro",
      ballInHand: false,
      kitchen: false,
      breakShot: true,
      clock: SHOT_CLOCK,
      aim: { angle: 0, power: 0, spinX: 0, spinY: 0 },
      winner: null,
      reason: "",
      shots: 0,
      log: newShotLog(),
      intro: INTRO_SECONDS,
      bot: null,
    };
    this.phase = "playing";
    this.sounds = [];
    const desc = (x: Seat) => (x.label ? `${x.label} (${x.members.map((mm) => mm.name).join(", ")})` : x.name);
    this.emit({ type: "info", text: `${desc(seats[0])} × ${desc(seats[1])}. ${seats[0].name} sai jogando!` });
    console.log(`[partida] ${desc(seats[0])} × ${desc(seats[1])}`);
  }

  private toLobby() {
    this.phase = "lobby";
    this.match = null;
    this.timer = 0;
    this.rackTable();
  }

  private isShooter(id: string) {
    const m = this.match;
    if (!m) return false;
    const s = m.seats[m.turn];
    return !s.bot && s.id === id;
  }

  private emit(ev: GameEvent) {
    this.broadcast("event", ev);
  }

  private shoot(aim: AimMsg) {
    const m = this.match!;
    if (!this.table.balls[0].on) return;
    m.aim = { ...aim };
    applyShot(this.table, aim);
    m.log = newShotLog();
    m.state = "rolling";
    m.ballInHand = false;
    m.shots++;
    m.bot = null;
    this.sounds.push(["c", round(aim.power, 2), round(this.table.balls[0].x), round(this.table.balls[0].z)]);
  }

  private beginTurn() {
    const m = this.match!;
    m.state = "aiming";
    m.clock = SHOT_CLOCK;
    m.aim = { ...m.aim, power: 0, spinX: 0, spinY: 0 };
    m.bot = m.seats[m.turn].bot ? { plan: null, t: 0, think: 0.9 + Math.random() * 0.9, startAngle: m.aim.angle } : null;
  }

  private endShot() {
    const m = this.match!;
    const shooter = m.seats[m.turn];
    const other = m.seats[1 - m.turn];
    const groupsBefore: [Group | null, Group | null] = [m.seats[0].group, m.seats[1].group];
    const out = evaluateShot({ groups: groupsBefore, turn: m.turn, breakShot: m.breakShot }, this.table, m.log);

    const potted = m.log.pocketed.filter((n) => n !== 0);
    if (potted.length) {
      const list = potted.map((n) => `a ${n}`);
      const txt = list.length > 1 ? `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}` : list[0];
      this.emit({ type: "shot", text: `${shooter.name} caçapou ${txt}.`, playerId: shooter.id });
    }

    if (out.win !== null) {
      this.finishMatch(out.win, out.winReason ?? "");
      return;
    }

    if (out.respot8) {
      spotBall(this.table, 8, FOOT_SPOT.x);
      this.emit({ type: "respot", text: "A 8 caiu na saída e voltou para a marca." });
    }
    if (out.assignGroup) {
      shooter.group = out.assignGroup;
      other.group = out.assignGroup === "lisas" ? "listradas" : "lisas";
      this.emit({ type: "group", text: `${sideName(shooter)} fica com as ${GROUP_LABEL[shooter.group]}; ${sideName(other)} com as ${GROUP_LABEL[other.group]}.`, playerId: shooter.id });
    }
    if (out.respotCue || !this.table.balls[0].on) this.respotCue();

    m.breakShot = false;
    m.kitchen = false;
    m.ballInHand = false;
    if (out.foul) {
      this.emit({ type: "foul", text: `Falta de ${shooter.name}: ${out.foul}. A branca volta para a marca.`, playerId: shooter.id });
    }
    if (out.penaltyBall !== null) this.dropPenaltyBall(out.penaltyBall, other);
    if (!out.keepTurn) {
      m.turn = (1 - m.turn) as 0 | 1;
      // Time: cada vez que pega a mesa, taca o próximo da fila do time
      rotate(m.seats[m.turn]);
      this.emit({ type: "turn", text: `Vez de ${m.seats[m.turn].name}.`, playerId: m.seats[m.turn].id });
    }
    this.beginTurn();
  }

  private finishMatch(winner: 0 | 1, reason: string) {
    const m = this.match!;
    m.state = "over";
    m.winner = winner;
    m.reason = reason;
    m.bot = null;
    const w = m.seats[winner];
    const l = m.seats[1 - winner];

    if (this.mode === "times") {
      for (const x of w.members) {
        const pp = this.players.get(x.id);
        if (pp) {
          pp.streak++;
          pp.wins++;
        }
      }
      for (const x of l.members) {
        const pp = this.players.get(x.id);
        if (pp) pp.streak = 0;
      }
      this.emit({ type: "win", text: `${sideName(w)} venceu: ${reason}!`, playerId: w.id });
    } else {
      // Fila: quem ganha fica (vai pra frente), quem perde vai pro fim
      if (!l.bot && this.players.has(l.id)) this.queue = [...this.queue.filter((id) => id !== l.id), l.id];
      if (!w.bot && this.players.has(w.id)) this.queue = [w.id, ...this.queue.filter((id) => id !== w.id)];
      const wp = this.players.get(w.id);
      const lp = this.players.get(l.id);
      if (wp) {
        wp.streak++;
        wp.wins++;
      }
      if (lp) lp.streak = 0;
      if (w.bot) this.botKing = { character: w.character, streak: (this.botKing?.character === w.character ? this.botKing.streak : 0) + 1 };
      else this.botKing = null;
      const streak = wp?.streak ?? this.botKing?.streak ?? 1;
      this.emit({ type: "win", text: `${w.name} venceu: ${reason}!`, playerId: w.id });
      if (streak >= 2) this.emit({ type: "streak", text: `${w.name} é o rei da mesa: ${streak} vitórias seguidas!`, playerId: w.id });
    }
    this.phase = "results";
    this.timer = RESULTS_SECONDS;
    console.log(`[partida] ${sideName(w)} venceu (${reason})`);
  }

  // ---------------------------------------------------------------- bot

  private botTick(dt: number) {
    const m = this.match!;
    const b = m.bot;
    if (!b) return;
    b.t += dt;
    if (!b.plan) {
      b.plan = planShot(this.table, { groups: [m.seats[0].group, m.seats[1].group], turn: m.turn, breakShot: m.breakShot }, m.ballInHand, m.kitchen, this.difficulty);
      b.startAngle = m.aim.angle;
      if (b.plan.place) b.startPlace = { x: this.table.balls[0].x, z: this.table.balls[0].z };
      // A mira começa apontando mais ou menos para a bola
      return;
    }
    const plan = b.plan;
    const placeT = plan.place ? 0.7 : 0;
    const aimT = 0.9;
    const chargeT = 0.7;
    let t = b.t;

    if (plan.place && b.startPlace) {
      const k = ease(Math.min(1, t / placeT));
      const x = b.startPlace.x + (plan.place.x - b.startPlace.x) * k;
      const z = b.startPlace.z + (plan.place.z - b.startPlace.z) * k;
      if (k >= 1) Object.assign(this.table.balls[0], { x: plan.place.x, z: plan.place.z, on: true });
      else if (canPlaceCue(this.table, x, z, m.kitchen)) Object.assign(this.table.balls[0], { x, z, on: true });
      if (t < placeT) return;
    }
    t -= placeT;
    if (t < b.think) {
      // "Pensando": a mira passeia devagar
      const k = ease(Math.min(1, t / (b.think + aimT)));
      m.aim.angle = lerpAngle(b.startAngle, plan.shot.angle, k * 0.8);
      return;
    }
    t -= b.think;
    if (t < aimT) {
      const k = ease(Math.min(1, t / aimT));
      const from = lerpAngle(b.startAngle, plan.shot.angle, 0.8 * ease(Math.min(1, b.think / (b.think + aimT))));
      m.aim.angle = lerpAngle(from, plan.shot.angle, k);
      m.aim.spinX = plan.shot.spinX * k;
      m.aim.spinY = plan.shot.spinY * k;
      return;
    }
    t -= aimT;
    m.aim.angle = plan.shot.angle;
    if (t < chargeT) {
      m.aim.power = plan.shot.power * ease(t / chargeT);
      return;
    }
    if (plan.place) Object.assign(this.table.balls[0], { x: plan.place.x, z: plan.place.z, on: true });
    this.shoot(plan.shot);
  }

  // ---------------------------------------------------------------- simulação

  private tick(dt: number) {
    const m = this.match;
    if (this.phase === "playing" && m) {
      if (m.state === "intro") {
        m.intro -= dt;
        if (m.intro <= 0) this.beginTurn();
      } else if (m.state === "aiming") {
        if (m.bot) this.botTick(dt);
        else {
          m.clock -= dt;
          if (m.clock <= 0) {
            const shooter = m.seats[m.turn];
            m.turn = (1 - m.turn) as 0 | 1;
            rotate(m.seats[m.turn]);
            if (!m.breakShot) {
              this.respotCue();
              const pen = penaltyBallFor(this.table, m.seats[m.turn].group);
              if (pen !== null) this.dropPenaltyBall(pen, m.seats[m.turn]);
            }
            this.emit({ type: "foul", text: `Tempo esgotado para ${shooter.name}! Vez de ${m.seats[m.turn].name}, branca na marca.`, playerId: shooter.id });
            this.beginTurn();
          }
        }
      } else if (m.state === "rolling") {
        const sub = dt / PHYSICS_SUBSTEPS;
        const onEvent = (e: PhysEvent) => this.collectSound(e);
        for (let i = 0; i < PHYSICS_SUBSTEPS; i++) stepTable(this.table, sub, m.log, onEvent);
        if (!isMoving(this.table)) this.endShot();
      }
    } else if (this.phase === "results") {
      this.timer -= dt;
      if (this.timer <= 0) this.toLobby();
    }

    this.snapshotAccumulator += dt;
    if (this.snapshotAccumulator >= 1 / SNAPSHOT_RATE) {
      this.snapshotAccumulator = 0;
      this.broadcast("snapshot", this.snapshot());
      this.sounds = [];
    }
  }

  private collectSound(e: PhysEvent) {
    if (this.sounds.length > 40) return;
    if (e.type === "ball" && e.speed > 0.03) this.sounds.push(["b", round(e.speed, 2), round(e.x), round(e.z)]);
    else if (e.type === "rail" && e.speed > 0.05) this.sounds.push(["r", round(e.speed, 2), round(e.x), round(e.z)]);
    else if (e.type === "pocket") this.sounds.push(["p", round(e.speed, 2), round(e.x), round(e.z)]);
  }

  private snapshot(): Snapshot {
    const m = this.match;
    const players: PlayerInfo[] = this.queue
      .filter((id) => this.players.has(id))
      .map((id, i) => {
        const p = this.players.get(id)!;
        return {
          id,
          name: p.name,
          character: p.character,
          host: p.host,
          queue: i,
          playing: !!m && m.seats.some((s) => s.members.some((x) => !x.bot && x.id === id)),
          streak: p.streak,
          wins: p.wins,
          team: p.team,
        };
      });
    let match: MatchSnap | null = null;
    if (m) {
      match = {
        seats: m.seats.map((s) => ({
          label: s.label,
          members: s.members.map((x) => ({ ...x })),
          id: s.id,
          name: s.name,
          character: s.character,
          bot: s.bot,
          group: s.group,
          streak: s.bot ? (this.botKing?.character === s.character ? this.botKing.streak : 0) : (this.players.get(s.id)?.streak ?? 0),
        })) as MatchSnap["seats"],
        turn: m.turn,
        state: m.state,
        ballInHand: m.ballInHand,
        kitchen: m.kitchen,
        breakShot: m.breakShot,
        clock: Math.max(0, m.clock),
        aim: { angle: round(m.aim.angle, 4), power: round(m.aim.power, 3), spinX: round(m.aim.spinX, 2), spinY: round(m.aim.spinY, 2) },
        winner: m.winner,
        reason: m.reason,
        shots: m.shots,
      };
    }
    const balls: BallSnap[] = this.table.balls.map((b) => [b.n, round(b.x), round(b.z), b.on ? 1 : 0]);
    return {
      phase: this.phase,
      timer: Math.max(0, this.timer),
      difficulty: this.difficulty,
      aimGuide: this.aimGuide,
      mode: this.mode,
      players,
      match,
      balls,
      sounds: this.sounds,
    };
  }
}

function round(v: number, d = 4) {
  const k = 10 ** d;
  return Math.round(v * k) / k;
}

function ease(t: number) {
  return t * t * (3 - 2 * t);
}

function lerpAngle(a: number, b: number, t: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
