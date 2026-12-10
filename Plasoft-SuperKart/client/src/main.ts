import * as THREE from "three";
import { Client, type Room } from "@colyseus/sdk";
import {
  buildTrack,
  CHARACTERS,
  getCharacter,
  ITEM_TUNING,
  ITEMS,
  type ItemType,
  MAX_RACERS,
  LAPS,
  MIN_LAPS,
  MAX_LAPS,
  DIFFICULTIES,
  DEFAULT_DIFFICULTY,
  DEFAULT_RACERS,
  newKartPhysics,
  kartVelocity,
  DEFAULT_TRACK,
  getTrackDef,
  TRACKS,
  SERVER_PORT,
  SPEED_TO_KMH,
  nearestIndex,
  queryTrack,
  inWater,
  stepKart,
  resolveKartContact,
  EMPTY_INPUT,
  type GameEvent,
  type InputState,
  type KartPhysics,
  type KartSnap,
  type Snapshot,
} from "@plasoft/shared";
import { animateShield, animateSmoke, animateSplash, buildKart, CHASE_CAMERA, type KartView } from "./kartModel";
import { portrait } from "./portraits";
import { ALL_ITEM_ICONS, itemIconHtml } from "./itemIcons";
import { showcase } from "./showcase";
import { getVolumes, playSfx, setListener, setMusic, setVolumes, unlockAudio, updateEngine, type Sfx, type Volumes } from "./audio";
import { buildWorld } from "./world";
import {
  ACTIONS,
  captureNextKey,
  clearPresses,
  consumeAction,
  getBinding,
  keyLabel,
  readInput,
  resetBindings,
  RESERVED_KEYS,
  sameInput,
  setBinding,
  type Action,
} from "./input";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ------------------------------------------------------------------ cena

let track = buildTrack(getTrackDef(DEFAULT_TRACK));
const canvas = $<HTMLCanvasElement>("game");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1400);
let world = buildWorld(scene, track);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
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

let selectedChar = getCharacter(store.get("psk-char") ?? "").id;
const nameInput = $<HTMLInputElement>("name");
nameInput.value = store.get("psk-name") ?? "";

