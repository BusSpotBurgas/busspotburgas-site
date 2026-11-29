// Маха метаданните от JPEG байтовете, без да пипа пикселите.
// Нужно е за iPhone: Safari (и всички браузъри на iPhone) не записват WebP и при JPEG
// сами добавят EXIF блок (размер, цветове). В него няма GPS, но сървърът отказва всеки EXIF –
// затова го махаме още в браузъра. Махат се: APP1 (EXIF/XMP), APP13 (IPTC/Photoshop) и коментари.

const DROP = new Set([0xe1, 0xed, 0xfe]);

export function stripJpegMetadata(buf: Uint8Array): Uint8Array {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return buf; // не е JPEG
  const parts: Uint8Array[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf; // повреден файл – връщаме го както е (сървърът ще го откаже)
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1; // запълващ байт
      continue;
    }
    if (marker === 0xda) {
      parts.push(buf.subarray(i)); // оттук нататък са самите пиксели
      break;
    }
    const len = (buf[i + 2] << 8) | buf[i + 3];
    const end = i + 2 + len;
    if (len < 2 || end > buf.length) return buf;
    if (!DROP.has(marker)) parts.push(buf.subarray(i, end));
    i = end;
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
