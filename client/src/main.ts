import * as THREE from "three";
import { Client, type Room } from "@colyseus/sdk";
import {
  AIM_GUIDES,
  ballColor,
  canPlaceCue,
  CHARACTERS,
  clampCuePlacement,
  DEFAULT_AIM_GUIDE,
  DEFAULT_DIFFICULTY,
  DEFAULT_GAME_MODE,
  DIFFICULTIES,
  GAME_MODES,
  TEAM_COLORS,
  TEAM_NAMES,
  emptyState,
  getCharacter,
  GROUP_LABEL,
  HALF_L,
  HALF_W,
  isOnEight,
  isStripe,
  ballsOfGroup,
  HEAD_SPOT,
  rackPositions,
  R,
  SERVER_PORT,
  traceAim,
  type AimMsg,
  type GameEvent,
  type MatchSnap,
  type PlayerInfo,
  type Snapshot,
  type TableState,
} from "@plasoft/shared";
import { getVolumes, playSfx, setListener, setMusic, setVolumes, unlockAudio, type Sfx, type Volumes } from "./audio";
import {
  ACTIONS,
  actionDown,
  aimAxes,
  captureNextKey,
  clearPresses,
  consumeAction,
  consumePress,
  consumeRelease,
  getBinding,
  isDown,
  keyLabel,
  RESERVED_KEYS,
  resetBindings,
  setBinding,
  type Action,
} from "./input";
import { portrait } from "./portraits";
import { showcase } from "./showcase";
import { buildBar } from "./bar3d";
import { buildBall, buildCue, buildGuide, buildTable, FLOOR_Y, placeBall, poseCue, type BallView } from "./table3d";
import { buildPerson, type PersonView } from "./people";
import { buildCueModel } from "./cues";
import { FreeCam } from "./freecam";
import { Vape } from "./vape";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ------------------------------------------------------------------ cena

const canvas = $<HTMLCanvasElement>("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.02, 60);
camera.position.set(3, 1.6, 2.4);
camera.lookAt(0, 0, 0);

const bar = buildBar(scene);
const freeCam = new FreeCam(canvas, bar.root, bar.walkable);
// A câmera entra na cena para o pod (filho dela) aparecer
scene.add(camera);
const vape = new Vape(scene, camera);
scene.add(buildTable());
const ballViews: BallView[] = Array.from({ length: 16 }, (_, n) => {
  const b = buildBall(n);
  scene.add(b.mesh, b.shadow);
  return b;
});
const cue = buildCue();
scene.add(cue.root);
cue.root.visible = false;
const guide = buildGuide();
scene.add(guide.root);
// Branca fantasma (bola na mão)
const placeGhost = new THREE.Mesh(
  new THREE.SphereGeometry(R, 24, 16),
  new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.45 }),
);
const placeRing = new THREE.Mesh(new THREE.RingGeometry(R * 1.15, R * 1.45, 32), new THREE.MeshBasicMaterial({ color: "#39d353", transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
placeRing.rotation.x = -Math.PI / 2;
scene.add(placeGhost, placeRing);
placeGhost.visible = placeRing.visible = false;
// Faixa da cozinha (bola na mão na saída)
const kitchen = new THREE.Mesh(
  new THREE.PlaneGeometry(HALF_L / 2, HALF_W * 2),
  new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.07, depthWrite: false }),
);
kitchen.rotation.x = -Math.PI / 2;
kitchen.position.set(-HALF_L * 0.75, 0.001, 0);
kitchen.visible = false;
scene.add(kitchen);

// Depuração: ?cues=1 deixa os tacos de todos em cima da mesa
if (new URLSearchParams(location.search).has("cues")) {
  CHARACTERS.forEach((c, i) => {
    const m = buildCueModel(c.id);
    m.position.set(0.72, R + 0.03, -0.48 + i * 0.16);
    scene.add(m);
  });
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// ------------------------------------------------------------------ menu

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* sem armazenamento: tudo bem */
    }
  },
};

let selectedChar = getCharacter(store.get("sinuca-char") ?? "").id;
const nameInput = $<HTMLInputElement>("name");
nameInput.value = store.get("sinuca-name") ?? "";

function faceStyle(id: string) {
  const c = getCharacter(id);
  return `border-color:${c.color};background-color:${c.color}33;background-image:url('${portrait(c.id)}')`;
}

/** Grade de jogadores. `takenBy` mostra quem (outros jogadores) já está com cada personagem. */
function renderCharacterGrid(box: HTMLElement, current: string, onPick: (id: string) => void, takenBy: Map<string, string[]> = new Map()) {
  box.innerHTML = "";
  for (const c of CHARACTERS) {
    const el = document.createElement("div");
    el.className = "char" + (c.id === current ? " selected" : "");
    const who = takenBy.get(c.id);
    el.innerHTML =
      `<div class="face" style="${faceStyle(c.id)}"></div><b>${c.name}</b>` +
      (who?.length ? `<small class="taken">${escapeHtml(who.join(", "))}</small>` : "");
    el.onclick = () => onPick(c.id);
    box.appendChild(el);
  }
}

function renderCharacters() {
  renderCharacterGrid($("characters"), selectedChar, (id) => {
    selectedChar = id;
    if (!nameInput.value.trim() || CHARACTERS.some((o) => o.name === nameInput.value.trim())) nameInput.value = getCharacter(id).name;
    renderCharacters();
  });
  showcase($("menu-showcase"), selectedChar);
}
renderCharacters();
if (!nameInput.value) nameInput.value = getCharacter(selectedChar).name;

// ------------------------------------------------------------------ áudio

function firstGesture() {
  unlockAudio();
  setMusic("lobby");
}
window.addEventListener("pointerdown", firstGesture, { once: true });
window.addEventListener("keydown", firstGesture, { once: true });
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest(".btn, .char, .bind-btn")) playSfx("click");
});

for (const key of ["master", "music", "sfx"] as const) {
  const input = $<HTMLInputElement>(`vol-${key}`);
  const label = $(`vol-${key}-v`);
  const show = () => (label.textContent = `${input.value}%`);
  input.value = String(Math.round(getVolumes()[key] * 100));
  show();
  input.oninput = () => {
    unlockAudio();
    setVolumes({ [key]: Number(input.value) / 100 } as Partial<Volumes>);
    show();
  };
  input.onchange = () => playSfx(key === "music" ? "group" : "ball", { strength: 2 });
}

// ------------------------------------------------------------------ rede

let room: Room | null = null;
let myId = "";
const snapshots: { t: number; s: Snapshot }[] = [];
let latest: Snapshot | null = null;
let pingTimer = 0;
let leaving = false;
/** Atraso de interpolação das bolas (ms). */
const INTERP_DELAY = 60;

$("join").onclick = () => join();
nameInput.addEventListener("keydown", (e) => e.key === "Enter" && join());

