/**
 * Teclado (base do Plasoft Superkart).
 * - Mira e efeito são fixos: A/D (←/→) giram a mira, W/S (↑/↓) mudam o efeito.
 * - Tacar, câmera, efeito lateral etc. podem ser trocados em Configurações
 *   (salvo no localStorage de cada navegador).
 */

export type Action = "shoot" | "camera" | "fine" | "spinLeft" | "spinRight" | "resetSpin" | "replace" | "walk";

export const ACTIONS: { id: Action; label: string }[] = [
  { id: "shoot", label: "Tacar (segurar e soltar)" },
  { id: "camera", label: "Trocar câmera" },
  { id: "fine", label: "Mira fina (segurar)" },
  { id: "spinLeft", label: "Efeito à esquerda" },
  { id: "spinRight", label: "Efeito à direita" },
  { id: "resetSpin", label: "Tirar o efeito" },
  { id: "replace", label: "Pegar a branca de novo (bola na mão)" },
  { id: "walk", label: "Andar pelo bar (esperando a vez)" },
];

export const DEFAULT_BINDINGS: Record<Action, string> = {
  shoot: "Space",
  camera: "KeyC",
  fine: "ShiftLeft",
  spinLeft: "KeyQ",
  spinRight: "KeyE",
  resetSpin: "KeyR",
  replace: "KeyG",
  walk: "KeyP",
};

/** Teclas que não podem ser usadas nas ações (mira, efeito e menu). */
export const RESERVED_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Escape",
]);

const STORAGE_KEY = "sinuca-keys";

function loadBindings(): Record<Action, string> {
  const b = { ...DEFAULT_BINDINGS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    for (const a of ACTIONS) {
      const code = saved?.[a.id];
      if (typeof code === "string" && code && !RESERVED_KEYS.has(code)) b[a.id] = code;
    }
  } catch {
    /* sem armazenamento ou JSON inválido: usa o padrão */
  }
  if (new Set(Object.values(b)).size !== ACTIONS.length) return { ...DEFAULT_BINDINGS };
  return b;
}

function saveBindings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    /* tudo bem */
  }
}

let bindings = loadBindings();

export function getBinding(a: Action) {
  return bindings[a];
}

/** Associa uma tecla a uma ação. Se outra ação já usava essa tecla, as duas trocam. */
export function setBinding(a: Action, code: string): boolean {
  if (RESERVED_KEYS.has(code)) return false;
  const other = ACTIONS.find((x) => x.id !== a && bindings[x.id] === code);
  if (other) bindings[other.id] = bindings[a];
  bindings[a] = code;
  saveBindings();
  return true;
}

export function resetBindings() {
  bindings = { ...DEFAULT_BINDINGS };
  saveBindings();
}

/** Nome amigável de uma tecla (KeyboardEvent.code). */
export function keyLabel(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return "Num " + code.slice(6);
  const names: Record<string, string> = {
    Space: "Espaço",
    ShiftLeft: "Shift esq.",
    ShiftRight: "Shift dir.",
    ControlLeft: "Ctrl esq.",
    ControlRight: "Ctrl dir.",
    AltLeft: "Alt esq.",
    AltRight: "Alt dir.",
    MetaLeft: "Cmd/Win esq.",
    MetaRight: "Cmd/Win dir.",
    Enter: "Enter",
    Tab: "Tab",
    Backspace: "Backspace",
    CapsLock: "Caps Lock",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    IntlBackslash: "\\",
    Semicolon: "Ç / ;",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    IntlRo: "/",
  };
  return names[code] ?? code;
}

// ------------------------------------------------------------------ estado do teclado

const keys = new Set<string>();
const pressedOnce = new Set<string>();
const releasedOnce = new Set<string>();
/** Quando definido, a próxima tecla vai para esta função (tela de rebind) e não para o jogo. */
let captureHandler: ((code: string) => void) | null = null;

export function captureNextKey(fn: ((code: string) => void) | null) {
  captureHandler = fn;
}

window.addEventListener(
  "keydown",
  (e) => {
    if (captureHandler) {
      e.preventDefault();
      e.stopPropagation();
      const fn = captureHandler;
      captureHandler = null;
      fn(e.code);
      return;
    }
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "SELECT") return;
    if (!keys.has(e.code)) pressedOnce.add(e.code);
    keys.add(e.code);
    const gameKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", ...Object.values(bindings)];
    if (gameKeys.includes(e.code)) e.preventDefault();
  },
  true,
);
window.addEventListener("keyup", (e) => {
  if (keys.has(e.code)) releasedOnce.add(e.code);
  keys.delete(e.code);
});
window.addEventListener("blur", () => {
  for (const k of keys) releasedOnce.add(k);
  keys.clear();
});

export function isDown(code: string) {
  return keys.has(code);
}

export function actionDown(a: Action) {
  const code = bindings[a];
  // Shift: aceita os dois lados
  if (code === "ShiftLeft" || code === "ShiftRight") return keys.has("ShiftLeft") || keys.has("ShiftRight");
  return keys.has(code);
}

/** Eixos de mira (-1, 0, 1). */
export function aimAxes() {
  return {
    turn: (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0),
    spin: (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0),
  };
}

/** Retorna true uma única vez por toque na tecla. */
export function consumePress(code: string): boolean {
  const had = pressedOnce.has(code);
  pressedOnce.delete(code);
  return had;
}

export function consumeAction(a: Action): boolean {
  return consumePress(bindings[a]);
}

export function consumeRelease(a: Action): boolean {
  const had = releasedOnce.has(bindings[a]);
  releasedOnce.delete(bindings[a]);
  return had;
}

export function clearPresses() {
  pressedOnce.clear();
  releasedOnce.clear();
}