/** Grade de pilotos. `takenBy` mostra quem (outros jogadores) já está com cada piloto. */
function renderCharacterGrid(box: HTMLElement, current: string, onPick: (id: string) => void, takenBy: Map<string, string[]> = new Map()) {
  box.innerHTML = "";
  for (const c of CHARACTERS) {
    const el = document.createElement("div");
    el.className = "char" + (c.id === current ? " selected" : "");
    const who = takenBy.get(c.id);
    el.innerHTML =
      `<div class="face" style="border-color:${c.kartColor};background-color:${c.kartColor}33;background-image:url('${portrait(c.id)}')"></div><b>${c.name}</b>` +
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

// Navegadores só liberam som depois de um clique/tecla: destrava no primeiro gesto
function firstGesture() {
  unlockAudio();
  if (!room) setMusic("lobby");
}
window.addEventListener("pointerdown", firstGesture, { once: true });
window.addEventListener("keydown", firstGesture, { once: true });
// Clique nos botões e pilotos
document.addEventListener("click", (e) => {
  if ((e.target as HTMLElement).closest(".btn, .char, .bind-btn")) playSfx("click");
});

// Volumes nas configurações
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
  // Solta o controle: toca um efeito de exemplo
  input.onchange = () => playSfx(key === "music" ? "lap" : "pickup");
}

/** Som de cada item quando é usado. */
const USE_SFX: Record<ItemType, Sfx> = { bola: "throw", banana: "banana", cafe: "coffee", narguile: "narguile", trello: "trello", camisinha: "shield" };

/** Sons dos eventos de TODOS os karts (os dos outros saem posicionados). */
function eventSound(e: GameEvent) {
  const s = latest;
  const isMe = e.kartId === myId;
  const k = s?.karts.find((x) => x.id === e.kartId);
  const pos = isMe || !k ? undefined : { x: k.x, z: k.z };
  switch (e.type) {
    case "use":
      if (e.item) playSfx(USE_SFX[e.item], { pos, volume: isMe ? 1 : 0.8 });
      break;
    case "pickup":
      playSfx("pickup", { pos, volume: isMe ? 1 : 0.5 });
      break;
    case "hit":
      playSfx(e.item === "trello" ? "hitTask" : "hit", { pos });
      break;
    case "block":
      playSfx("block", { pos });
      break;
    case "bump":
      // O servidor manda um evento para cada envolvido humano: toca só o meu
      if (isMe) playSfx("bump", { strength: e.count ?? 10 });
      break;
    case "smoke":
      if (isMe) playSfx("cough");
      break;
    case "lap":
      if (isMe) playSfx(s && k && k.lap + 1 >= s.laps ? "finalLap" : "lap");
      break;
    case "finish":
      if (isMe) playSfx("finish");
      break;
  }
}

let lastCountdown = -1;
let lastRouletteIcon = -1;
let wasRolling = false;
let lastWarningBeep = 0;

// ------------------------------------------------------------------ rede

let room: Room | null = null;
let myId = "";
const snapshots: { t: number; s: Snapshot }[] = [];
let latest: Snapshot | null = null;
let rtt = 20;
let pingTimer = 0;
let leaving = false;
/**
 * Atraso de interpolação dos outros karts e itens (ms). Snapshots chegam a cada ~33 ms;
 * em rede local 55 ms basta e deixa o que você vê mais perto do que o servidor está simulando.
 */
const INTERP_DELAY = 55;
/** Última vez (performance.now) que a predição viu meu kart encostado em outro. */
let lastContactAt = -Infinity;

$("join").onclick = join;
nameInput.addEventListener("keydown", (e) => e.key === "Enter" && join());

async function join() {
  unlockAudio();
  const name = nameInput.value.trim() || getCharacter(selectedChar).name;
  store.set("psk-name", name);
  store.set("psk-char", selectedChar);
  $("menu-error").textContent = "Conectando…";
  try {
    const client = new Client(`${location.protocol}//${location.hostname}:${SERVER_PORT}`);
    room = await client.joinOrCreate("race", { name, character: selectedChar });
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
  room.onMessage("event", (e: GameEvent) => {
    eventSound(e);
    onEvent(e);
  });
  room.onMessage("pong", (t: number) => (rtt = rtt * 0.8 + (performance.now() - t) * 0.2));
  room.onLeave(() => {
    room = null;
    setMusic("lobby");
    clearInterval(pingTimer);
    clearRace();
    snapshots.length = 0;
    latest = null;
    lastPhase = "";
    lobbyKey = "";
    lapsSynced = false;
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

const racersSelect = $<HTMLSelectElement>("racers");
$("start").onclick = () => room?.send("start", { racers: Number(racersSelect.value) });
const lapsSelect = $<HTMLSelectElement>("laps");
for (let n = MIN_LAPS; n <= MAX_LAPS; n++) lapsSelect.add(new Option(n === 1 ? "1 volta" : `${n} voltas`, String(n)));
lapsSelect.value = store.get("psk-laps") ?? String(LAPS);
lapsSelect.onchange = () => {
  store.set("psk-laps", lapsSelect.value);
  room?.send("setLaps", { laps: Number(lapsSelect.value) });
};
let lapsSynced = false;
const trackSelect = $<HTMLSelectElement>("track");
for (const t of TRACKS) trackSelect.add(new Option(t.name, t.id));
trackSelect.value = TRACKS.some((t) => t.id === store.get("psk-track")) ? store.get("psk-track")! : DEFAULT_TRACK;
trackSelect.onchange = () => {
  store.set("psk-track", trackSelect.value);
  room?.send("setTrack", { track: trackSelect.value });
};
const difficultySelect = $<HTMLSelectElement>("difficulty");
for (const d of DIFFICULTIES) difficultySelect.add(new Option(d.label, d.id));
difficultySelect.value = DIFFICULTIES.some((d) => d.id === store.get("psk-difficulty")) ? store.get("psk-difficulty")! : DEFAULT_DIFFICULTY;
difficultySelect.onchange = () => {
  store.set("psk-difficulty", difficultySelect.value);
  room?.send("setDifficulty", { difficulty: difficultySelect.value });
};
$("back-lobby").onclick = () => room?.send("backToLobby");
$("lan-url").textContent = location.host;

let lobbyKey = "";

function pickInLobby(id: string) {
  selectedChar = id;
  store.set("psk-char", id);
  room?.send("setCharacter", { character: id });
  // Mostra a escolha na hora; o servidor confirma no próximo snapshot
  lobbyKey = "";
  if (latest) {
    const me = latest.players.find((p) => p.id === myId);
    if (me) me.character = id;
    renderLobby(latest);
  }
}

function renderLobby(s: Snapshot) {
  const me = s.players.find((p) => p.id === myId);
  const key = JSON.stringify(s.players);
  if (key !== lobbyKey) {
    lobbyKey = key;
    $("lobby-players").innerHTML = s.players
      .map((p) => {
        const c = getCharacter(p.character);
        const mine = p.id === myId;
        return `<li class="${mine ? "me" : ""}"><span class="face-mini" style="border-color:${c.kartColor};background-color:${c.kartColor}33;background-image:url('${portrait(c.id)}')"></span>${escapeHtml(p.name)} <small>(${c.name})</small>${mine ? '<span class="you-tag">você</span>' : ""}${p.host ? '<span class="badge">anfitrião</span>' : ""}</li>`;
      })
      .join("");
    const takenBy = new Map<string, string[]>();
    for (const p of s.players) {
      if (p.id === myId) continue;
      takenBy.set(p.character, [...(takenBy.get(p.character) ?? []), p.name]);
    }
    renderCharacterGrid($("lobby-characters"), me?.character ?? selectedChar, pickInLobby, takenBy);
    showcase($("lobby-showcase"), me?.character ?? selectedChar);
  }
  $("host-controls").classList.toggle("hidden", !me?.host);
  // Anfitrião: manda a escolha salva assim que vira anfitrião; os outros só veem
  if (me?.host && !lapsSynced) {
    lapsSynced = true;
    if (Number(lapsSelect.value) !== s.laps) room?.send("setLaps", { laps: Number(lapsSelect.value) });
    if (difficultySelect.value !== s.difficulty) room?.send("setDifficulty", { difficulty: difficultySelect.value });
    if (trackSelect.value !== s.track) room?.send("setTrack", { track: trackSelect.value });
  } else if (!me?.host) {
    lapsSynced = false;
  }
  const diffLabel = DIFFICULTIES.find((d) => d.id === s.difficulty)?.label ?? "";
  $("lobby-laps").textContent = `${getTrackDef(s.track).name} · ${s.laps} ${s.laps === 1 ? "volta" : "voltas"} · bots no ${diffLabel}`;
  $("lobby-wait").classList.toggle("hidden", !!me?.host);
  // Opções de quantidade de karts
  const min = Math.max(1, s.players.length);
  if (racersSelect.dataset.min !== String(min)) {
    const prev = Number(racersSelect.value) || DEFAULT_RACERS;
    racersSelect.innerHTML = "";
    for (let n = min; n <= MAX_RACERS; n++) racersSelect.add(new Option(n === min && n === s.players.length ? `${n} (sem bots)` : String(n), String(n)));
    racersSelect.value = String(Math.max(min, Math.min(MAX_RACERS, prev)));
    racersSelect.dataset.min = String(min);
  }
}

function renderResults(s: Snapshot) {
  const rows = [...s.karts]
    .sort((a, b) => a.place - b.place)
    .map(
      (k) =>
        `<tr class="${k.id === myId ? "me" : ""}"><td>${k.place}º</td><td>${escapeHtml(k.name)}${k.bot ? " 🤖" : ""}</td><td>${k.finished ? formatTime(k.finishTime) : "—"}</td></tr>`,
    )
    .join("");
  const table = $("results-table");
  if (table.innerHTML !== rows) table.innerHTML = rows;
  $("results-timer").textContent = `Voltando ao lobby em ${Math.ceil(s.timer)}s`;
  const me = s.players.find((p) => p.id === myId);
  $("back-lobby").classList.toggle("hidden", !me?.host);
}

function escapeHtml(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function formatTime(t: number) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}

// ------------------------------------------------------------------ pausa e configurações

let paused = false;
let waitingAction: Action | null = null;

function setPaused(v: boolean) {
  paused = v;
  $("pause").classList.toggle("hidden", !v);
  const me = latest?.players.find((p) => p.id === myId);
  $("pause-lobby").classList.toggle("hidden", !me?.host);
}

function settingsOpen() {
  return !$("settings").classList.contains("hidden");
}

function openSettings() {
  $("settings").classList.remove("hidden");
  $("binds-msg").textContent = "Clique numa tecla para trocar. Movimento é fixo.";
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
      $("binds-msg").textContent = `${keyLabel(code)} é tecla de movimento e não pode ser usada.`;
    } else {
      const before = ACTIONS.find((x) => x.id !== a && getBinding(x.id) === code);
      setBinding(a, code);
      $("binds-msg").textContent = before
        ? `Trocado: "${before.label}" agora usa ${keyLabel(getBinding(before.id))}.`
        : "Salvo!";
    }
    clearPresses();
    renderBinds();
  });
}

function renderControlsHint() {
  const k = (a: Action) => `<kbd>${escapeHtml(keyLabel(getBinding(a)))}</kbd>`;
  $("controls-actions").innerHTML = `${k("item")} item · ${k("lookBack")} olhar pra trás · <kbd>Esc</kbd> pausa`;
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

window.addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || e.repeat) return;
  if (settingsOpen()) return closeSettings();
  if (room && latest && (latest.phase === "countdown" || latest.phase === "racing")) setPaused(!paused);
});