async function join() {
  unlockAudio();
  const name = nameInput.value.trim() || getCharacter(selectedChar).name;
  store.set("sinuca-name", name);
  store.set("sinuca-char", selectedChar);
  $("menu-error").textContent = "Conectando…";
  try {
    const client = new Client(`${location.protocol}//${location.hostname}:${SERVER_PORT}`);
    room = await client.joinOrCreate("sinuca", { name, character: selectedChar });
  } catch (err) {
    console.error(err);
    $("menu-error").textContent = `Não consegui conectar no servidor (porta ${SERVER_PORT}). Ele está rodando?`;
    return;
  }
  myId = room.sessionId;
  $("menu").classList.add("hidden");
  $("menu-error").textContent = "";

  room.onMessage("snapshot", (s: Snapshot) => {
    snapshots.push({ t: performance.now(), s });
    while (snapshots.length > 30) snapshots.shift();
    onSnapshot(s);
  });
  room.onMessage("event", (e: GameEvent) => onEvent(e));
  room.onMessage("pong", () => {});
  room.onLeave(() => {
    room = null;
    setMusic("lobby");
    clearInterval(pingTimer);
    menuTable();
    latest = null;
    lastPhase = "";
    lobbyKey = "";
    settingsSynced = false;
    setPaused(false);
    showScreen("menu");
    renderCharacters();
    $("menu-error").textContent = leaving ? "" : "Conexão perdida com o servidor.";
    leaving = false;
  });
  pingTimer = window.setInterval(() => room?.send("ping", performance.now()), 2000);
}

function leaveRoom() {
  if (!room) return;
  leaving = true;
  room.leave();
}
document.querySelectorAll<HTMLElement>(".leave-room").forEach((b) => (b.onclick = leaveRoom));

// ------------------------------------------------------------------ telas

function showScreen(which: "menu" | "lobby" | "game" | "results") {
  $("menu").classList.toggle("hidden", which !== "menu");
  $("lobby").classList.toggle("hidden", which !== "lobby");
  $("results").classList.toggle("hidden", which !== "results");
  $("hud").classList.toggle("hidden", which !== "game" && which !== "results");
}

$("start").onclick = () => room?.send("start");
const difficultySelect = $<HTMLSelectElement>("difficulty");
for (const d of DIFFICULTIES) difficultySelect.add(new Option(d.label, d.id));
difficultySelect.value = DIFFICULTIES.some((d) => d.id === store.get("sinuca-difficulty")) ? store.get("sinuca-difficulty")! : DEFAULT_DIFFICULTY;
difficultySelect.onchange = () => {
  store.set("sinuca-difficulty", difficultySelect.value);
  room?.send("setDifficulty", { difficulty: difficultySelect.value });
};
const guideSelect = $<HTMLSelectElement>("aim-guide");
for (const g of AIM_GUIDES) guideSelect.add(new Option(g.label, g.id));
guideSelect.value = AIM_GUIDES.some((g) => g.id === store.get("sinuca-guide")) ? store.get("sinuca-guide")! : DEFAULT_AIM_GUIDE;
guideSelect.onchange = () => {
  store.set("sinuca-guide", guideSelect.value);
  room?.send("setAimGuide", { guide: guideSelect.value });
};
const modeSelect = $<HTMLSelectElement>("mode");
for (const g of GAME_MODES) modeSelect.add(new Option(g.label, g.id));
modeSelect.value = GAME_MODES.some((g) => g.id === store.get("sinuca-mode")) ? store.get("sinuca-mode")! : DEFAULT_GAME_MODE;
modeSelect.onchange = () => {
  store.set("sinuca-mode", modeSelect.value);
  room?.send("setMode", { mode: modeSelect.value });
};
document.querySelectorAll<HTMLElement>(".team-btn").forEach((b) => {
  b.onclick = () => {
    const team = Number(b.dataset.team) as 0 | 1;
    room?.send("setTeam", { team });
    lobbyKey = "";
  };
});
$("back-lobby").onclick = () => room?.send("backToLobby");
$("lan-url").textContent = location.host;

// ------------------------------------------------------------------ modo dev: andar pelo bar

/** Andar livre pelo cenário sem entrar numa sala (botão no menu ou ?andar na URL). */
let devWalk = false;

function startDevWalk() {
  if (room) return;
  devWalk = true;
  $("menu").classList.add("hidden");
  $("dev-walk-hud").classList.remove("hidden");
  freeCam.enter(camera);
}

function stopDevWalk() {
  devWalk = false;
  freeCam.exit();
  $("dev-walk-hud").classList.add("hidden");
  showScreen("menu");
}

$("dev-walk").onclick = (e) => {
  (e.currentTarget as HTMLElement).blur();
  startDevWalk();
};
if (new URLSearchParams(location.search).has("andar")) startDevWalk();

let lobbyKey = "";
let settingsSynced = false;

function pickInLobby(id: string) {
  selectedChar = id;
  store.set("sinuca-char", id);
  room?.send("setCharacter", { character: id });
  lobbyKey = "";
  if (latest) {
    const me = latest.players.find((p) => p.id === myId);
    if (me) me.character = id;
    renderLobby(latest);
  }
}

/** Quem joga a próxima: os dois primeiros da fila (ou o primeiro contra o bot), ou os times. */
function nextMatchText(players: PlayerInfo[], mode: Snapshot["mode"] = "fila") {
  if (!players.length) return "";
  if (mode === "times") {
    const side = (t: 0 | 1) => {
      const names = players.filter((p) => p.team === t).map((p) => p.name);
      return `${TEAM_NAMES[t]} (${names.length ? names.join(", ") : "bot"})`;
    };
    return `Próxima partida: ${side(0)} × ${side(1)}`;
  }
  if (players.length === 1) return `Próxima partida: ${players[0].name} × bot`;
  return `Próxima partida: ${players[0].name} × ${players[1].name}`;
}

