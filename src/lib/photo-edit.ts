// Изправяне и изрязване на снимка преди качване. Чистата сметка е тук, за да може да се проверява отделно.

/** q – завъртане на четвърт оборот (0–3), a – фин наклон в градуси, рамката е в части от изправената снимка (0–1). */
export type Edit = { q: number; a: number; x: number; y: number; w: number; h: number };
export const NO_EDIT: Edit = { q: 0, a: 0, x: 0, y: 0, w: 1, h: 1 };
export const MAX_TILT = 15;
export const isEdited = (e: Edit) => e.q !== 0 || e.a !== 0 || e.w < 1 || e.h < 1;

type Size = { width: number; height: number };
const rad = (e: Edit) => ((e.q * 90 + e.a) * Math.PI) / 180;

/** Най-голямата рамка със същите пропорции, в която след наклона няма празни ъгли. */
export function straight(src: Size, e: Edit): Size {
  const [w, h] = e.q % 2 ? [src.height, src.width] : [src.width, src.height];
  const t = (Math.abs(e.a) * Math.PI) / 180;
  const s = Math.min(w / (w * Math.cos(t) + h * Math.sin(t)), h / (w * Math.sin(t) + h * Math.cos(t)));
  return { width: w * s, height: h * s };
}

/** Къде в готовата снимка отива точка от оригинала (и обратно). */
export function toEdited(src: Size, e: Edit, p: { x: number; y: number }) {
  const v = straight(src, e);
  const t = rad(e);
  const [dx, dy] = [p.x - src.width / 2, p.y - src.height / 2];
  return { x: dx * Math.cos(t) - dy * Math.sin(t) + v.width / 2 - e.x * v.width, y: dx * Math.sin(t) + dy * Math.cos(t) + v.height / 2 - e.y * v.height };
}
export function toSource(src: Size, e: Edit, p: { x: number; y: number }) {
  const v = straight(src, e);
  const t = rad(e);
  const [dx, dy] = [p.x + e.x * v.width - v.width / 2, p.y + e.y * v.height - v.height / 2];
  return { x: dx * Math.cos(t) + dy * Math.sin(t) + src.width / 2, y: -dx * Math.sin(t) + dy * Math.cos(t) + src.height / 2 };
}

/** Рисува изправената (и изрязана) снимка; scale < 1 – за прегледа. */
export function renderEdit(src: HTMLCanvasElement, e: Edit, scale = 1, out = document.createElement("canvas")): HTMLCanvasElement {
  const v = straight(src, e);
  out.width = Math.max(1, Math.round(e.w * v.width * scale));
  out.height = Math.max(1, Math.round(e.h * v.height * scale));
  const ctx = out.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.scale(scale, scale);
  ctx.translate(v.width / 2 - e.x * v.width, v.height / 2 - e.y * v.height);
  ctx.rotate(rad(e));
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return out;
}

type Box = { x: number; y: number; w: number; h: number };
/** Замазванията се местят заедно със снимката; тези извън новата рамка отпадат. */
export function moveBoxes(src: Size, from: Edit, to: Edit, boxes: Box[]): Box[] {
  const v = straight(src, to);
  const swap = (from.q - to.q) % 2 !== 0;
  return boxes
    .map((b) => {
      const c = toEdited(src, to, toSource(src, from, { x: b.x + b.w / 2, y: b.y + b.h / 2 }));
      const [w, h] = swap ? [b.h, b.w] : [b.w, b.h];
      return { x: c.x - w / 2, y: c.y - h / 2, w, h };
    })
    .filter((b) => b.x + b.w > 0 && b.y + b.h > 0 && b.x < to.w * v.width && b.y < to.h * v.height);
}