// ------------------------------------------------------------------ estado do jogo

const kartViews = new Map<string, KartView>();
const objectViews = new Map<number, THREE.Object3D>();
let local: KartPhysics | null = null;
/** Giro atual (rad/s) da predição do meu kart: o snapshot chega atrasado e é avançado com ele. */
let localYawRate = 0;
let lastPhase = "";
let lastSentInput: InputState = { ...EMPTY_INPUT };
let lastInputSent = 0;
let bannerUntil = 0;
/** Tremida da câmera depois de uma batida forte (0..1). */
let shake = 0;
/** Nível da fumaça na minha tela (0..1, suavizado). */
let smokeLevel = 0;
const baseFog = { color: new THREE.Color(), near: 0, far: 0, bg: new THREE.Color() };
const smokeColor = new THREE.Color("#9a9a9a");

function myKart(s: Snapshot | null) {
  return s?.karts.find((k) => k.id === myId);
}

function onSnapshot(s: Snapshot) {
  latest = s;
  useTrack(s.track);

  // Troca de fase
  if (s.phase !== lastPhase) {
    if (s.phase === "lobby") {
      showScreen("lobby");
      setPaused(false);
      lobbyKey = "";
      clearRace();
    } else if (s.phase === "countdown" || s.phase === "racing") {
      showScreen("game");
    } else if (s.phase === "results") {
      showScreen("results");
      setPaused(false);
    }
    if (s.phase === "racing" && lastPhase === "countdown") {
      banner("VAI!", 1000);
      playSfx("go");
    }
    setMusic(s.phase === "racing" ? "race" : s.phase === "countdown" ? "off" : "lobby");
    lastPhase = s.phase;
  }
  if (s.phase === "lobby") renderLobby(s);
  if (s.phase === "results") renderResults(s);

  syncKartViews(s);

  // Correção suave da predição do meu kart
  const mine = myKart(s);
  if (!mine) {
    local = null;
    return;
  }
  if (!local || s.phase === "countdown") {
    local = newKartPhysics(mine.x, mine.z, mine.heading, nearestIndex(track, mine.x, mine.z));
    return;
  }
  const lead = (rtt / 2 + 1000 / 60) / 1000;
  const [mvx, mvz] = kartVelocity(mine);
  const ex = mine.x + mvx * lead;
  const ez = mine.z + mvz * lead;
  // Na curva o heading do servidor está atrasado: avança com o giro atual, senão a correção
  // "puxa o volante de volta" a cada snapshot e a curva fica travando.
  const eh = mine.heading + localYawRate * lead;
  const err = Math.hypot(local.x - ex, local.z - ez);
  // Encostado em outro kart, a predição bate no kart que aparece na tela (um pouco atrasado):
  // quem manda é o servidor, então corrige mais forte para não acumular diferença e "pular".
  const touching = performance.now() - lastContactAt < 300;
  const blend = touching ? 0.4 : 0.15;
  if (err > 6) {
    local.x = ex;
    local.z = ez;
    local.heading = eh;
    local.speed = mine.speed;
    local.slip = mine.slip;
    // Busca perto de onde a predição estava: no cruzamento do 8 a busca global poderia
    // escolher o outro andar (ponte × embaixo dela)
    local.trackIndex = queryTrack(track, ex, ez, local.trackIndex, 80).index;
  } else {
    local.x += (ex - local.x) * blend;
    local.z += (ez - local.z) * blend;
    local.heading += wrapAngle(eh - local.heading) * blend;
    local.speed += (mine.speed - local.speed) * (touching ? 0.3 : 0.1);
    local.slip += (mine.slip - local.slip) * (touching ? 0.3 : 0.1);
    if (touching) {
      local.pushX += (mine.pushX - local.pushX) * 0.3;
      local.pushZ += (mine.pushZ - local.pushZ) * 0.3;
    }
  }
  if (mine.spin > local.spin + 0.15) {
    local.spin = mine.spin;
    local.speed = mine.speed;
    local.boost = mine.boost; // item corta o turbo
  }
  if (mine.boost > local.boost + 0.15) local.boost = mine.boost;
  // Levou um empurrão no servidor que a predição não viu (ex.: alguém no café bateu em mim)
  if (Math.hypot(mine.pushX, mine.pushZ) > Math.hypot(local.pushX, local.pushZ) + 2) {
    local.pushX = mine.pushX;
    local.pushZ = mine.pushZ;
    if (mine.speed < local.speed - 3) local.speed = mine.speed;
  }
}