function renderLobby(s: Snapshot) {
  const me = s.players.find((p) => p.id === myId);
  const teams = s.mode === "times";
  const key = JSON.stringify(s.players) + s.mode;
  if (key !== lobbyKey) {
    lobbyKey = key;
    $("lobby-title").textContent = teams ? "Times" : "Fila da mesa";
    $("team-picker").classList.toggle("hidden", !teams);
    document.querySelectorAll<HTMLElement>(".team-btn").forEach((b) => b.classList.toggle("on", Number(b.dataset.team) === me?.team));
    const list = teams ? [...s.players].sort((a, b) => a.team - b.team) : s.players;
    $("lobby-players").innerHTML = list
      .map((p) => {
        const c = getCharacter(p.character);
        const mine = p.id === myId;
        const tag = teams
          ? `<span class="tag t${p.team}">${TEAM_NAMES[p.team]}</span>`
          : p.queue < 2
            ? '<span class="tag next">próxima</span>'
            : `<span class="tag">${p.queue + 1}º na fila</span>`;
        const king = p.streak >= 1 ? `<span class="tag king">👑 ${p.streak}</span>` : "";
        return `<li class="${mine ? "me" : ""}${teams ? ` team-${p.team}` : ""}"><span class="face-mini" style="${faceStyle(c.id)}"></span>${escapeHtml(p.name)} <small>(${c.name})</small>${tag}${king}${mine ? '<span class="you-tag">você</span>' : ""}${p.host ? '<span class="badge">anfitrião</span>' : ""}</li>`;
      })
      .join("");
    const takenBy = new Map<string, string[]>();
    for (const p of s.players) {
      if (p.id === myId) continue;
      takenBy.set(p.character, [...(takenBy.get(p.character) ?? []), p.name]);
    }
    renderCharacterGrid($("lobby-characters"), me?.character ?? selectedChar, pickInLobby, takenBy);
    showcase($("lobby-showcase"), me?.character ?? selectedChar);
    $("lobby-next").textContent = nextMatchText(s.players, s.mode);
  }
  $("host-controls").classList.toggle("hidden", !me?.host);
  if (me?.host && !settingsSynced) {
    settingsSynced = true;
    if (difficultySelect.value !== s.difficulty) room?.send("setDifficulty", { difficulty: difficultySelect.value });
    if (guideSelect.value !== s.aimGuide) room?.send("setAimGuide", { guide: guideSelect.value });
    if (modeSelect.value !== s.mode) room?.send("setMode", { mode: modeSelect.value });
  } else if (!me?.host) {
    settingsSynced = false;
  }
  const diffLabel = DIFFICULTIES.find((d) => d.id === s.difficulty)?.label ?? "";
  const guideLabel = AIM_GUIDES.find((g) => g.id === s.aimGuide)?.label ?? "";
  const modeLabel = GAME_MODES.find((g) => g.id === s.mode)?.label ?? "";
  $("lobby-settings").textContent = `${modeLabel} · bot no ${diffLabel} · ${guideLabel.toLowerCase()}`;
  $("lobby-wait").classList.toggle("hidden", !!me?.host);
}

function renderResults(s: Snapshot) {
  const m = s.match;
  if (!m || m.winner === null) return;
  const w = m.seats[m.winner];
  const iWon = w.members.some((x) => x.id === myId);
  const wName = w.label ? `${w.label} (${w.members.map((x) => x.name).join(", ")})` : w.name;
  $("results-face").setAttribute("style", faceStyle(w.character));
  $("results-title").textContent = iWon ? (w.label ? `Seu time venceu! 🎱` : "Você venceu! 🎱") : `${w.label || w.name} venceu!`;
  $("results-reason").textContent = `${wName}: ${m.reason}.`;
  $("results-streak").textContent = w.label ? "" : w.streak >= 2 ? `👑 Rei da mesa: ${w.streak} vitórias seguidas!` : w.streak === 1 ? "👑 Agora é o rei da mesa!" : "";
  $("results-next").textContent = nextMatchText(s.players, s.mode);
  $("results-timer").textContent = `Voltando para a fila em ${Math.ceil(s.timer)}s`;
  const me = s.players.find((p) => p.id === myId);
  $("back-lobby").classList.toggle("hidden", !me?.host);
}

function escapeHtml(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// ------------------------------------------------------------------ pausa e configurações

let paused = false;
let waitingAction: Action | null = null;

function setPaused(v: boolean) {
  paused = v;
  stopCharging(false);
  $("pause").classList.toggle("hidden", !v);
  const me = latest?.players.find((p) => p.id === myId);
  $("pause-lobby").classList.toggle("hidden", !me?.host);
  $("pause-concede").classList.toggle("hidden", !me?.playing || latest?.match?.state === "over");
}

function settingsOpen() {
  return !$("settings").classList.contains("hidden");
}

function openSettings() {
  $("settings").classList.remove("hidden");
  $("binds-msg").textContent = "Clique numa tecla para trocar. Mira e efeito são fixos.";
  renderBinds();
}

function closeSettings() {
  waitingAction = null;
  captureNextKey(null);
  $("settings").classList.add("hidden");
  renderControlsHint();
}

function renderBinds() {
  const body = $("binds-actions");
  body.innerHTML = "";
  for (const a of ACTIONS) {
    const tr = document.createElement("tr");
    const btn = document.createElement("button");
    btn.className = "bind-btn" + (waitingAction === a.id ? " waiting" : "");
    btn.textContent = waitingAction === a.id ? "Pressione…" : keyLabel(getBinding(a.id));
    btn.onclick = () => startRebind(a.id);
    tr.innerHTML = `<td>${a.label}</td><td></td>`;
    tr.lastElementChild!.appendChild(btn);
    body.appendChild(tr);
  }
}

function startRebind(a: Action) {
  waitingAction = a;
  $("binds-msg").textContent = "Pressione a nova tecla (Esc cancela).";
  renderBinds();
  captureNextKey((code) => {
    waitingAction = null;
    if (code === "Escape") {
      $("binds-msg").textContent = "Cancelado.";
    } else if (RESERVED_KEYS.has(code)) {
      $("binds-msg").textContent = `${keyLabel(code)} é tecla de mira/efeito e não pode ser usada.`;
    } else {
      const before = ACTIONS.find((x) => x.id !== a && getBinding(x.id) === code);
      setBinding(a, code);
      $("binds-msg").textContent = before ? `Trocado: "${before.label}" agora usa ${keyLabel(getBinding(before.id))}.` : "Salvo!";
    }
    clearPresses();
    renderBinds();
  });
}

function renderControlsHint() {
  const k = (a: Action) => `<kbd>${escapeHtml(keyLabel(getBinding(a)))}</kbd>`;
  $("controls-main").innerHTML = `<kbd>A</kbd><kbd>D</kbd> / arrastar: mirar · ${k("fine")} fino · <kbd>W</kbd><kbd>S</kbd> ${k("spinLeft")}${k("spinRight")} efeito`;
  $("controls-actions").innerHTML = `segure ${k("shoot")} e solte: tacar · ${k("camera")} câmera · ${k("walk")} andar pelo bar · roda: zoom · <kbd>Esc</kbd> pausa`;
}
renderControlsHint();

document.querySelectorAll<HTMLElement>(".open-settings").forEach((b) => (b.onclick = openSettings));
$("settings-close").onclick = closeSettings;
$("binds-reset").onclick = () => {
  resetBindings();
  $("binds-msg").textContent = "Teclas padrão restauradas.";
  renderBinds();
};
$("pause-resume").onclick = () => setPaused(false);
$("pause-lobby").onclick = () => {
  room?.send("backToLobby");
  setPaused(false);
};
$("pause-concede").onclick = () => {
  if (confirm("Desistir da partida? O adversário ganha.")) {
    room?.send("concede");
    setPaused(false);
  }
};

window.addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || e.repeat) return;
  // Modo dev: Esc com o mouse solto sai (com o mouse travado, o Esc só solta o mouse)
  if (devWalk && !freeCam.locked) {
    stopDevWalk();
    return;
  }
  if (settingsOpen()) {
    if (!waitingAction) closeSettings();
    return;
  }
  if (!room || !latest || latest.phase === "lobby") return;
  setPaused(!paused);
});

