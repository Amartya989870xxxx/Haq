// The guided tour: its steps, and where its card goes. No model is ever called for it.
export type GuideKey = "conversations" | "new" | "ask" | "voice" | "language" | "answer" | "source" | "authority" | "letter" | "gmail";
type Step = { key: GuideKey; example: boolean }; // example: points at a sample answer, not the person's own

const STEPS: Step[] = [
  { key: "conversations", example: false },
  { key: "new", example: false },
  { key: "ask", example: false },
  { key: "voice", example: false },
  { key: "language", example: false },
  { key: "answer", example: true },
  { key: "source", example: true },
  { key: "authority", example: true },
  { key: "letter", example: true },
  { key: "gmail", example: true },
];

// Gmail is left out where it is not set up, because its button would not be there.
export function guideSteps(gmailAvailable: boolean) {
  return STEPS.filter(({ key }) => key !== "gmail" || gmailAvailable);
}

// The step after `index`, or null when the guide is over. Going back stops at the first step.
export function moveGuide(index: number, by: 1 | -1, total: number): number | null {
  const next = index + by;
  return next >= total ? null : Math.max(0, next);
}

export type Box = { top: number; left: number; width: number; height: number };
type Size = { width: number; height: number };
const GAP = 14; // leaves room for the light's own edge
const EDGE = 12;

const between = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high));

// The part of the target worth lighting up: what is on screen, cut short only when the card
// would otherwise have nowhere to go.
export function spotlight(target: Box, area: Box, view: Size, card: Size): Box {
  const top = Math.max(target.top, area.top);
  const left = Math.max(target.left, area.left);
  const right = Math.min(target.left + target.width, area.left + area.width);
  const bottom = Math.min(target.top + target.height, area.top + area.height);
  const fitsAbove = top - GAP - card.height >= EDGE;
  const fitsBeside = right + GAP + card.width + EDGE <= view.width;
  const roomBelow = view.height - EDGE - card.height - GAP * 2 - top;
  const most = fitsAbove || fitsBeside ? Infinity : Math.max(56, roomBelow);
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, Math.min(bottom - top, most)) };
}

// Below the spotlight if it fits, else above, else beside it, else at the bottom of the screen.
export function placeCard(spot: Box, card: Size, view: Size): { top: number; left: number } {
  const maxLeft = Math.max(EDGE, view.width - card.width - EDGE);
  const maxTop = Math.max(EDGE, view.height - card.height - EDGE);
  const left = between(EDGE, spot.left + spot.width / 2 - card.width / 2, maxLeft);
  const below = spot.top + spot.height + GAP;
  const above = spot.top - GAP - card.height;
  const right = spot.left + spot.width + GAP;
  if (below <= maxTop) return { top: below, left };
  if (above >= EDGE) return { top: above, left };
  if (right <= maxLeft) return { top: between(EDGE, spot.top + EDGE, maxTop), left: right };
  return { top: maxTop, left };
}
