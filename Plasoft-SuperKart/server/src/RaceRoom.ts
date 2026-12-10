import { Room, type Client } from "@colyseus/core";
import {
  buildTrack,
  CHARACTERS,
  collideKarts,
  COUNTDOWN_SECONDS,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DEFAULT_RACERS,
  EMPTY_INPUT,
  FINISH_GRACE_SECONDS,
  getCharacter,
  gridPositions,
  ITEM_TUNING,
  itemBoxPositions,
  itemHitsKart,
  LAPS,
  MAX_LAPS,
  MAX_RACERS,
  MIN_LAPS,
  newKartPhysics,
  DEFAULT_TRACK,
  TRACKS,
  PHYS,
  pointAt,
  queryTrack,
  RESULTS_SECONDS,
  rollItem,
  SIM_RATE,
  SNAPSHOT_RATE,
  stepKart,
  type Difficulty,
  type GameEvent,
  type InputState,
  type ItemType,
  type JoinOptions,
  type KartPhysics,
  type KartSnap,
  type Pose,
  type ObjectSnap,
  type Phase,
  type PlayerInfo,
  type Snapshot,
  LEVEL_GAP,
} from "@plasoft/shared";
import { botInput, DIFFICULTY_TUNING, makeBotBrain, type BotBrain } from "./bot.js";

/** Pistas montadas uma vez só (todas as salas usam as mesmas). */
const builtTracks = new Map(TRACKS.map((def) => [def.id, buildTrack(def)]));

interface Player {
  id: string;
  name: string;
  character: string;
  host: boolean;
  joinOrder: number;
}

export interface Kart {
  id: string;
  name: string;
  character: string;
  bot: boolean;
  phys: KartPhysics;
  input: InputState;
  /** Voltas completadas (começa em 0 atrás da linha; cruzar a linha = volta 1). */
  lap: number;
  place: number;
  item: ItemType | null;
  rolling: number;
  finished: boolean;
  finishTime: number;
  brain?: BotBrain;
  /** Ritmo do bot (fração da velocidade máxima). */
  speedFactor: number;
  /** Fumaça do narguilé na cara (s restantes). */
  smoke: number;
  /** Camisinha (escudo) vestida: s restantes. */
  shield: number;
  /** Pose no começo do passo da simulação (para o acerto contínuo dos itens). */
  prev: Pose;
}

interface WorldObject {
  id: number;
  type: "bola" | "banana" | "trello";
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  ownerId: string;
  /** Tempo em que o dono ainda não pode ser atingido pelo próprio item. */
  ownerGrace: number;
  trackIndex: number;
  /** Cartão do Trello: id do kart perseguido. */
  targetId?: string;
  /** Posição no começo do passo (para o acerto contínuo). */
  px: number;
  pz: number;
}

let joinCounter = 0;

export class RaceRoom extends Room {
  maxClients = MAX_RACERS;
  maxMessagesPerSecond = 120;

  private players = new Map<string, Player>();
  private karts: Kart[] = [];
  private objects: WorldObject[] = [];
  private track = builtTracks.get(DEFAULT_TRACK)!;
  private boxPositions = itemBoxPositions(this.track);
  private boxes: number[] = this.boxPositions.map(() => 0); // 0 = ativa; >0 = segundos para reaparecer
  private phase: Phase = "lobby";
  private timer = 0;
  private raceTime = 0;
  private firstHumanFinish = -1;
  private nextObjectId = 1;
  private snapshotAccumulator = 0;
  private finishCount = 0;
  private lastBump = new Map<string, number>();
  private laps = LAPS;
  private difficulty: Difficulty = DEFAULT_DIFFICULTY;