// ------------------------------------------------------------------ estado do jogo

let lastPhase = "";
let lastShots = -1;
let lastTurnKey = "";
let bannerUntil = 0;

/** Mira local (quando é a minha vez). */
const aim: AimMsg = { angle: 0, power: 0, spinX: 0, spinY: 0 };
let charging = false;
let chargeT = 0;
let placing = false;
const place = { x: 0, z: 0, valid: false };
let lastAimSent = 0;
let lastAimKey = "";
let lastPlaceSent = 0;
let shotSent = false;

/** Batida do taco: animação depois da tacada. */
let strike = { t: -1, fromGap: 0, angle: 0, x: 0, z: 0 };

type CamMode = "3d" | "top";
let camMode: CamMode = store.get("sinuca-cam") === "top" ? "top" : "3d";
let camDist = 1.15;
let camPitch = 0.3;

function myMatchSeat(s: Snapshot | null) {
  const m = s?.match;
  if (!m) return -1;
  return m.seats.findIndex((x) => x.members.some((mm) => !mm.bot && mm.id === myId));
}

function isMyTurn(s: Snapshot | null = latest) {
  const m = s?.match;
  return !!m && m.state === "aiming" && !m.seats[m.turn].bot && m.seats[m.turn].id === myId;
}

function onSnapshot(s: Snapshot) {
  latest = s;
  if (s.phase !== lastPhase) {
    if (s.phase === "lobby") {
      showScreen("lobby");
      setMusic("lobby");
      setPaused(false);
      lobbyKey = "";
    } else if (s.phase === "playing") {
      showScreen("game");
      setMusic("game");
    } else if (s.phase === "results") {
      showScreen("results");
      setPaused(false);
    }
    if (lastPhase === "") lobbyKey = "";
    lastPhase = s.phase;
  }
  if (s.phase === "lobby") renderLobby(s);
  if (s.phase === "results") renderResults(s);

  const m = s.match;
  if (m) {
    // Tacada nova: anima o taco batendo
    if (lastShots >= 0 && m.shots > lastShots && m.state === "rolling") {
      const cueBall = s.balls[0];
      strike = { t: performance.now(), fromGap: 0.012 + m.aim.power * 0.28, angle: m.aim.angle, x: cueBall[1], z: cueBall[2] };
    }
    lastShots = m.shots;
    // Começou a minha vez
    const turnKey = `${m.shots}-${m.turn}-${m.state}`;
    if (turnKey !== lastTurnKey) {
      lastTurnKey = turnKey;
      if (isMyTurn(s)) {
        aim.angle = m.aim.angle;
        aim.power = 0;
        aim.spinX = 0;
        aim.spinY = 0;
        shotSent = false;
        placing = m.ballInHand;
        if (placing) updatePlacement(s.balls[0][1], s.balls[0][2]);
        stopCharging(false);
      } else {
        placing = false;
        stopCharging(false);
      }
    }
  } else {
    lastShots = -1;
    lastTurnKey = "";
    placing = false;
  }

  // Sons da mesa
  for (const [kind, strength, x, z] of s.sounds) {
    const name: Sfx = kind === "b" ? "ball" : kind === "r" ? "rail" : kind === "p" ? "pocket" : "cue";
    playSfx(name, { pos: { x, z }, strength });
  }
}

const LOG_MAX = 5;
const LOG_MS = 7000;

function logLine(mine: boolean, text: string) {
  const ul = $("hud-log");
  const li = document.createElement("li");
  if (mine) li.className = "me";
  li.textContent = text;
  ul.appendChild(li);
  while (ul.children.length > LOG_MAX) ul.firstElementChild!.remove();
  setTimeout(() => li.classList.add("fade"), LOG_MS);
  setTimeout(() => li.remove(), LOG_MS + 700);
}

function onEvent(e: GameEvent) {
  const mine = e.playerId === myId;
  logLine(mine, e.text);
  const mySeat = myMatchSeat(latest);
  const iPlayed = mySeat >= 0;
  switch (e.type) {
    case "foul":
      playSfx("foul");
      banner(mine ? "FALTA!" : "Falta!", 1600);
      break;
    case "turn":
      if (mine) {
        playSfx("myTurn");
        banner("Sua vez!", 1300);
      } else playSfx("turn");
      break;
    case "group":
      playSfx("group");
      break;
    case "win": {
      const m = latest?.match;
      const myTeamWon = !!m && iPlayed && m.seats[mySeat].members.some((x) => x.id === e.playerId);
      playSfx(mine || myTeamWon ? "win" : iPlayed ? "lose" : "win");
      break;
    }
      break;
    case "respot":
      banner("A 8 volta pra marca", 1500);
      break;
  }
}

function banner(text: string, ms: number) {
  const el = $("hud-banner");
  el.textContent = text;
  bannerUntil = performance.now() + ms;
}

// ------------------------------------------------------------------ interpolação

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Posições das bolas no tempo de exibição (um pouco no passado, entre dois snapshots). */
function interpolatedBalls(renderT: number): { x: number; z: number; on: boolean }[] | null {
  if (!snapshots.length) return null;
  let a = snapshots[0];
  let b = snapshots[snapshots.length - 1];
  for (let i = snapshots.length - 1; i >= 0; i--) {
    if (snapshots[i].t <= renderT) {
      a = snapshots[i];
      b = snapshots[Math.min(snapshots.length - 1, i + 1)];
      break;
    }
  }
  const span = b.t - a.t;
  const k = span > 0 ? Math.max(0, Math.min(1, (renderT - a.t) / span)) : 1;
  return a.s.balls.map((ba, i) => {
    const bb = b.s.balls[i];
    const on = k < 0.5 ? ba[3] === 1 : bb[3] === 1;
    // Bola que caiu: vai direto para a caçapa
    if (ba[3] !== bb[3]) return { x: bb[1], z: bb[2], on };
    return { x: ba[1] + (bb[1] - ba[1]) * k, z: ba[2] + (bb[2] - ba[2]) * k, on };
  });
}

/** Mira do jogador da vez, suavizada entre snapshots. */
let shownAimAngle = 0;

/** Mesa (para a linha de mira) a partir do snapshot mais novo. */
function tableFromSnapshot(s: Snapshot, cueX?: number, cueZ?: number): TableState {
  const t = emptyState();
  for (const [n, x, z, on] of s.balls) Object.assign(t.balls[n], { x, z, on: on === 1 });
  if (cueX !== undefined && cueZ !== undefined) Object.assign(t.balls[0], { x: cueX, z: cueZ, on: true });
  return t;
}

// ------------------------------------------------------------------ mouse

const raycaster = new THREE.Raycaster();
const tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
const mouseNdc = new THREE.Vector2();
const hitPoint = new THREE.Vector3();
let dragging = false;
let dragX = 0;
let dragY = 0;

