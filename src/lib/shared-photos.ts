// „Сподели → busspot“ от галерията (Android): sw.js оставя снимките в отделен кеш на телефона, а качването ги взима оттук.
const SHARED = "busspot-shared";
const KEEP = 3600 * 1000;

export async function takeShared(): Promise<File[]> {
  try {
    if (!("caches" in window) || !(await caches.has(SHARED))) return [];
    const box = await caches.open(SHARED);
    const files: File[] = [];
    for (const req of await box.keys()) {
      const res = await box.match(req);
      if (!res || Date.now() - Number(res.headers.get("x-at")) > KEEP) continue;
      files.push(new File([await res.blob()], decodeURIComponent(res.headers.get("x-name") ?? "photo"), { type: res.headers.get("content-type") ?? "image/jpeg" }));
    }
    await caches.delete(SHARED);
    return files;
  } catch {
    return [];
  }
}
