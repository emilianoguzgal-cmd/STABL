/**
 * Geometría del spotlight de las guías (sin React): el hueco sigue la forma del elemento
 * (mismo radio + un margen parejo), el oscuro es la pantalla menos el hueco y la tarjeta
 * se acomoda sin taparlo, con una flecha que apunta al centro del elemento.
 */
import { placeCard, type Rect } from './guides';

export interface Hole extends Rect {
  r: number;
}

/** Forma de las esquinas del elemento: un radio o 'pill' (redondo / cápsula). */
export type TargetShape = number | 'pill';

/** Margen parejo entre el elemento y la orilla del hueco. */
export const HOLE_PAD = 4;

export function holeFor(rect: Rect, shape: TargetShape, pad = HOLE_PAD): Hole {
  const width = rect.width + pad * 2;
  const height = rect.height + pad * 2;
  const base = shape === 'pill' ? Math.min(rect.width, rect.height) / 2 : shape;
  // Concéntrico: el hueco es el elemento "inflado", así que su radio crece igual que el margen
  const r = Math.min(base + pad, Math.min(width, height) / 2);
  return { x: rect.x - pad, y: rect.y - pad, width, height, r };
}

const n = (v: number) => Math.round(v * 10) / 10;

/** Rectángulo redondo como trazo SVG (en el sentido del reloj). */
export function roundRectPath({ x, y, width: w, height: h, r }: Hole): string {
  const a = `A${n(r)} ${n(r)} 0 0 1`;
  return (
    `M${n(x + r)} ${n(y)}H${n(x + w - r)}${a} ${n(x + w)} ${n(y + r)}` +
    `V${n(y + h - r)}${a} ${n(x + w - r)} ${n(y + h)}` +
    `H${n(x + r)}${a} ${n(x)} ${n(y + h - r)}` +
    `V${n(y + r)}${a} ${n(x + r)} ${n(y)}Z`
  );
}

/** La pantalla completa menos el hueco (se dibuja con fillRule="evenodd"). */
export function spotlightPath(width: number, height: number, hole: Hole | null): string {
  const screen = `M0 0H${n(width)}V${n(height)}H0Z`;
  return hole ? screen + roundRectPath(hole) : screen;
}

/** Hueco "inflado" para los anillos de luz alrededor. */
export function inflate(h: Hole, by: number): Hole {
  return {
    x: h.x - by,
    y: h.y - by,
    width: h.width + by * 2,
    height: h.height + by * 2,
    r: h.r + by,
  };
}

/**
 * Posición de la flecha dentro de la tarjeta (desde su orilla izquierda):
 * apunta al centro del elemento, pero sin meterse en las esquinas redondas.
 */
export function arrowOffset(
  targetCenterX: number,
  cardLeft: number,
  cardWidth: number,
  size: number,
  inset = 24,
): number {
  const wanted = targetCenterX - cardLeft - size / 2;
  return Math.min(Math.max(wanted, inset), cardWidth - inset - size);
}

/** Separación entre el hueco y la tarjeta: cabe la flecha y no tapa el anillo. */
export const CARD_GAP = 16;

export function placeCardForHole(
  hole: Hole | null,
  screenHeight: number,
  cardHeight: number,
  margin = 16,
) {
  return placeCard(hole, screenHeight, cardHeight, CARD_GAP, margin);
}

export function lerpHole(a: Hole, b: Hole, t: number): Hole {
  const l = (p: number, q: number) => p + (q - p) * t;
  return {
    x: l(a.x, b.x),
    y: l(a.y, b.y),
    width: l(a.width, b.width),
    height: l(a.height, b.height),
    r: l(a.r, b.r),
  };
}

export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** El elemento mismo (el hueco sin el margen): lo único que queda totalmente iluminado. */
export function innerOf(h: Hole, pad = HOLE_PAD): Hole {
  return {
    x: h.x + pad,
    y: h.y + pad,
    width: Math.max(0, h.width - pad * 2),
    height: Math.max(0, h.height - pad * 2),
    r: Math.max(0, h.r - pad),
  };
}

/**
 * Cuánto desplazar la pantalla para que el elemento se vea completo y quede lugar para la
 * tarjeta arriba o abajo. Devuelve el nuevo desplazamiento, o null si ya está bien.
 * `view` es la parte visible de la lista (en coordenadas de la ventana).
 */
export function revealOffset({
  target,
  view,
  offset,
  screenHeight,
  cardHeight,
  margin = 16,
}: {
  target: Rect;
  view: { y: number; height: number };
  offset: number;
  screenHeight: number;
  cardHeight: number;
  margin?: number;
}): number | null {
  const top = view.y + margin;
  const bottom = view.y + view.height - margin;
  const inside = target.y >= top && target.y + target.height <= bottom;
  const fits =
    target.y + target.height + CARD_GAP + cardHeight <= screenHeight - margin ||
    target.y - CARD_GAP - cardHeight >= margin;
  if (inside && fits) return null;
  // El elemento queda arriba (con margen) y la tarjeta cabe abajo
  const next = Math.max(0, offset + (target.y - top));
  return Math.abs(next - offset) < 1 ? null : next;
}
