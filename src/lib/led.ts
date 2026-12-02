// LED табели (точкова матрица като Mobitec): текст → точки → рисуване с „светещи“ диоди.
// Работи само в браузъра (canvas).

export type Bits = { w: number; h: number; data: Uint8Array };

const cache = new Map<string, Bits>();

/**
 * Превръща текст в точки с височина `rows`.
 * Рисува се 4 пъти по-голям и после се смалява – така и кирилицата излиза чиста.
 */
export function textBits(text: string, rows: number, bold = true, sizeRatio = 1): Bits {
  const key = `${text}|${rows}|${bold}|${sizeRatio}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const S = 4;
  const H = rows * S;
  const font = `${bold ? 700 : 600} ${Math.round(H * 1.18 * sizeRatio)}px "Arial Narrow", "Roboto Condensed", Arial, sans-serif`;
  const m = document.createElement("canvas").getContext("2d")!;
  m.font = font;
  const W = Math.max(S, Math.ceil(m.measureText(text).width) + S);

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = font;
  g.fillStyle = "#fff";
  g.textBaseline = "alphabetic";
  // Главните букви и цифрите да запълват височината (кирилица с „й“, „Б“ също се събират)
  const asc = m.measureText("БЙ8").actualBoundingBoxAscent;
  const desc = m.measureText("ру").actualBoundingBoxDescent;
  const y = Math.round((H - (asc + desc)) / 2 + asc);
  g.fillText(text, 0, y);

  const img = g.getImageData(0, 0, W, H).data;
  const w = Math.ceil(W / S);
  const data = new Uint8Array(w * rows);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < w; col++) {
      let sum = 0;
      for (let dy = 0; dy < S; dy++) {
        for (let dx = 0; dx < S; dx++) {
          const x = col * S + dx;
          if (x < W) sum += img[((r * S + dy) * W + x) * 4 + 3];
        }
      }
      data[r * w + col] = sum / (S * S * 255) > 0.42 ? 1 : 0;
    }
  }
  // Махаме празните колони отдясно
  let last = w - 1;
  while (last > 0 && ![...Array(rows)].some((_, r) => data[r * w + last])) last--;
  const out: Bits = { w: last + 1, h: rows, data: trimCols(data, w, rows, last + 1) };
  cache.set(key, out);
  return out;
}

function trimCols(data: Uint8Array, w: number, rows: number, nw: number) {
  if (nw === w) return data;
  const out = new Uint8Array(nw * rows);
  for (let r = 0; r < rows; r++) out.set(data.subarray(r * w, r * w + nw), r * nw);
  return out;
}

function blit(dst: Uint8Array, cols: number, rows: number, src: Bits, x0: number, y0: number, clipL = 0, clipR = cols) {
  for (let r = 0; r < src.h; r++) {
    const y = y0 + r;
    if (y < 0 || y >= rows) continue;
    for (let c = 0; c < src.w; c++) {
      const x = x0 + c;
      if (x < clipL || x >= clipR) continue;
      if (src.data[r * src.w + c]) dst[y * cols + x] = 1;
    }
  }
}

/** Тестови шаблони на табелата (от служебната линия 999 на бордовия компютър). */
export type SignPattern = "edges" | "black" | "white" | "grid1" | "grid2" | "vert1" | "vert2" | "horiz1" | "horiz2";
export type SignContent = { num?: string; text?: string; pattern?: SignPattern };

function patternBits(cols: number, rows: number, p: SignPattern) {
  const data = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const on =
        p === "white" ? true :
        p === "black" ? false :
        p === "edges" ? x === 0 || x === cols - 1 :
        p === "grid1" ? (x + y) % 2 === 0 :
        p === "grid2" ? (x + y) % 2 === 1 :
        p === "vert1" ? x % 2 === 0 :
        p === "vert2" ? x % 2 === 1 :
        p === "horiz1" ? y % 2 === 0 :
        y % 2 === 1;
      if (on) data[y * cols + x] = 1;
    }
  return data;
}

/**
 * Сглобява табела: голям номер вляво + текст вдясно.
 * Ако текстът не се събира, се плъзга (offset расте с времето).
 * Връща и дали текстът се плъзга.
 */
export function composeSign(cols: number, rows: number, s: SignContent, offset: number): { data: Uint8Array; scrolling: boolean; period: number } {
  if (s.pattern) return { data: patternBits(cols, rows, s.pattern), scrolling: false, period: 0 };
  const data = new Uint8Array(cols * rows);
  let start = 0;
  if (s.num) {
    const n = textBits(s.num, rows, true, 1.02);
    const x = s.text ? 1 : Math.max(0, Math.floor((cols - n.w) / 2));
    blit(data, cols, rows, n, x, 0);
    start = x + n.w + 3;
  }
  let scrolling = false;
  let period = 0;
  if (s.text) {
    const th = Math.max(7, rows - 4);
    const t = textBits(s.text, th, true, 0.98);
    const area = cols - start;
    const y = Math.floor((rows - th) / 2);
    if (t.w <= area) {
      const x = s.num ? start + Math.floor((area - t.w) / 2) : Math.floor((cols - t.w) / 2);
      blit(data, cols, rows, t, x, y);
    } else {
      scrolling = true;
      const gap = Math.max(12, Math.floor(area / 3));
      period = t.w + gap;
      // offset < 0 = „кадър от началото“ (за снимка на табелата): текстът започва веднага след номера
      const o = offset < 0 ? area : Math.floor(offset) % period;
      blit(data, cols, rows, t, start + area - o, y, start, cols);
      blit(data, cols, rows, t, start + area - o - period, y, start, cols);
      blit(data, cols, rows, t, start + area - o + period, y, start, cols);
    }
  }
  return { data, scrolling, period };
}

/** Рисува точките като светещи диоди. */
export function drawLed(ctx: CanvasRenderingContext2D, bits: Uint8Array, cols: number, rows: number, color: string, pitch: number) {
  const W = cols * pitch;
  const H = rows * pitch;
  ctx.fillStyle = "#0d0d0c";
  ctx.fillRect(0, 0, W, H);
  const r = pitch * 0.36;
  // Изгасени диоди
  ctx.fillStyle = "#26241d";
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (bits[y * cols + x]) continue;
      ctx.moveTo(x * pitch + pitch / 2 + r * 0.7, y * pitch + pitch / 2);
      ctx.arc(x * pitch + pitch / 2, y * pitch + pitch / 2, r * 0.7, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  // Светещи диоди с ореол
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = pitch * 0.9;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!bits[y * cols + x]) continue;
      ctx.moveTo(x * pitch + pitch / 2 + r, y * pitch + pitch / 2);
      ctx.arc(x * pitch + pitch / 2, y * pitch + pitch / 2, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
  ctx.restore();
}