function pointerOnTable(e: PointerEvent | MouseEvent) {
  const rect = canvas.getBoundingClientRect();
  mouseNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(mouseNdc, camera);
  return raycaster.ray.intersectPlane(tablePlane, hitPoint) ? { x: hitPoint.x, z: hitPoint.z } : null;
}

function effectiveCam(): CamMode {
  return placing && isMyTurn() ? "top" : camMode;
}

function aimAt(x: number, z: number) {
  const c = latest?.balls[0];
  if (!c) return;
  const dx = x - c[1];
  const dz = z - c[2];
  if (Math.hypot(dx, dz) > 0.01) aim.angle = Math.atan2(dz, dx);
}

function confirmPlacement() {
  if (!placing || !place.valid || !room) return;
  room.send("placeCue", { x: place.x, z: place.z, final: true });
  placing = false;
  playSfx("place");
}

canvas.addEventListener("pointerdown", (e) => {
  if ((!room && !devWalk) || paused || e.button !== 0) return;
  if (freeCam.active) {
    freeCam.requestLock();
    if (!freeCam.locked) {
      dragging = true;
      dragX = e.clientX;
      dragY = e.clientY;
    }
    return;
  }
  if (isMyTurn() && !shotSent) {
    if (placing) {
      const p = pointerOnTable(e);
      if (p) updatePlacement(p.x, p.z);
      confirmPlacement();
      return;
    }
    if (effectiveCam() === "top") {
      const p = pointerOnTable(e);
      if (p) aimAt(p.x, p.z);
    }
  }
  dragging = true;
  dragX = e.clientX;
  dragY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", (e) => {
  if (freeCam.active) {
    if (freeCam.locked) freeCam.look(e.movementX, e.movementY);
    else if (dragging) {
      freeCam.look(e.clientX - dragX, e.clientY - dragY);
      dragX = e.clientX;
      dragY = e.clientY;
    }
    return;
  }
  const mine = isMyTurn() && !shotSent;
  if (mine && placing) {
    const p = pointerOnTable(e);
    if (p) updatePlacement(p.x, p.z);
    return;
  }
  if (!dragging) return;
  const dx = e.clientX - dragX;
  const dy = e.clientY - dragY;
  dragX = e.clientX;
  dragY = e.clientY;
  if (effectiveCam() === "top") {
    if (mine) {
      const p = pointerOnTable(e);
      if (p) aimAt(p.x, p.z);
    }
    return;
  }
  const fine = actionDown("fine") ? 0.12 : 1;
  if (mine) aim.angle = wrapAngle(aim.angle + dx * 0.0035 * fine);
  camPitch = Math.max(0.08, Math.min(1.35, camPitch + dy * 0.004));
});

const endDrag = () => (dragging = false);
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    camDist = Math.max(0.35, Math.min(3.2, camDist * (1 + Math.sign(e.deltaY) * 0.1)));
  },
  { passive: false },
);

function updatePlacement(x: number, z: number) {
  const s = latest;
  const m = s?.match;
  if (!s || !m) return;
  const t = tableFromSnapshot(s);
  t.balls[0].on = false;
  const c = clampCuePlacement(t, x, z, m.kitchen);
  place.x = c.x;
  place.z = c.z;
  place.valid = canPlaceCue(t, c.x, c.z, m.kitchen);
}

// Barra de força (mouse) e efeito
const powerEl = $("power");
powerEl.addEventListener("pointerdown", (e) => {
  if (!isMyTurn() || placing || shotSent || paused) return;
  e.preventDefault();
  startCharging();
});
window.addEventListener("pointerup", () => {
  if (charging && chargingByMouse) releaseShot();
});

let chargingByMouse = false;
function startCharging(byMouse = true) {
  charging = true;
  chargingByMouse = byMouse;
  chargeT = 0;
  aim.power = 0;
}

function stopCharging(keepPower: boolean) {
  charging = false;
  chargingByMouse = false;
  if (!keepPower) aim.power = 0;
}

function releaseShot() {
  if (!charging) return;
  const p = aim.power;
  stopCharging(true);
  if (!room || !isMyTurn() || placing || p < 0.015) {
    aim.power = 0;
    return;
  }
  room.send("shoot", { ...aim, power: p });
  shotSent = true;
}

const spinEl = $("spin");
let spinDrag = false;
function setSpinFromPointer(e: PointerEvent) {
  const r = spinEl.getBoundingClientRect();
  let x = ((e.clientX - r.left) / r.width) * 2 - 1;
  let y = -(((e.clientY - r.top) / r.height) * 2 - 1);
  const l = Math.hypot(x, y);
  if (l > 0.85) {
    x *= 0.85 / l;
    y *= 0.85 / l;
  }
  aim.spinX = x / 0.85;
  aim.spinY = y / 0.85;
}
spinEl.addEventListener("pointerdown", (e) => {
  if (!isMyTurn()) return;
  spinDrag = true;
  spinEl.setPointerCapture(e.pointerId);
  setSpinFromPointer(e);
  playSfx("chalk");
});
spinEl.addEventListener("pointermove", (e) => spinDrag && setSpinFromPointer(e));
spinEl.addEventListener("pointerup", () => (spinDrag = false));

// ------------------------------------------------------------------ jogadores em volta da mesa

const people = new Map<string, PersonView>();
const OUT_X = HALF_L + 0.21;
const OUT_Z = HALF_W + 0.21;

function personKey(id: string, name: string, character: string, bot: boolean) {
  return `${id}|${name}|${character}|${bot ? 1 : 0}`;
}

/** Ponto fora da mesa, atrás da branca na direção contrária à mira. */
function shooterSpot(cx: number, cz: number, angle: number) {
  const dx = -Math.cos(angle);
  const dz = -Math.sin(angle);
  const tx = dx > 1e-6 ? (OUT_X - cx) / dx : dx < -1e-6 ? (-OUT_X - cx) / dx : Infinity;
  const tz = dz > 1e-6 ? (OUT_Z - cz) / dz : dz < -1e-6 ? (-OUT_Z - cz) / dz : Infinity;
  const t = Math.min(tx, tz) + 0.38;
  return { x: cx + dx * t, z: cz + dz * t };
}