  onCreate() {
    this.onMessage("input", (client, input: InputState) => {
      const kart = this.kartOf(client.sessionId);
      if (!kart || !input) return;
      kart.input = {
        up: !!input.up,
        down: !!input.down,
        left: !!input.left,
        right: !!input.right,
        lookBack: !!input.lookBack,
      };
    });

    this.onMessage("useItem", (client, msg: { backward?: boolean }) => {
      const kart = this.kartOf(client.sessionId);
      if (kart && this.phase === "racing") this.useItem(kart, !!msg?.backward);
    });

    this.onMessage("setCharacter", (client, msg: { character?: string }) => {
      const p = this.players.get(client.sessionId);
      if (p && this.phase === "lobby" && msg?.character) p.character = getCharacter(msg.character).id;
    });

    this.onMessage("start", (client, msg: { racers?: number }) => {
      const p = this.players.get(client.sessionId);
      if (!p?.host || this.phase !== "lobby") return;
      this.startRace(Number(msg?.racers) || DEFAULT_RACERS);
    });

    this.onMessage("setLaps", (client, msg: { laps?: number }) => {
      const p = this.players.get(client.sessionId);
      if (p?.host && this.phase === "lobby") this.laps = clampLaps(msg?.laps);
    });

    this.onMessage("setDifficulty", (client, msg: { difficulty?: string }) => {
      const p = this.players.get(client.sessionId);
      const d = DIFFICULTIES.find((x) => x.id === msg?.difficulty);
      if (p?.host && this.phase === "lobby" && d) this.difficulty = d.id;
    });

    this.onMessage("setTrack", (client, msg: { track?: string }) => {
      const p = this.players.get(client.sessionId);
      const t = builtTracks.get(String(msg?.track));
      if (!p?.host || this.phase !== "lobby" || !t || t === this.track) return;
      this.track = t;
      this.boxPositions = itemBoxPositions(t);
      this.boxes = this.boxPositions.map(() => 0);
    });

    this.onMessage("backToLobby", (client) => {
      const p = this.players.get(client.sessionId);
      if (p?.host && this.phase !== "lobby") this.toLobby();
    });

    this.onMessage("ping", (client, t: number) => client.send("pong", t));

    this.setSimulationInterval((ms) => this.tick(ms / 1000), 1000 / SIM_RATE);
  }

  onJoin(client: Client, options: JoinOptions) {
    const name = String(options?.name ?? "").trim().slice(0, 18) || "Piloto";
    const player: Player = {
      id: client.sessionId,
      name,
      character: getCharacter(String(options?.character ?? "")).id,
      host: this.players.size === 0,
      joinOrder: joinCounter++,
    };
    this.players.set(client.sessionId, player);
    console.log(`[sala] ${name} entrou (${this.players.size} jogador(es))`);
  }

  onLeave(client: Client) {
    const p = this.players.get(client.sessionId);
    this.players.delete(client.sessionId);
    this.karts = this.karts.filter((k) => k.id !== client.sessionId);
    if (p?.host) {
      // Passa o posto de anfitrião para quem entrou primeiro
      const next = [...this.players.values()].sort((a, b) => a.joinOrder - b.joinOrder)[0];
      if (next) next.host = true;
    }
    if (this.phase !== "lobby" && !this.karts.some((k) => !k.bot)) this.toLobby();
    console.log(`[sala] ${p?.name ?? client.sessionId} saiu (${this.players.size} jogador(es))`);
  }

  // ---------------------------------------------------------------- corrida

  private startRace(requestedRacers: number) {
    const humans = [...this.players.values()].sort((a, b) => a.joinOrder - b.joinOrder);
    const total = Math.max(humans.length, Math.min(MAX_RACERS, Math.max(1, requestedRacers)));
    const grid = gridPositions(this.track, total);

    // Humanos largam atrás (como no Mario Kart); bots na frente
    const botCount = total - humans.length;
    const used = new Set(humans.map((h) => h.character));
    const botChars = [...CHARACTERS.filter((c) => !used.has(c.id)), ...CHARACTERS];

    this.karts = [];
    for (let i = 0; i < botCount; i++) {
      const c = botChars[i % botChars.length];
      this.karts.push(this.makeKart(`bot-${i}`, c.name, c.id, true, grid[i]));
    }
    humans.forEach((h, i) => {
      this.karts.push(this.makeKart(h.id, h.name, h.character, false, grid[botCount + i]));
    });

    this.objects = [];
    this.boxes = this.boxPositions.map(() => 0);
    this.phase = "countdown";
    this.timer = COUNTDOWN_SECONDS + 0.99;
    this.raceTime = 0;
    this.firstHumanFinish = -1;
    this.finishCount = 0;
    this.updatePlaces();
    // A sala continua aberta: quem entrar no meio assiste e corre na próxima.
    console.log(`[corrida] largada com ${humans.length} jogador(es) e ${botCount} bot(s)`);
  }