/**
 * Predição das batidas: os outros karts viram obstáculos EXATAMENTE onde aparecem
 * na tela (mesma interpolação do desenho). Antes eles eram extrapolados para o futuro e
 * dava para "bater" num kart que ainda estava metros à frente do que você via.
 */
function predictContacts(me: KartPhysics, s: Snapshot, now: number) {
  const renderT = now - INTERP_DELAY;
  for (const snap of s.karts) {
    if (snap.id === myId || snap.finished) continue;
    const k = interpolatedKart(snap.id, renderT);
    if (!k) continue;
    const other: KartPhysics = {
      x: k.x,
      z: k.z,
      heading: k.heading,
      speed: k.speed,
      trackIndex: 0,
      spin: k.spin,
      boost: k.boost,
      offroad: false,
      pushX: k.pushX,
      pushZ: k.pushZ,
      slip: k.slip,
      drive: k.drive,
      y: k.y,
    };
    if (resolveKartContact(me, other, false)) lastContactAt = now;
  }
}

function clearRace() {
  $("hud-log").replaceChildren();
  for (const v of kartViews.values()) scene.remove(v.root);
  kartViews.clear();
  for (const o of objectViews.values()) scene.remove(o);
  objectViews.clear();
  local = null;
}

function syncKartViews(s: Snapshot) {
  const ids = new Set(s.karts.map((k) => k.id));
  for (const [id, v] of kartViews) {
    if (!ids.has(id)) {
      scene.remove(v.root);
      kartViews.delete(id);
    }
  }
  for (const k of s.karts) {
    if (!kartViews.has(k.id)) {
      const v = buildKart(k.character, k.name, k.bot);
      v.root.position.set(k.x, 0, k.z);
      v.root.rotation.y = k.heading;
      if (k.id === myId) v.nameTag.visible = false;
      scene.add(v.root);
      kartViews.set(k.id, v);
    }
  }
}

// ------------------------------------------------------------------ log de itens (embaixo do minimapa)

const LOG_MAX = 5;
const LOG_MS = 7000;

/** Nome do piloto, na cor do kart dele ("você" para o meu). */
function logName(id: string | undefined): HTMLElement {
  const b = document.createElement("b");
  const k = latest?.karts.find((x) => x.id === id);
  b.textContent = id === myId ? "Você" : k?.name ?? "Alguém";
  if (k && id !== myId) b.style.color = getCharacter(k.character).kartColor;
  return b;
}

/** Adiciona uma linha montada com nomes (elementos) e textos, sem HTML vindo de fora. */
function logLine(mine: boolean, ...parts: (string | HTMLElement)[]) {
  const list = $("hud-log");
  const li = document.createElement("li");
  if (mine) li.className = "me";
  li.append(...parts);
  list.append(li);
  while (list.children.length > LOG_MAX) list.firstElementChild!.remove();
  setTimeout(() => li.classList.add("fade"), LOG_MS);
  setTimeout(() => li.remove(), LOG_MS + 700);
}

/** Registra no log os itens que ferram alguém: quem usou em quem e quem caiu na banana de quem. */
function logEvent(e: GameEvent) {
  const mine = e.kartId === myId || e.byId === myId;
  const victim = () => logName(e.kartId);
  const by = () => logName(e.byId);
  const self = e.byId === e.kartId;
  if (e.type === "hit") {
    if (e.item === "banana") {
      if (self) logLine(mine, "🍌 ", victim(), " caiu na própria banana");
      else logLine(mine, "🍌 ", victim(), " caiu na banana de ", by());
    } else if (e.item === "bola") {
      if (self) logLine(mine, "📄 ", victim(), " levou a própria bola de papel");
      else logLine(mine, "📄 ", by(), " acertou bola de papel em ", victim());
    } else if (e.item === "trello") {
      logLine(mine, "📋 ", by(), " passou uma task para ", victim());
    }
  } else if (e.type === "block") {
    const what = e.item === "banana" ? "a banana" : e.item === "trello" ? "a task" : "a bola";
    logLine(mine, "🎈 A camisinha de ", victim(), ` segurou ${what} de `, by());
  } else if (e.type === "use" && e.item === "narguile" && e.count) {
    logLine(mine, "💨 ", logName(e.kartId), ` jogou fumaça em ${e.count} piloto${e.count > 1 ? "s" : ""}`);
  } else if (e.type === "bump" && e.kartId === myId) {
    // O servidor só manda batida para humanos: registra quando alguém no café passa por cima de mim
    const other = latest?.karts.find((k) => k.id === e.byId);
    const me = myKart(latest);
    if (other && other.boost > 0 && me && me.boost <= 0) logLine(true, "☕ ", logName(e.byId), " passou por cima de ", logName(myId));
  }
}

function onEvent(e: GameEvent) {
  logEvent(e);
  if (e.kartId !== myId) return;
  const s = latest;
  const mine = myKart(s);
  if (e.type === "block") banner("🎈 A camisinha segurou! Estourou, mas te salvou", 1300);
  if (e.type === "use" && e.item === "camisinha") banner("🎈 Protegido! Vestiu a camisinha", 1300);
  if (e.type === "hit") banner(e.item === "trello" ? "📋 Recebeu uma task! 💥" : "Ai! 💥", 1000);
  if (e.type === "use" && e.item === "trello") {
    const t = s?.karts.find((k) => k.id === e.targetId);
    banner(t ? `📋 Task atribuída para ${t.name}!` : "📋 Task sem responsável…", 1400);
  }
  if (e.type === "bump") {
    shake = Math.min(1, Math.max(shake, (e.count ?? 10) / 25));
    const other = s?.karts.find((k) => k.id === e.byId);
    if (other && other.boost > 0 && mine && mine.boost <= 0) banner(`☕💥 ${other.name} passou por cima!`, 1100);
  }
  if (e.type === "smoke") {
    const by = s?.karts.find((k) => k.id === e.byId);
    banner(`💨 ${by ? by.name : "Alguém"} fumou narguilé!`, 1600);
  }
  if (e.type === "use" && e.item === "narguile") {
    banner(e.count ? `💨 Você fumou narguilé! Fumaça em ${e.count} piloto${e.count > 1 ? "s" : ""}` : "💨 Você fumou narguilé… sozinho", 1600);
  }
  if (e.type === "lap" && mine && s) banner(mine.lap + 1 >= s.laps ? "ÚLTIMA VOLTA!" : `Volta ${mine.lap + 1}`, 1400);
  if (e.type === "finish") setTimeout(() => {
    const k = myKart(latest);
    banner(k ? `Chegou em ${k.place}º! 🏁` : "Chegou! 🏁", 3000);
  }, 50);
}