function syncPeople(s: Snapshot | null, time: number, dt: number) {
  const wanted = new Map<string, { id: string; name: string; character: string; bot: boolean; x: number; z: number; face: number; active: boolean; shooter: boolean }>();
  const m = s?.match;
  const inMatch = new Set<string>();
  if (s && m && s.phase !== "lobby") {
    const c = s.balls[0];
    m.seats.forEach((seat, i) => {
      seat.members.forEach((mem, j) => {
        inMatch.add(mem.id);
        const shooter = i === m.turn && mem.id === seat.id && (m.state === "aiming" || m.state === "rolling");
        let x: number;
        let z: number;
        let face: number;
        if (shooter) {
          const ang = isMyTurn(s) ? aim.angle : shownAimAngle;
          const cx = placing && isMyTurn(s) ? place.x : c[1];
          const cz = placing && isMyTurn(s) ? place.z : c[2];
          const p = shooterSpot(cx, cz, ang);
          x = p.x;
          z = p.z;
          face = Math.atan2(Math.cos(ang), Math.sin(ang));
        } else {
          // Cada lado espera no seu canto, um do lado do outro
          x = (i === 0 ? -1 : 1) * (2.7 - j * 0.75);
          z = -2.3 - (j % 2) * 0.4;
          face = Math.atan2(-x, -z);
        }
        wanted.set(mem.id, { id: mem.id, name: mem.name, character: mem.character, bot: mem.bot, x, z, face, active: shooter, shooter });
      });
    });
  }
  // Quem está na fila fica no balcão
  const waiting = (s?.players ?? []).filter((p) => !inMatch.has(p.id));
  waiting.forEach((p, i) => {
    // Bancada na parede da esquerda (x = -5,5), do lado da bateria
    const x = -4.15;
    const z = -0.1 + i * 0.75;
    wanted.set(p.id, { id: p.id, name: p.name, character: p.character, bot: false, x, z, face: Math.atan2(-x, -z * 0.3), active: false, shooter: false });
  });

  // Cria / remove
  const keys = new Map<string, string>();
  for (const w of wanted.values()) keys.set(w.id, personKey(w.id, w.name, w.character, w.bot));
  for (const [k, v] of people) {
    const id = k.split("|")[0];
    if (keys.get(id) !== k) {
      scene.remove(v.root);
      people.delete(k);
    }
  }
  for (const w of wanted.values()) {
    const k = keys.get(w.id)!;
    let v = people.get(k);
    if (!v) {
      v = buildPerson(getCharacter(w.character), w.name, w.bot);
      v.root.position.set(w.x, FLOOR_Y, w.z);
      v.root.rotation.y = w.face;
      scene.add(v.root);
      people.set(k, v);
    }
    const f = 1 - Math.exp(-dt * 6);
    v.root.position.x += (w.x - v.root.position.x) * f;
    v.root.position.z += (w.z - v.root.position.z) * f;
    v.root.position.y = FLOOR_Y;
    v.root.rotation.y += wrapAngle(w.face - v.root.rotation.y) * f;
    v.cue.visible = !w.shooter;
    // Boneco colado na câmera (quem está mirando) some para não tapar a mesa
    const near = Math.hypot(camera.position.x - v.root.position.x, camera.position.z - v.root.position.z) < 0.95 && camera.position.y < 1.6;
    v.root.visible = !near;
    v.nameTag.visible = camera.position.distanceTo(v.root.position) > 1.2;
    v.animate(time, w.active);
  }
}

// ------------------------------------------------------------------ HUD

const hudCache = new Map<string, string>();
function setText(id: string, text: string) {
  if (hudCache.get(id) === text) return;
  hudCache.set(id, text);
  $(id).textContent = text;
}
function setHtml(el: HTMLElement, key: string, html: string) {
  if (hudCache.get(key) === html) return;
  hudCache.set(key, html);
  el.innerHTML = html;
}

function miniBalls(s: Snapshot, m: MatchSnap, seat: number) {
  const g = m.seats[seat].group;
  if (!g) return "";
  const nums = ballsOfGroup(g);
  const parts = nums.map((n) => {
    const on = s.balls[n][3] === 1;
    return `<span class="mini-ball${isStripe(n) ? " stripe" : ""}${on ? "" : " gone"}" style="background-color:${ballColor(n)}"><i>${n}</i></span>`;
  });
  const t = tableFromSnapshot(s);
  if (isOnEight(t, g)) parts.push(`<span class="mini-ball" style="background-color:#111"><i>8</i></span>`);
  return parts.join("");
}

function statusText(s: Snapshot, m: MatchSnap): { text: string; mine: boolean } {
  const shooter = m.seats[m.turn];
  const mine = isMyTurn(s);
  if (m.state === "intro") return { text: `${m.seats[0].name} × ${m.seats[1].name} — ${m.seats[0].name} sai jogando`, mine: false };
  if (m.state === "over") return { text: "", mine: false };
  if (m.state === "rolling") return { text: "", mine: false };
  if (mine) {
    if (placing) return { text: m.kitchen ? "Bola na mão: coloque a branca atrás da linha (clique)" : "Bola na mão: clique na mesa para colocar a branca", mine: true };
    const t = tableFromSnapshot(s);
    const g = shooter.group;
    if (m.breakShot) return { text: "Sua saída! Mire no triângulo e capricha na força", mine: true };
    if (!g) return { text: "Sua vez · mesa aberta (menos a 8)", mine: true };
    if (isOnEight(t, g)) return { text: "Sua vez · agora é a bola 8!", mine: true };
    return { text: `Sua vez · você é das ${GROUP_LABEL[g].toLowerCase()}`, mine: true };
  }
  const team = shooter.label ? ` (${shooter.label})` : "";
  const mySeat = myMatchSeat(s);
  const myTeam = mySeat === m.turn && shooter.label ? " — seu time!" : "";
  return { text: `Vez de ${shooter.name}${team}${shooter.bot ? " (pensando…)" : ""}${myTeam}`, mine: false };
}

function updateHud(s: Snapshot, now: number) {
  const m = s.match;
  if (!m) return;
  for (const i of [0, 1] as const) {
    const seat = m.seats[i];
    const el = $(`seat-${i}`);
    el.classList.toggle("active", m.turn === i && m.state !== "over" && m.state !== "intro");
    const face = el.querySelector<HTMLElement>(".seat-face")!;
    const fs = faceStyle(seat.character);
    if (face.dataset.fs !== fs) {
      face.dataset.fs = fs;
      face.setAttribute("style", fs);
    }
    const crown = seat.streak > 0 ? ` 👑${seat.streak > 1 ? seat.streak : ""}` : "";
    setHtml(el.querySelector(".seat-name")!, `name${i}`, escapeHtml(seat.name + (seat.id === myId ? " (você)" : "")) + crown);
    const grp = seat.group ? GROUP_LABEL[seat.group] : "mesa aberta";
    setHtml(
      el.querySelector(".seat-group")!,
      `group${i}`,
      seat.label
        ? `<b style="color:${TEAM_COLORS[TEAM_NAMES.indexOf(seat.label as (typeof TEAM_NAMES)[number])] ?? "#fff"}">${seat.label}</b> · ${grp}<div class="seat-members">${escapeHtml(seat.members.map((x) => x.name).join(", "))}</div>`
        : grp,
    );
    setHtml(el.querySelector(".seat-balls")!, `balls${i}`, miniBalls(s, m, i));
  }
  const clock = Math.ceil(m.clock);
  const showClock = m.state === "aiming" && !m.seats[m.turn].bot;
  setText("hud-clock", showClock ? String(clock) : "");
  $("hud-clock").classList.toggle("low", showClock && clock <= 10);

  const st = statusText(s, m);
  setText("hud-status", st.text);
  $("hud-status").classList.toggle("mine", st.mine);

  const mine = isMyTurn(s) && !shotSent;
  $("shoot-ui").classList.toggle("hidden", !mine || placing);
  $("power-fill").style.width = `${Math.round(aim.power * 100)}%`;
  const dot = $("spin-dot");
  dot.style.left = `${50 + aim.spinX * 42}%`;
  dot.style.top = `${50 - aim.spinY * 42}%`;
  canvas.classList.toggle("aiming", mine && !placing);
  canvas.classList.toggle("placing", mine && placing);

  const meP = s.players.find((p) => p.id === myId);
  const spect = $("spectating");
  if (meP && !meP.playing && s.phase === "playing") {
    spect.classList.remove("hidden");
    setText("spectating", meP.queue < 2 ? "Você joga a próxima! Assistindo…" : `Você é o ${meP.queue + 1}º da fila. Assistindo…`);
  } else spect.classList.add("hidden");

  $("hud-banner").style.opacity = now < bannerUntil ? "1" : "0";
}