  private makeKart(id: string, name: string, character: string, bot: boolean, g: ReturnType<typeof gridPositions>[number]): Kart {
    return {
      id,
      name,
      character,
      bot,
      phys: newKartPhysics(g.x, g.z, g.heading, g.index),
      input: { ...EMPTY_INPUT },
      lap: 0,
      place: 0,
      item: null,
      rolling: 0,
      finished: false,
      finishTime: 0,
      brain: bot ? makeBotBrain(this.difficulty) : undefined,
      speedFactor: 1,
      smoke: 0,
      shield: 0,
      prev: { x: g.x, z: g.z, heading: g.heading },
    };
  }

  private toLobby() {
    this.phase = "lobby";
    this.karts = [];
    this.objects = [];
    this.timer = 0;
  }

  private kartOf(id: string) {
    return this.karts.find((k) => k.id === id);
  }

  private emit(ev: GameEvent) {
    this.broadcast("event", ev);
  }

  // ---------------------------------------------------------------- itens

  private useItem(kart: Kart, backward: boolean) {
    if (!kart.item || kart.rolling > 0) return;
    const item = kart.item;
    kart.item = null;
    const k = kart.phys;
    const fx = Math.sin(k.heading);
    const fz = Math.cos(k.heading);
    const dir = backward ? -1 : 1;

    let count: number | undefined;
    if (item === "camisinha") {
      kart.shield = ITEM_TUNING.shieldTime;
    } else if (item === "cafe") {
      k.boost = ITEM_TUNING.boostTime;
      k.speed = Math.max(k.speed, PHYS.maxSpeed);
    } else if (item === "trello") {
      const target = this.nearestAhead(kart);
      const v = ITEM_TUNING.trelloSpeed;
      this.objects.push({
        id: this.nextObjectId++,
        type: "trello",
        x: k.x + fx * ITEM_TUNING.spawnOffset,
        z: k.z + fz * ITEM_TUNING.spawnOffset,
        px: k.x + fx * ITEM_TUNING.spawnOffset,
        pz: k.z + fz * ITEM_TUNING.spawnOffset,
        vx: fx * v,
        vz: fz * v,
        life: ITEM_TUNING.trelloLifetime,
        ownerId: kart.id,
        ownerGrace: 0.6,
        trackIndex: k.trackIndex,
        targetId: target?.id,
      });
      this.emit({ type: "use", kartId: kart.id, item, targetId: target?.id });
      return;
    } else if (item === "narguile") {
      // Fumaça em todo mundo que está À FRENTE de quem usou (colocação menor)
      count = 0;
      for (const other of this.karts) {
        if (other === kart || other.finished || other.place >= kart.place) continue;
        other.smoke = ITEM_TUNING.smokeTime;
        count++;
        this.emit({ type: "smoke", kartId: other.id, byId: kart.id });
      }
    } else if (item === "bola") {
      const v = ITEM_TUNING.ballSpeed;
      this.objects.push({
        id: this.nextObjectId++,
        type: "bola",
        x: k.x + fx * dir * ITEM_TUNING.spawnOffset,
        z: k.z + fz * dir * ITEM_TUNING.spawnOffset,
        px: k.x + fx * dir * ITEM_TUNING.spawnOffset,
        pz: k.z + fz * dir * ITEM_TUNING.spawnOffset,
        vx: fx * dir * v,
        vz: fz * dir * v,
        life: ITEM_TUNING.ballLifetime,
        ownerId: kart.id,
        ownerGrace: 0.4,
        trackIndex: k.trackIndex,
      });
    } else if (item === "banana") {
      // Banana sempre cai atrás do kart, olhando para trás ou não
      const d = -ITEM_TUNING.bananaDropBack;
      this.objects.push({
        id: this.nextObjectId++,
        type: "banana",
        x: k.x + fx * d,
        z: k.z + fz * d,
        px: k.x + fx * d,
        pz: k.z + fz * d,
        vx: 0,
        vz: 0,
        life: ITEM_TUNING.bananaLifetime,
        ownerId: kart.id,
        ownerGrace: 0.6,
        trackIndex: k.trackIndex,
      });
    }
    this.emit({ type: "use", kartId: kart.id, item, count });
  }