function banner(text: string, ms: number) {
  $("hud-banner").textContent = text;
  bannerUntil = performance.now() + ms;
}

// ------------------------------------------------------------------ interpolação

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function interpolatedKart(id: string, renderT: number): KartSnap | null {
  let a: { t: number; s: Snapshot } | null = null;
  let b: { t: number; s: Snapshot } | null = null;
  for (let i = snapshots.length - 1; i >= 0; i--) {
    if (snapshots[i].t <= renderT) {
      a = snapshots[i];
      b = snapshots[i + 1] ?? null;
      break;
    }
  }
  if (!a) a = snapshots[0];
  const ka = a?.s.karts.find((k) => k.id === id);
  if (!ka) return null;
  const kb = b?.s.karts.find((k) => k.id === id);
  if (!b || !kb) return ka;
  const f = Math.min(1, Math.max(0, (renderT - a.t) / (b.t - a.t || 1)));
  return {
    ...kb,
    x: ka.x + (kb.x - ka.x) * f,
    y: ka.y + (kb.y - ka.y) * f,
    z: ka.z + (kb.z - ka.z) * f,
    heading: ka.heading + wrapAngle(kb.heading - ka.heading) * f,
    speed: ka.speed + (kb.speed - ka.speed) * f,
  };
}

// ------------------------------------------------------------------ itens no mundo

/** Textura do cartão de task (desenhada no canvas, frente e verso iguais). */
let taskTexture: THREE.CanvasTexture | null = null;
function getTaskTexture() {
  if (taskTexture) return taskTexture;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 192;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1868db";
  g.beginPath();
  g.roundRect(0, 0, 256, 192, 22);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(14, 14, 228, 164, 14);
  g.fill();
  g.fillStyle = "#22a06b";
  g.beginPath();
  g.roundRect(34, 32, 64, 20, 10);
  g.fill();
  g.fillStyle = "#e2b203";
  g.beginPath();
  g.roundRect(106, 32, 50, 20, 10);
  g.fill();
  g.fillStyle = "#172b4d";
  g.font = "bold 30px Trebuchet MS, sans-serif";
  g.fillText("TASK URGENTE", 34, 92);
  g.fillStyle = "#8590a2";
  g.fillRect(34, 108, 150, 10);
  g.fillRect(34, 128, 110, 10);
  g.strokeStyle = "#22a06b";
  g.lineWidth = 5;
  g.strokeRect(34, 146, 20, 20);
  g.beginPath();
  g.moveTo(38, 156);
  g.lineTo(44, 162);
  g.lineTo(52, 150);
  g.stroke();
  taskTexture = new THREE.CanvasTexture(c);
  taskTexture.colorSpace = THREE.SRGBColorSpace;
  return taskTexture;
}

function objectMesh(type: "bola" | "banana" | "trello") {
  if (type === "trello") {
    const g = new THREE.Group();
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.42),
      new THREE.MeshStandardMaterial({ map: getTaskTexture(), side: THREE.DoubleSide, roughness: 0.5, emissive: "#1868db", emissiveIntensity: 0.25 }),
    );
    card.castShadow = true;
    card.name = "card";
    g.add(card);
    // Rastro brilhante para dar para ver o cartão vindo de longe
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: "#7fb2ff", transparent: true, opacity: 0.45 }));
    glow.scale.set(1.6, 0.4, 1.6);
    glow.position.y = -0.95;
    g.add(glow);
    return g;
  }
  if (type === "bola") {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: "#f4f4f0", flatShading: true }));
    m.castShadow = true;
    return m;
  }
  const g = new THREE.Group();
  const peel = new THREE.MeshStandardMaterial({ color: "#ffd60a", flatShading: true });
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.18, 5, 8, Math.PI), peel);
    p.rotation.y = (i / 3) * Math.PI * 2;
    p.rotation.x = Math.PI / 2 + 0.6;
    p.position.y = 0.2;
    g.add(p);
  }
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.4, 5), new THREE.MeshStandardMaterial({ color: "#5c4400" }));
  tip.position.y = 0.6;
  g.add(tip);
  return g;
}

/** Posição de um item no mesmo tempo de desenho dos karts (interpolada entre snapshots). */
function interpolatedObject(id: number, renderT: number): { x: number; y: number; z: number } | null {
  let a: { t: number; s: Snapshot } | null = null;
  let b: { t: number; s: Snapshot } | null = null;
  for (let i = snapshots.length - 1; i >= 0; i--) {
    if (snapshots[i].t <= renderT) {
      a = snapshots[i];
      b = snapshots[i + 1] ?? null;
      break;
    }
  }
  const oa = a?.s.objects.find((o) => o.id === id);
  const ob = b?.s.objects.find((o) => o.id === id);
  if (oa && ob && a && b) {
    const f = Math.min(1, Math.max(0, (renderT - a.t) / (b.t - a.t || 1)));
    return { x: oa.x + (ob.x - oa.x) * f, y: oa.y + (ob.y - oa.y) * f, z: oa.z + (ob.z - oa.z) * f };
  }
  return oa ?? ob ?? null;
}