// ------------------------------------------------------------------ câmera

const camPos = new THREE.Vector3(3, 1.6, 2.4);
const camLook = new THREE.Vector3();
const wantPos = new THREE.Vector3();
const wantLook = new THREE.Vector3();
/** Ângulo da última tacada (a câmera de acompanhamento fica do mesmo lado). */
let followAngle = 0;

function topView(out: THREE.Vector3) {
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const byW = (HALF_L + 0.35) / (half * camera.aspect);
  const byH = (HALF_W + 0.35) / half;
  const h = Math.max(byW, byH);
  out.set(0, h, h * 0.02);
  return out;
}

/** Depuração: ?cam=x,y,z,lx,ly,lz fixa a câmera. */
const debugCam = new URLSearchParams(location.search).get("cam")?.split(",").map(Number);

function updateCamera(s: Snapshot | null, time: number, dt: number) {
  if (debugCam?.length === 6) {
    camera.position.set(debugCam[0], debugCam[1], debugCam[2]);
    camera.lookAt(debugCam[3], debugCam[4], debugCam[5]);
    return;
  }
  if (freeCam.active) {
    const ax = aimAxes();
    const strafe = (isDown("KeyD") || isDown("ArrowRight") ? 1 : 0) - (isDown("KeyA") || isDown("ArrowLeft") ? 1 : 0);
    const run = isDown("ShiftLeft") || isDown("ShiftRight");
    const block = paused || settingsOpen();
    freeCam.update(dt, block ? 0 : ax.spin, block ? 0 : strafe, run, camera);
    camPos.copy(camera.position);
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    camLook.copy(camera.position).add(fwd);
    setListener(camera.position.x, camera.position.z, Math.atan2(fwd.x, fwd.z), true);
    return;
  }
  const m = s?.match;
  const mode = effectiveCam();
  if (!s || !m || s.phase === "lobby") {
    // Passeio em volta da mesa
    const a = time * 0.08;
    wantPos.set(Math.cos(a) * 3.1, 1.5, Math.sin(a) * 2.5);
    wantLook.set(0, -0.1, 0);
  } else if (mode === "top") {
    topView(wantPos);
    wantLook.set(0, 0, 0);
  } else {
    const c = s.balls[0];
    const mine = isMyTurn(s);
    const cx = mine && placing ? place.x : c[1];
    const cz = mine && placing ? place.z : c[2];
    if (m.state === "aiming") {
      const ang = mine ? aim.angle : shownAimAngle;
      followAngle = ang;
      const dist = mine ? camDist : Math.max(1.4, camDist + 0.5);
      const pitch = mine ? camPitch : Math.max(0.45, camPitch);
      const dx = Math.cos(ang);
      const dz = Math.sin(ang);
      wantPos.set(cx - dx * dist * Math.cos(pitch), R + dist * Math.sin(pitch), cz - dz * dist * Math.cos(pitch));
      wantLook.set(cx + dx * 0.3, 0, cz + dz * 0.3);
    } else {
      // Bolas rolando / intro / fim: visão alta do lado de quem tacou
      const dx = Math.cos(followAngle);
      const dz = Math.sin(followAngle);
      wantPos.set(-dx * 2.2, 2.1, -dz * 1.6);
      wantLook.set(c[1] * 0.35, 0, c[2] * 0.35);
    }
  }
  const k = 1 - Math.exp(-dt * (s?.match?.state === "aiming" ? 10 : 3));
  camPos.lerp(wantPos, k);
  camLook.lerp(wantLook, k);
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  setListener(camera.position.x, camera.position.z, Math.atan2(fwd.x, fwd.z), true);
}

/**
 * Taco passando colado na câmera (mirando de perto): fica translúcido para não tapar a mesa.
 * Usa a distância da câmera até o segmento do taco.
 */
function cueOpacity(cx: number, cz: number, ang: number, gap: number) {
  const dx = Math.cos(ang);
  const dz = Math.sin(ang);
  const back = R + gap;
  const ax = cx - dx * back;
  const az = cz - dz * back;
  const ay = R;
  const bx = ax - dx * 1.45;
  const bz = az - dz * 1.45;
  const by = R + 0.15;
  const p = camera.position;
  const ex = bx - ax;
  const ey = by - ay;
  const ez = bz - az;
  let t = ((p.x - ax) * ex + (p.y - ay) * ey + (p.z - az) * ez) / (ex * ex + ey * ey + ez * ez);
  t = Math.max(0, Math.min(1, t));
  const d = Math.hypot(p.x - (ax + ex * t), p.y - (ay + ey * t), p.z - (az + ez * t));
  return Math.max(0.22, Math.min(1, (d - 0.06) / 0.35));
}

// ------------------------------------------------------------------ loop

