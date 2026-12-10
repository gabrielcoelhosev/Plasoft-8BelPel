/**
 * Teclado.
 * - Movimento é fixo: WASD ou setas.
 * - Usar item e olhar pra trás podem ser trocados em Configurações
 *   (salvo no localStorage de cada navegador).
 */
import type { InputState } from "@plasoft/shared";

export type Action = "item" | "lookBack";

export const ACTIONS: { id: Action; label: string }[] = [
  { id: "item", label: "Usar item" },
  { id: "lookBack", label: "Olhar pra trás (segurar)" },
];

export const DEFAULT_BINDINGS: Record<Action, string> = {
  item: "Space",
  lookBack: "KeyQ",
};

/** Teclas que não podem ser usadas nas ações (movimento e menu). */
export const RESERVED_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "Escape",
]);

const STORAGE_KEY = "psk-keys";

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
  // Se o arquivo salvo tiver teclas repetidas, volta ao padrão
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

/**
 * Associa uma tecla a uma ação. Se outra ação já usava essa tecla, as duas trocam.
 * Retorna false se a tecla é reservada.
 */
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
    const gameKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", ...Object.values(bindings)];
    if (gameKeys.includes(e.code)) e.preventDefault();
  },
  true,
);
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());

export function readInput(): InputState {
  return {
    up: keys.has("KeyW") || keys.has("ArrowUp"),
    down: keys.has("KeyS") || keys.has("ArrowDown"),
    left: keys.has("KeyA") || keys.has("ArrowLeft"),
    right: keys.has("KeyD") || keys.has("ArrowRight"),
    lookBack: keys.has(bindings.lookBack),
  };
}

/** Retorna true uma única vez por toque na tecla (código físico). */
export function consumePress(code: string): boolean {
  const had = pressedOnce.has(code);
  pressedOnce.delete(code);
  return had;
}

/** Retorna true uma única vez por toque na tecla da ação. */
export function consumeAction(a: Action): boolean {
  return consumePress(bindings[a]);
}

export function clearPresses() {
  pressedOnce.clear();
}

export function sameInput(a: InputState, b: InputState) {
  return a.up === b.up && a.down === b.down && a.left === b.left && a.right === b.right && a.lookBack === b.lookBack;
}