function syncObjects(s: Snapshot, time: number) {
  const renderT = performance.now() - INTERP_DELAY;
  const ids = new Set(s.objects.map((o) => o.id));
  for (const [id, m] of objectViews) {
    if (!ids.has(id)) {
      scene.remove(m);
      objectViews.delete(id);
    }
  }
  for (const o of s.objects) {
    let m = objectViews.get(o.id);
    if (!m) {
      m = objectMesh(o.type);
      m.position.set(o.x, o.y, o.z);
      scene.add(m);
      objectViews.set(o.id, m);
    }
    // Mesmo tempo de desenho dos karts: o item encosta no kart na tela quando acerta de verdade
    const p = interpolatedObject(o.id, renderT) ?? o;
    m.position.x = p.x;
    m.position.z = p.z;
    m.position.y = p.y;
    if (o.type === "trello") {
      m.position.y = p.y + 1.4 + Math.sin(time * 6 + o.id) * 0.15;
      const card = m.getObjectByName("card");
      if (card) card.rotation.y = time * 9;
    } else if (o.type === "bola") {
      m.position.y = p.y + 0.7 + Math.abs(Math.sin(time * 10)) * 0.4;
      m.rotation.x += 0.3;
    }
  }
}

// ------------------------------------------------------------------ HUD

const minimap = $<HTMLCanvasElement>("minimap");
const mm = minimap.getContext("2d")!;
let toMM = fitMinimap();

/** Enquadra a pista atual no minimapa (220×220, com margem). */
function fitMinimap() {
  const xs = track.points.map((p) => p.x);
  const zs = track.points.map((p) => p.z);
  const min = { x: Math.min(...xs), z: Math.min(...zs) };
  const w = Math.max(...xs) - min.x;
  const h = Math.max(...zs) - min.z;
  const scale = 180 / Math.max(w, h);
  const off = { x: (220 - w * scale) / 2, z: (220 - h * scale) / 2 };
  return (x: number, z: number) => [off.x + (x - min.x) * scale, off.z + (z - min.z) * scale];
}

/** Troca a pista (escolhida pelo anfitrião no lobby): remonta o cenário e o minimapa. */
function useTrack(id: string) {
  if (id === track.def.id) return;
  track = buildTrack(getTrackDef(id));
  world.dispose();
  world = buildWorld(scene, track);
  toMM = fitMinimap();
  baseFog.far = 0; // a neblina do narguilé volta a partir da neblina da pista nova
}

function drawMinimap(karts: { x: number; z: number; character: string; me: boolean }[]) {
  mm.clearRect(0, 0, 220, 220);
  mm.lineJoin = "round";
  mm.beginPath();
  track.points.forEach((p, i) => {
    const [x, y] = toMM(p.x, p.z);
    if (i) mm.lineTo(x, y);
    else mm.moveTo(x, y);
  });
  mm.closePath();
  mm.strokeStyle = "#ddd";
  mm.lineWidth = 12;
  mm.stroke();
  mm.strokeStyle = "#555";
  mm.lineWidth = 8;
  mm.stroke();
  const [sx, sy] = toMM(track.points[0].x, track.points[0].z);
  mm.fillStyle = "#fff";
  mm.fillRect(sx - 6, sy - 2, 12, 4);
  for (const k of [...karts].sort((a, b) => Number(a.me) - Number(b.me))) {
    const [x, y] = toMM(k.x, k.z);
    mm.beginPath();
    mm.arc(x, y, k.me ? 7 : 5, 0, Math.PI * 2);
    mm.fillStyle = getCharacter(k.character).kartColor;
    mm.fill();
    mm.lineWidth = k.me ? 3 : 1.5;
    mm.strokeStyle = k.me ? "#fff" : "#111";
    mm.stroke();
  }
}


function updateHud(s: Snapshot, mine: KartSnap | undefined, speed: number, lookBack: boolean, now: number) {
  const spectating = !mine && s.phase !== "lobby";
  $("spectating").classList.toggle("hidden", !spectating);
  const k = mine ?? [...s.karts].sort((a, b) => a.place - b.place)[0];
  if (!k) return;
  const ch = getCharacter(k.character);
  $("hud-place").textContent = `${k.place}º`;
  $("hud-of").textContent = `/${s.karts.length}`;
  $("hud-speed").textContent = String(Math.round(Math.abs(speed) * SPEED_TO_KMH));
  $("hud-lap").textContent = k.finished ? "Chegada!" : `Volta ${k.lap}/${s.laps}`;
  $("hud-time").textContent = formatTime(k.finished ? k.finishTime : s.raceTime);
  const slot = $("hud-item");
  slot.classList.toggle("rolling", k.rolling > 0);
  const rollIdx = Math.floor(now / 90) % ALL_ITEM_ICONS.length;
  const icon = k.rolling > 0 ? ALL_ITEM_ICONS[rollIdx] : k.item ? itemIconHtml(k.item) : "";
  if (mine) {
    if (k.rolling > 0 && rollIdx !== lastRouletteIcon) playSfx("roulette");
    if (wasRolling && k.rolling <= 0 && k.item) playSfx("itemReady");
    wasRolling = k.rolling > 0;
    lastRouletteIcon = rollIdx;
  }
  if (slot.dataset.icon !== icon) {
    slot.dataset.icon = icon;
    slot.innerHTML = icon;
  }
  // Alerta: tem um cartão de task me perseguindo
  const chased = !!mine && s.objects.some((o) => o.type === "trello" && o.target === mine.id);
  $("hud-warning").classList.toggle("hidden", !chased);
  if (chased && now - lastWarningBeep > 380) {
    lastWarningBeep = now;
    playSfx("warning");
  }
  slot.title = k.item ? ITEMS[k.item].name : "";
  $("hud-lookback").classList.toggle("hidden", !lookBack);
  $("hud-name").textContent = k.name;
  $("hud-name").style.background = ch.kartColor;
  const avatar = $("hud-avatar");
  if (avatar.dataset.char !== ch.id) {
    avatar.dataset.char = ch.id;
    avatar.style.backgroundColor = ch.kartColor;
    avatar.style.backgroundImage = `url('${portrait(ch.id)}')`;
  }

  let cd = "";
  if (s.phase === "countdown") cd = String(Math.max(1, Math.floor(s.timer)));
  if (cd && Number(cd) !== lastCountdown) playSfx("countdown");
  lastCountdown = cd ? Number(cd) : -1;
  $("hud-countdown").textContent = cd;
  $("hud-banner").style.display = now < bannerUntil ? "block" : "none";
}