let lastFrame = performance.now();

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = now / 1000;
  const s = latest;
  const m = s?.match ?? null;
  const mine = isMyTurn(s) && !shotSent && !paused && !settingsOpen();

  // ---------------------------------------------------------- controles
  // Pod no pátio (lido antes de limpar as teclas de quem não está jogando)
  const fp = freeCam.position;
  const inPatio = freeCam.active && fp.x > bar.patio.x0 && fp.x < bar.patio.x1 && fp.z > bar.patio.z0 && fp.z < bar.patio.z1;
  const vapePressed = consumePress("KeyF") && inPatio && !paused && !settingsOpen();
  const canWalk = !!room && s?.phase === "playing" && !isMyTurn(s) && !paused && !settingsOpen();
  if (devWalk) {
    if (consumeAction("walk")) stopDevWalk();
    else {
      const p = camera.position;
      setText("dev-walk-pos", `x ${p.x.toFixed(2)} · z ${p.z.toFixed(2)}`);
    }
  } else if (consumeAction("walk") && !settingsOpen()) {
    if (freeCam.active) {
      freeCam.exit();
      banner("De volta à mesa", 1200);
    } else if (canWalk) {
      freeCam.enter(camera);
      banner("Andando pelo bar: WASD anda, mouse olha (clique), Shift corre, P volta", 3500);
    }
  }
  if (!devWalk && freeCam.active && (isMyTurn(s) || s?.phase !== "playing")) {
    freeCam.exit();
    if (isMyTurn(s)) banner("Sua vez!", 1500);
  }
  if (consumeAction("camera") && room && !settingsOpen() && !freeCam.active) {
    camMode = camMode === "3d" ? "top" : "3d";
    store.set("sinuca-cam", camMode);
  }
  if (mine && m) {
    const ax = aimAxes();
    const fine = actionDown("fine");
    if (placing) {
      if (ax.turn || ax.spin) updatePlacement(place.x + ax.turn * 0.6 * dt, place.z - ax.spin * 0.6 * dt);
      if (consumeAction("shoot") || consumePress("Enter")) confirmPlacement();
      consumeRelease("shoot");
    } else {
      if (ax.turn) aim.angle = wrapAngle(aim.angle + ax.turn * (fine ? 0.06 : 0.75) * dt);
      if (ax.spin) aim.spinY = Math.max(-1, Math.min(1, aim.spinY + ax.spin * 1.4 * dt));
      if (actionDown("spinLeft")) aim.spinX = Math.max(-1, aim.spinX - 1.4 * dt);
      if (actionDown("spinRight")) aim.spinX = Math.min(1, aim.spinX + 1.4 * dt);
      const l = Math.hypot(aim.spinX, aim.spinY);
      if (l > 1) {
        aim.spinX /= l;
        aim.spinY /= l;
      }
      if (consumeAction("resetSpin")) {
        aim.spinX = 0;
        aim.spinY = 0;
      }
      if (consumeAction("replace") && m.ballInHand) {
        placing = true;
        updatePlacement(s!.balls[0][1], s!.balls[0][2]);
      }
      if (consumeAction("shoot")) startCharging(false);
      if (charging) {
        chargeT += dt;
        // Vai e volta: 1,3 s até a força máxima
        const ph = (chargeT / 1.3) % 2;
        aim.power = ph < 1 ? ph : 2 - ph;
        if (!chargingByMouse && (consumeRelease("shoot") || !actionDown("shoot"))) releaseShot();
      } else consumeRelease("shoot");
    }
    // Manda a mira para os outros verem (15x por segundo, só quando muda)
    if (room) {
      const key = `${aim.angle.toFixed(4)}|${aim.power.toFixed(3)}|${aim.spinX.toFixed(2)}|${aim.spinY.toFixed(2)}`;
      if (key !== lastAimKey && now - lastAimSent > 66) {
        lastAimKey = key;
        lastAimSent = now;
        room.send("aim", aim);
      }
      if (placing && place.valid && now - lastPlaceSent > 66) {
        lastPlaceSent = now;
        room.send("placeCue", { x: place.x, z: place.z, final: false });
      }
    }
  } else {
    clearPresses();
  }

  // Mira dos outros: suaviza
  if (m) {
    const target = isMyTurn(s) ? aim.angle : m.aim.angle;
    shownAimAngle += wrapAngle(target - shownAimAngle) * (1 - Math.exp(-dt * 12));
  }

  // ---------------------------------------------------------- bolas
  const balls = interpolatedBalls(now - INTERP_DELAY);
  if (balls) {
    balls.forEach((b, i) => {
      let { x, z, on } = b;
      if (i === 0 && placing && isMyTurn(s)) {
        x = place.x;
        z = place.z;
        on = true;
      }
      placeBall(ballViews[i], x, z, on, dt);
    });
  }

  // ---------------------------------------------------------- taco e linha de mira
  const aiming = !!m && m.state === "aiming" && s!.phase === "playing";
  const showPlace = aiming && isMyTurn(s) && placing;
  placeGhost.visible = placeRing.visible = showPlace;
  kitchen.visible = aiming && !!m?.ballInHand && !!m?.kitchen;
  if (showPlace) {
    placeGhost.position.set(place.x, R, place.z);
    placeRing.position.set(place.x, 0.002, place.z);
    (placeRing.material as THREE.MeshBasicMaterial).color.set(place.valid ? "#39d353" : "#ff3b30");
  }
  const cueBall = ballViews[0].mesh.position;
  if (aiming && !showPlace && ballViews[0].on) {
    const shooter = m!.seats[m!.turn];
    const ch = getCharacter(shooter.character);
    cue.setCharacter(ch.id);
    const ang = isMyTurn(s) ? aim.angle : shownAimAngle;
    const power = isMyTurn(s) ? aim.power : m!.aim.power;
    poseCue(cue, cueBall.x, cueBall.z, ang, 0.012 + power * 0.28);
    cue.root.visible = true;
    cue.setOpacity(cueOpacity(cueBall.x, cueBall.z, ang, 0.012 + power * 0.28));
    const t = tableFromSnapshot(s!, cueBall.x, cueBall.z);
    const trace = traceAim(t, ang);
    if (s!.aimGuide === "sem") guide.update(0, 0, null, false, "#fff");
    else guide.update(cueBall.x, cueBall.z, trace, s!.aimGuide === "curta", isMyTurn(s) ? "#ffffff" : ch.color);
  } else if (strike.t > 0 && now - strike.t < 700) {
    // Batida: o taco vai pra frente e some
    const k = (now - strike.t) / 1000;
    const gap = k < 0.06 ? strike.fromGap * (1 - k / 0.06) - 0.01 * (k / 0.06) : -0.01;
    poseCue(cue, strike.x, strike.z, strike.angle, gap);
    cue.root.visible = true;
    cue.setOpacity(cueOpacity(strike.x, strike.z, strike.angle, gap));
    guide.update(0, 0, null, false, "#fff");
  } else {
    cue.root.visible = false;
    guide.update(0, 0, null, false, "#fff");
  }

  syncPeople(s, time, dt);
  updateCamera(s, time, dt);
  vape.update(dt, inPatio, vapePressed);
  const vp = vape.prompt(inPatio);
  setText("vape-prompt", vp ?? "");
  $("vape-prompt").classList.toggle("hidden", !vp);
  if (s && m && s.phase !== "lobby") updateHud(s, now);
  bar.fixture.visible = camera.position.y < 0.95;
  bar.animate(time);
  renderer.render(scene, camera);
}

/** Mesa arrumada para o fundo do menu (antes de entrar na sala). */
function menuTable() {
  const balls: Snapshot["balls"] = Array.from({ length: 16 }, (_, n) => [n, 0, 0, 1]);
  balls[0] = [0, HEAD_SPOT.x, HEAD_SPOT.z, 1];
  for (const r of rackPositions()) balls[r.n] = [r.n, r.x, r.z, 1];
  const s: Snapshot = { phase: "lobby", timer: 0, difficulty: DEFAULT_DIFFICULTY, aimGuide: DEFAULT_AIM_GUIDE, mode: DEFAULT_GAME_MODE, players: [], match: null, balls, sounds: [] };
  snapshots.length = 0;
  snapshots.push({ t: performance.now(), s });
}
menuTable();

requestAnimationFrame(frame);