  private updateObjects(dt: number) {
    for (const o of this.objects) {
      o.px = o.x;
      o.pz = o.z;
      o.life -= dt;
      o.ownerGrace -= dt;
      if (o.type === "trello") {
        this.steerTrello(o, dt);
      } else if (o.type === "bola") {
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        // Quica no muro
        let best = o.trackIndex;
        let bestD = Infinity;
        const n = this.track.points.length;
        for (let off = -20; off <= 20; off++) {
          const i = (((o.trackIndex + off) % n) + n) % n;
          const p = this.track.points[i];
          const d = (p.x - o.x) ** 2 + (p.z - o.z) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        o.trackIndex = best;
        const p = this.track.points[best];
        const t = this.track.tangents[best];
        const rx = -t.z;
        const rz = t.x;
        const lat = (o.x - p.x) * rx + (o.z - p.z) * rz;
        if (Math.abs(lat) > this.track.wallDist - 0.5) {
          const s = Math.sign(lat);
          const vn = o.vx * rx + o.vz * rz;
          if (vn * s > 0) {
            o.vx -= 2 * vn * rx;
            o.vz -= 2 * vn * rz;
          }
          o.x -= rx * (Math.abs(lat) - (this.track.wallDist - 0.5)) * s;
          o.z -= rz * (Math.abs(lat) - (this.track.wallDist - 0.5)) * s;
        }
      }
      // Colisão com karts
      for (const kart of this.karts) {
        if (o.life <= 0) break;
        if (kart.id === o.ownerId && o.ownerGrace > 0) continue;
        if (Math.abs(kart.phys.y - this.track.heights[o.trackIndex]) > LEVEL_GAP) continue; // outro andar
        // Acerto contínuo contra a caixa do kart (não deixa item "atravessar")
        if (itemHitsKart(kart.prev, kart.phys, o.px, o.pz, o.x, o.z, ITEM_TUNING.objectRadius[o.type])) {
          o.life = 0;
          // A camisinha segura o item (e estoura)
          if (kart.shield > 0) {
            kart.shield = 0;
            this.emit({ type: "block", kartId: kart.id, item: o.type, byId: o.ownerId });
            continue;
          }
          // Turbo (café/placa) não protege: o item acerta e corta o turbo
          kart.phys.spin = ITEM_TUNING.hitSpin;
          kart.phys.boost = 0;
          this.emit({ type: "hit", kartId: kart.id, item: o.type, byId: o.ownerId });
        }
      }
    }
    this.objects = this.objects.filter((o) => o.life > 0);
  }

  /** Kart mais próximo à frente na corrida (o que está uma posição acima). */
  private nearestAhead(kart: Kart): Kart | undefined {
    const mine = this.progress(kart);
    let best: Kart | undefined;
    let gap = Infinity;
    for (const o of this.karts) {
      if (o === kart || o.finished) continue;
      const g = this.progress(o) - mine;
      if (g > 0 && g < gap) {
        gap = g;
        best = o;
      }
    }
    return best;
  }

  /**
   * Cartão do Trello teleguiado: longe do alvo, segue a pista (mira um ponto à frente
   * na faixa do alvo, sem cortar pela grama); perto, trava e vai direto nele.
   */
  private steerTrello(o: WorldObject, dt: number) {
    let target = o.targetId ? this.kartOf(o.targetId) : undefined;
    if (target?.finished) target = undefined;
    const q = queryTrack(this.track, o.x, o.z, o.trackIndex);
    o.trackIndex = q.index;

    let aimX: number;
    let aimZ: number;
    let turnRate = 5;
    const lock = ITEM_TUNING.trelloLockDistance;
    if (target && Math.hypot(target.phys.x - o.x, target.phys.z - o.z) < lock) {
      aimX = target.phys.x;
      aimZ = target.phys.z;
      turnRate = 14;
    } else {
      let lateral = q.lateral * 0.8;
      if (target) {
        const tq = queryTrack(this.track, target.phys.x, target.phys.z, target.phys.trackIndex);
        lateral = Math.max(-this.track.halfWidth + 1, Math.min(this.track.halfWidth - 1, tq.lateral));
      }
      const p = pointAt(this.track, this.track.dist[q.index] + 9, lateral);
      aimX = p.x;
      aimZ = p.z;
    }

    // Gira a velocidade na direção do alvo, com limite de curva (movimento suave)
    const speed = ITEM_TUNING.trelloSpeed;
    const cur = Math.atan2(o.vx, o.vz);
    let diff = Math.atan2(aimX - o.x, aimZ - o.z) - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const h = cur + Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));
    o.vx = Math.sin(h) * speed;
    o.vz = Math.cos(h) * speed;
    o.x += o.vx * dt;
    o.z += o.vz * dt;