// ------------------------------------------------------------------ fumaça do narguilé

/** Cortina de fumaça na minha tela: puffs por cima + neblina cinza fechando a pista. */
function updateSmokeScreen(remaining: number, dt: number) {
  const target = Math.min(1, remaining / 0.8); // some suave no finalzinho
  smokeLevel += (target - smokeLevel) * Math.min(1, dt * (target > smokeLevel ? 6 : 2));
  if (smokeLevel < 0.002) smokeLevel = 0;
  $("smoke").style.opacity = String(smokeLevel * 0.9);

  const fog = scene.fog as THREE.Fog | null;
  if (!fog) return;
  if (!baseFog.far) {
    baseFog.color.copy(fog.color);
    baseFog.near = fog.near;
    baseFog.far = fog.far;
    if (scene.background instanceof THREE.Color) baseFog.bg.copy(scene.background);
  }
  const l = smokeLevel;
  fog.near = THREE.MathUtils.lerp(baseFog.near, 1, l);
  fog.far = THREE.MathUtils.lerp(baseFog.far, 14, l);
  fog.color.copy(baseFog.color).lerp(smokeColor, l);
  if (scene.background instanceof THREE.Color) scene.background.copy(baseFog.bg).lerp(smokeColor, l);
}

// ------------------------------------------------------------------ loop

const camPos = new THREE.Vector3(0, 10, 60);
const camLook = new THREE.Vector3();
let camYaw = 0;
let camTarget: KartView | undefined;

/** Nome de quem está colado na câmera (kart logo atrás de mim) some, para não tampar a visão. */
const NAME_HIDE_DIST = 10;
const NAME_FULL_DIST = 18;
const tagPos = new THREE.Vector3();
function fadeNameTags() {
  for (const [id, v] of kartViews) {
    if (id === myId) continue;
    v.nameTag.getWorldPosition(tagPos);
    const t = (tagPos.distanceTo(camera.position) - NAME_HIDE_DIST) / (NAME_FULL_DIST - NAME_HIDE_DIST);
    const opacity = Math.min(1, Math.max(0, t));
    v.nameTag.material.opacity = opacity;
    v.nameTag.visible = opacity > 0.01;
  }
}

function clampAbs(v: number, lim: number) {
  return v > lim ? lim : v < -lim ? -lim : v;
}
let lastFrame = performance.now();
let elapsed = 0;

