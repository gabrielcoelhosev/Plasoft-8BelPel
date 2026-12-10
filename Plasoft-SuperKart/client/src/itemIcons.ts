/**
 * Ícones dos itens no HUD. Os que não têm emoji bom (narguilé, cartão de task)
 * são desenhados em SVG aqui mesmo.
 */
import { ITEMS, type ItemType } from "@plasoft/shared";

const NARGUILE_SVG = `<svg viewBox="8 0 46 63" aria-hidden="true">
  <defs>
    <linearGradient id="ng-glass" x1="0" x2="1">
      <stop offset="0" stop-color="#1f7a8c"/><stop offset=".45" stop-color="#5fd0e0"/><stop offset="1" stop-color="#16606f"/>
    </linearGradient>
    <linearGradient id="ng-water" x1="0" x2="1">
      <stop offset="0" stop-color="#145a7a"/><stop offset=".5" stop-color="#2f9fd0"/><stop offset="1" stop-color="#11506d"/>
    </linearGradient>
    <linearGradient id="ng-metal" x1="0" x2="1">
      <stop offset="0" stop-color="#8a6a1f"/><stop offset=".45" stop-color="#ffe28a"/><stop offset="1" stop-color="#9c7720"/>
    </linearGradient>
    <linearGradient id="ng-clay" x1="0" x2="1">
      <stop offset="0" stop-color="#9c3d1c"/><stop offset=".5" stop-color="#e2774a"/><stop offset="1" stop-color="#8a3317"/>
    </linearGradient>
    <radialGradient id="ng-coal" cx=".5" cy=".4" r=".6">
      <stop offset="0" stop-color="#fff3a0"/><stop offset=".45" stop-color="#ff8a1f"/><stop offset="1" stop-color="#b3260f"/>
    </radialGradient>
  </defs>
  <!-- fumaça -->
  <path d="M33 7c-3-2-2-5 1-6 2.5-.8 2 2.2 4 2.2 2.4 0 3.2-2.4 5.2-1.2 2.4 1.4.6 4.6-1.8 5" fill="#d9dde3" opacity=".9"/>
  <!-- mangueira -->
  <path d="M27 34c-9 1-16 6-15 13 .8 6 7 8 12 11" fill="none" stroke="#2c3e2f" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M27 34c-9 1-16 6-15 13 .8 6 7 8 12 11" fill="none" stroke="#5f8a64" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>
  <path d="M22.5 57.5l6 3.2" stroke="url(#ng-metal)" stroke-width="3.6" stroke-linecap="round"/>
  <!-- vaso de vidro -->
  <path d="M26.5 38h11c0 4 9.5 7.5 9.5 15 0 6-6.5 9-15 9s-15-3-15-9c0-7.5 9.5-11 9.5-15z" fill="url(#ng-glass)" stroke="#0f4c59" stroke-width="1"/>
  <path d="M18.3 51.5c3 1.6 8 2.5 13.7 2.5s10.7-.9 13.7-2.5c.2.5.3 1 .3 1.5 0 6-6.5 9-14 9s-14-3-14-9c0-.5.1-1 .3-1.5z" fill="url(#ng-water)" opacity=".95"/>
  <path d="M22 46c-1.5 2-2.3 4-2.3 6" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".7"/>
  <!-- haste metálica -->
  <rect x="29.5" y="17" width="5" height="22" rx="1.5" fill="url(#ng-metal)" stroke="#6e5214" stroke-width=".8"/>
  <rect x="27.5" y="25" width="9" height="3" rx="1.5" fill="url(#ng-metal)" stroke="#6e5214" stroke-width=".8"/>
  <rect x="26.5" y="34" width="11" height="4.5" rx="2" fill="url(#ng-metal)" stroke="#6e5214" stroke-width=".8"/>
  <rect x="24.5" y="32.2" width="4.5" height="3.2" rx="1.2" fill="url(#ng-metal)" stroke="#6e5214" stroke-width=".7"/>
  <!-- prato -->
  <ellipse cx="32" cy="17.5" rx="11" ry="2.6" fill="url(#ng-metal)" stroke="#6e5214" stroke-width=".8"/>
  <!-- rosh de barro com brasa -->
  <path d="M26 9.5h12l-2.6 7.2h-6.8z" fill="url(#ng-clay)" stroke="#6b2510" stroke-width=".8"/>
  <ellipse cx="32" cy="9.5" rx="6" ry="1.8" fill="#6b2510"/>
  <ellipse cx="32" cy="8.8" rx="4.2" ry="1.8" fill="url(#ng-coal)"/>
</svg>`;

const TASK_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <rect x="5" y="8" width="54" height="48" rx="6" fill="#1868db"/>
  <rect x="9" y="12" width="46" height="40" rx="4" fill="#ffffff"/>
  <rect x="14" y="17" width="14" height="5" rx="2.5" fill="#22a06b"/>
  <rect x="30" y="17" width="11" height="5" rx="2.5" fill="#e2b203"/>
  <rect x="14" y="27" width="34" height="3.6" rx="1.8" fill="#44546f"/>
  <rect x="14" y="34" width="24" height="3.6" rx="1.8" fill="#8590a2"/>
  <rect x="14" y="42" width="7" height="7" rx="1.5" fill="none" stroke="#22a06b" stroke-width="2"/>
  <path d="M15.5 45.5l2 2 3.5-4" fill="none" stroke="#22a06b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="24" y="44" width="16" height="3.4" rx="1.7" fill="#8590a2"/>
</svg>`;

/** Envelope de camisinha (sachê de alumínio com o anel marcado). */
const CAMISINHA_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true">
  <defs>
    <linearGradient id="cs-foil" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff5fa2"/><stop offset=".45" stop-color="#ffb3d6"/><stop offset="1" stop-color="#d42d7a"/>
    </linearGradient>
  </defs>
  <path d="M8 10h48v44H8z" fill="url(#cs-foil)" stroke="#9e1d5a" stroke-width="1.5"/>
  <path d="M8 10h48M8 54h48" stroke="#9e1d5a" stroke-width="3" stroke-dasharray="3 2"/>
  <circle cx="32" cy="32" r="13" fill="none" stroke="#ffe3f0" stroke-width="4" opacity=".9"/>
  <circle cx="32" cy="32" r="13" fill="none" stroke="#b8236a" stroke-width="1" opacity=".6"/>
  <path d="M14 16l8 0" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>
</svg>`;

const SVGS: Partial<Record<ItemType, string>> = {
  narguile: NARGUILE_SVG,
  trello: TASK_SVG,
  camisinha: CAMISINHA_SVG,
};

/** HTML do ícone do item (SVG desenhado ou emoji). */
export function itemIconHtml(type: ItemType): string {
  return SVGS[type] ?? `<span class="emoji">${ITEMS[type].icon}</span>`;
}

/** Todos os ícones, na ordem dos itens (usado no sorteio girando). */
export const ALL_ITEM_ICONS = (Object.keys(ITEMS) as ItemType[]).map(itemIconHtml);