    // Nunca atravessa o muro
    const q2 = queryTrack(this.track, o.x, o.z, o.trackIndex);
    const limit = this.track.wallDist - 0.8;
    if (Math.abs(q2.lateral) > limit) {
      const t = this.track.tangents[q2.index];
      const s = Math.sign(q2.lateral);
      const over = Math.abs(q2.lateral) - limit;
      o.x -= -t.z * over * s;
      o.z -= t.x * over * s;
    }
  }

  private updateBoxes(dt: number) {
    for (let i = 0; i < this.boxes.length; i++) {
      if (this.boxes[i] > 0) {
        this.boxes[i] = Math.max(0, this.boxes[i] - dt);
        continue;
      }
      const b = this.boxPositions[i];
      for (const kart of this.karts) {
        if (Math.hypot(kart.phys.x - b.x, kart.phys.z - b.z) < 2.2 && Math.abs(kart.phys.y - b.y) < LEVEL_GAP) {
          this.boxes[i] = ITEM_TUNING.boxRespawn;
          if (!kart.item && kart.rolling <= 0 && !kart.finished) {
            kart.rolling = ITEM_TUNING.rouletteTime;
            this.emit({ type: "pickup", kartId: kart.id });
          }
          break;
        }
      }
    }
    for (const kart of this.karts) {
      if (kart.rolling > 0) {
        kart.rolling -= dt;
        if (kart.rolling <= 0) {
          kart.rolling = 0;
          kart.item = rollItem(kart.place || this.karts.length, this.karts.length);
        }
      }
    }
  }

  // ---------------------------------------------------------------- simulação

  private tick(dt: number) {
    if (this.phase === "countdown") {
      this.timer -= dt;
      if (this.timer <= 1) {
        this.phase = "racing";
        this.timer = 0;
      }
    } else if (this.phase === "racing") {
      this.raceTime += dt;
      this.simulate(dt);
      this.checkRaceEnd();
    } else if (this.phase === "results") {
      this.timer -= dt;
      this.simulate(dt); // karts continuam andando (pilotados pelos bots) na tela de resultado
      if (this.timer <= 0) this.toLobby();
    }

    this.snapshotAccumulator += dt;
    if (this.snapshotAccumulator >= 1 / SNAPSHOT_RATE) {
      this.snapshotAccumulator = 0;
      this.broadcast("snapshot", this.snapshot());
    }
  }

  private simulate(dt: number) {
    this.updateBotPace();
    for (const kart of this.karts) {
      // Quem terminou a corrida (ou é bot) é pilotado pela IA
      const input =
        kart.bot || kart.finished
          ? botInput(kart, this.karts, this.objects, this.track, dt, (b) => this.useItem(kart, b), this.difficulty)
          : kart.input;
      kart.prev = { x: kart.phys.x, z: kart.phys.z, heading: kart.phys.heading };
      const prevIndex = kart.phys.trackIndex;
      stepKart(kart.phys, input, dt, this.track, kart.speedFactor);
      this.updateLap(kart, prevIndex);
      if (kart.smoke > 0) kart.smoke = Math.max(0, kart.smoke - dt);
      if (kart.shield > 0) kart.shield = Math.max(0, kart.shield - dt);
    }
    collideKarts(
      this.karts.map((k) => k.phys),
      (i, j, r) => {
        // Avisa os envolvidos de batidas fortes (tremida na câmera / banner)
        if (r.impact < 9 && !r.shove) return;
        const a = this.karts[i];
        const b = this.karts[j];
        const now = this.raceTime;
        const key = a.id < b.id ? a.id + b.id : b.id + a.id;
        if ((this.lastBump.get(key) ?? -1) > now - 0.4) return;
        this.lastBump.set(key, now);
        const force = Math.round(r.shove ? Math.max(r.impact, 20) : r.impact);
        if (!a.bot) this.emit({ type: "bump", kartId: a.id, byId: b.id, count: force });
        if (!b.bot) this.emit({ type: "bump", kartId: b.id, byId: a.id, count: force });
      },
    );
    this.updateObjects(dt);
    this.updateBoxes(dt);
    this.updatePlaces();
  }

  /**
   * Ritmo dos bots: base sorteada pela dificuldade + "vácuo". Bot muito atrás do melhor
   * jogador corre um pouco mais; muito na frente, um pouco menos. Mantém o pelotão junto.
   */
  private updateBotPace() {
    const catchUp = DIFFICULTY_TUNING[this.difficulty].catchUp;
    const humans = this.karts.filter((k) => !k.bot && !k.finished);
    const best = humans.length ? Math.max(...humans.map((k) => this.progress(k))) : null;
    for (const k of this.karts) {
      if (!k.bot || !k.brain) continue;
      let f = 1;
      if (best !== null && catchUp > 0) {
        const gap = best - this.progress(k); // > 0: bot atrás do melhor jogador
        const x = Math.max(-1, Math.min(1, gap / 160));
        // Atrás: acelera tudo. Na frente: segura quase o mesmo tanto, para quem está atrás
        // (com café/placa de turbo) conseguir de fato alcançar o próximo kart
        f = 1 + catchUp * (x > 0 ? x : x * 0.8);
      }
      k.speedFactor = k.brain.baseSpeed * f;
    }
  }

  private updateLap(kart: Kart, prevIndex: number) {
    if (kart.finished) return;
    const n = this.track.points.length;
    const cur = kart.phys.trackIndex;
    const delta = cur - prevIndex;
    if (delta < -n / 2) kart.lap++; // cruzou a linha para frente
    else if (delta > n / 2) kart.lap--; // cruzou a linha de ré
    if (kart.lap > this.laps) {
      kart.finished = true;
      kart.finishTime = this.raceTime;
      kart.place = ++this.finishCount;
      if (!kart.bot && this.firstHumanFinish < 0) this.firstHumanFinish = this.raceTime;
      this.emit({ type: "finish", kartId: kart.id });
    } else if (delta < -n / 2 && kart.lap > 1) {
      this.emit({ type: "lap", kartId: kart.id });
    }
  }

  private progress(k: Kart) {
    return k.lap * this.track.length + this.track.dist[k.phys.trackIndex];
  }

  private updatePlaces() {
    const running = this.karts.filter((k) => !k.finished);
    running.sort((a, b) => this.progress(b) - this.progress(a));
    running.forEach((k, i) => (k.place = this.finishCount + i + 1));
  }

  private checkRaceEnd() {
    const humans = this.karts.filter((k) => !k.bot);
    const allHumansDone = humans.length > 0 && humans.every((k) => k.finished);
    const graceOver = this.firstHumanFinish >= 0 && this.raceTime - this.firstHumanFinish > FINISH_GRACE_SECONDS;
    if (allHumansDone || graceOver) {
      this.phase = "results";
      this.timer = RESULTS_SECONDS;
      // Quem não terminou fica com a colocação atual e sem tempo
      console.log("[corrida] fim");
    }
  }

  // ---------------------------------------------------------------- snapshot

  private snapshot(): Snapshot {
    const players: PlayerInfo[] = [...this.players.values()]
      .sort((a, b) => a.joinOrder - b.joinOrder)
      .map((p) => ({ id: p.id, name: p.name, character: p.character, host: p.host, racing: !!this.kartOf(p.id) }));
    const karts: KartSnap[] = this.karts.map((k) => ({
      id: k.id,
      name: k.name,
      character: k.character,
      bot: k.bot,
      x: round(k.phys.x),
      y: round(k.phys.y),
      z: round(k.phys.z),
      heading: round(k.phys.heading, 1000),
      speed: round(k.phys.speed),
      spin: round(k.phys.spin),
      boost: round(k.phys.boost),
      lap: Math.max(1, Math.min(this.laps, k.lap)),
      place: k.place,
      item: k.item,
      rolling: round(k.rolling),
      lookBack: k.bot ? false : k.input.lookBack,
      pushX: round(k.phys.pushX),
      pushZ: round(k.phys.pushZ),
      slip: round(k.phys.slip),
      drive: k.phys.drive,
      smoke: round(k.smoke),
      shield: round(k.shield),
      finished: k.finished,
      finishTime: round(k.finishTime, 1000),
    }));
    const objects: ObjectSnap[] = this.objects.map((o) => ({
      id: o.id,
      type: o.type,
      x: round(o.x),
      y: round(this.track.heights[o.trackIndex]),
      z: round(o.z),
      ...(o.targetId ? { target: o.targetId } : {}),
    }));
    return {
      phase: this.phase,
      timer: round(this.timer),
      raceTime: round(this.raceTime, 1000),
      laps: this.laps,
      difficulty: this.difficulty,
      track: this.track.def.id,
      players,
      karts,
      objects,
      boxes: this.boxes.map((b) => b <= 0),
    };
  }
}

function clampLaps(v: unknown) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(MIN_LAPS, Math.min(MAX_LAPS, n)) : LAPS;
}

function round(v: number, f = 100) {
  return Math.round(v * f) / f;
}