function frame() {
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  elapsed += dt;
  const s = latest;
  // Pausado ou mexendo nas teclas: o kart solta tudo
  const blocked = paused || settingsOpen();
  const input = blocked ? { ...EMPTY_INPUT } : readInput();
  if (blocked) clearPresses();

  if (room && s && s.phase !== "lobby") {
    const mine = myKart(s);

    // Envia o input quando muda (e de tempos em tempos, por garantia)
    if (mine && (!sameInput(input, lastSentInput) || now - lastInputSent > 150)) {
      room.send("input", input);
      lastSentInput = input;
      lastInputSent = now;
    }
    // Item: olhando para trás, o arremesso vai para trás
    if (consumeAction("item") && mine && s.phase === "racing") {
      room.send("useItem", { backward: input.lookBack });
      if (mine.item === "cafe" && local && mine.rolling <= 0) local.boost = ITEM_TUNING.boostTime;
    }

    // Predição do meu kart
    if (local && mine && s.phase === "racing" && !mine.finished) {
      const boostBefore = local.boost;
      const headingBefore = local.heading;
      stepKart(local, input, dt, track);
      if (dt > 0 && local.spin <= 0) localYawRate = wrapAngle(local.heading - headingBefore) / dt;
      else localYawRate = 0;
      if (local.boost > boostBefore + 0.1) playSfx("coffee"); // passou numa placa de turbo
      predictContacts(local, s, now);
    }

    // Posiciona os karts
    const renderT = now - INTERP_DELAY;
    const mmKarts: { x: number; z: number; character: string; me: boolean }[] = [];
    for (const [id, view] of kartViews) {
      let x: number, y: number, z: number, heading: number, speed: number, spin: number, boost: number, steer: number, smoke: number, shield: number;
      const isMe = id === myId && local && !mine?.finished;
      if (isMe && local) {
        ({ x, y, z, heading, speed, spin, boost } = local);
        steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        smoke = mine?.smoke ?? 0;
        shield = mine?.shield ?? 0;
      } else {
        const k = interpolatedKart(id, renderT);
        if (!k) continue;
        ({ x, y, z, heading, speed, spin, boost, smoke, shield } = k);
        steer = 0;
      }
      view.root.position.set(x, y, z);
      view.root.rotation.y = heading;
      view.body.rotation.y = spin > 0 ? spin * 14 : 0;
      // Chassi: inclina para fora na curva e "senta"/"mergulha" ao acelerar e frear
      const m = view.motion;
      if (!m.ready) Object.assign(m, { heading, speed, y, yawRate: 0, accel: 0, climb: 0, ready: true });
      if (dt > 0) {
        // Rampa da ponte: o kart empina subindo e abaixa o nariz descendo
        const climb = Math.abs(speed) > 1 ? Math.atan2((y - m.y) / dt, Math.abs(speed)) : 0;
        m.climb += (clampAbs(climb, 0.4) - m.climb) * (1 - Math.exp(-8 * dt));
      }
      m.y = y;
      view.root.rotation.x = -m.climb;
      // Atravessando o rio: espirra água. Trecho da pista de cada kart (busca perto do último)
      if (isMe && local) m.index = local.trackIndex;
      else m.index = m.index < 0 ? nearestIndex(track, x, z) : queryTrack(track, x, z, m.index, 40).index;
      const wet = Math.abs(speed) > 3 && inWater(track, m.index);
      view.splash.visible = wet;
      if (wet) animateSplash(view.splash, elapsed, Math.min(1, Math.abs(speed) / 20));
      if (dt > 0) {
        const yr = spin > 0 ? 0 : clampAbs(wrapAngle(heading - m.heading) / dt, 4);
        m.yawRate += (yr - m.yawRate) * (1 - Math.exp(-10 * dt));
        m.accel += (clampAbs((speed - m.speed) / dt, 50) - m.accel) * (1 - Math.exp(-6 * dt));
      }
      m.heading = heading;
      m.speed = speed;
      view.body.rotation.z = clampAbs(m.yawRate * speed * 0.0016, 0.1);
      view.body.rotation.x = clampAbs(-m.accel * 0.0013, 0.06);
      // Karts dos outros: o volante acompanha o giro que eles estão fazendo
      if (!isMe) steer = clampAbs((m.yawRate / 2) * Math.sign(speed || 1), 1);
      view.body.position.y = Math.sin(elapsed * 30) * 0.02 * Math.min(1, Math.abs(speed) / 10);
      for (const w of view.wheels) w.rotation.x += (speed * dt) / 0.42;
      view.animate?.(elapsed, speed);
      for (const fw of view.frontWheels) fw.rotation.y += (steer * 0.4 - fw.rotation.y) * 0.3;
      view.boostFlame.visible = boost > 0;
      if (boost > 0) view.boostFlame.scale.setScalar(0.8 + Math.random() * 0.5);
      view.smokeCloud.visible = smoke > 0;
      if (smoke > 0) animateSmoke(view.smokeCloud, elapsed, Math.min(1, smoke / 0.8));
      // Camisinha: pisca no último segundo e meio antes de acabar
      view.shield.visible = shield > 0 && (shield > 1.5 || Math.floor(elapsed * 8) % 2 === 0);
      if (view.shield.visible) animateShield(view.shield, elapsed);
      mmKarts.push({ x, z, character: kartViews.has(id) ? s.karts.find((k) => k.id === id)?.character ?? "" : "", me: id === myId });
    }

    // Câmera: atrás do kart; com Q, à frente olhando para trás
    const target = mine ? kartViews.get(myId) : kartViews.get([...s.karts].sort((a, b) => a.place - b.place)[0]?.id ?? "");
    if (target) {
      const h = target.root.rotation.y;
      const p = target.root.position;
      const back = input.lookBack && !!mine;
      const snap = back !== (camera.userData.back ?? false);
      // Câmera vem um pouco atrás do giro do kart: a curva aparece no kart virando na tela,
      // em vez do mundo inteiro girar duro junto com o volante.
      if (snap || back || camTarget !== target) camYaw = h;
      else camYaw += wrapAngle(h - camYaw) * (1 - Math.exp(-5 * dt));
      camTarget = target;
      const fx = Math.sin(back ? h : camYaw);
      const fz = Math.cos(back ? h : camYaw);
      // Olhando para trás: câmera no próprio kart (escondido), como um retrovisor
      target.root.visible = !back;
      const desired = back
        ? new THREE.Vector3(p.x + fx * 0.5, p.y + 2.6, p.z + fz * 0.5)
        : new THREE.Vector3(p.x - fx * CHASE_CAMERA.back, p.y + CHASE_CAMERA.height, p.z - fz * CHASE_CAMERA.back);
      const look = back
        ? new THREE.Vector3(p.x - fx * 12, p.y + 1.4, p.z - fz * 12)
        : new THREE.Vector3(p.x + fx * CHASE_CAMERA.lookAhead, p.y + CHASE_CAMERA.lookHeight, p.z + fz * CHASE_CAMERA.lookAhead);
      camera.userData.back = back;
      camPos.lerp(desired, snap || back ? 1 : 1 - Math.pow(0.0005, dt));
      camLook.lerp(look, snap || back ? 1 : 1 - Math.pow(0.00001, dt));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      if (shake > 0.01) {
        camera.position.x += (Math.random() - 0.5) * shake * 0.6;
        camera.position.y += (Math.random() - 0.5) * shake * 0.4;
        camera.rotation.z += (Math.random() - 0.5) * shake * 0.05;
      }
      const sp = isFinite(local?.speed ?? NaN) && mine ? local!.speed : 0;
      camera.fov += (70 + (local && local.boost > 0 ? 10 : 0) + Math.abs(sp) * 0.15 - camera.fov) * 0.1;
      camera.updateProjectionMatrix();
    }

    fadeNameTags();
    shake = Math.max(0, shake - dt * 2.5);
    updateSmokeScreen(mine?.smoke ?? 0, dt);

    // Som: ouvinte no meu kart (ou na câmera, assistindo) e ronco do motor
    if (local && mine) setListener(local.x, local.z, local.heading);
    else setListener(camPos.x, camPos.z, Math.atan2(camLook.x - camPos.x, camLook.z - camPos.z));
    const driving = !!local && !!mine && !mine.finished && (s.phase === "racing" || s.phase === "countdown") && !paused;
    updateEngine(local?.speed ?? 0, (local?.boost ?? 0) > 0, local?.offroad ?? false, input.up, driving);

    syncObjects(s, elapsed);
    drawMinimap(mmKarts);
    updateHud(s, mine, mine && local ? local.speed : 0, input.lookBack && !!mine, now);
  } else {
    // Menu/lobby: câmera passeando pela pista
    clearPresses();
    updateEngine(0, false, false, false, false);
    if (smokeLevel > 0) updateSmokeScreen(0, 1);
    const i = Math.floor((elapsed * 12) / track.step) % track.points.length;
    const p = track.points[i];
    const t = track.tangents[i];
    camera.position.set(p.x - t.x * 18 + t.z * 10, 9, p.z - t.z * 18 - t.x * 10);
    camera.lookAt(p.x + t.x * 10, 1, p.z + t.z * 10);
  }

  world.update(elapsed, s?.boxes ?? []);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
