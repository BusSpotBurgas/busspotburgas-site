// Чернова на качването: снимките и попълненото стоят само в браузъра на спотъра (IndexedDB), нищо не се праща.
// Снимките са отделно от полетата, за да не се презаписват мегабайти при всяка буква.

const KEEP = 7 * 24 * 3600 * 1000;
const MAX_BYTES = 120 * 1024 * 1024;

function store<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise((res, rej) => {
    const open = indexedDB.open("busspot-draft", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("d");
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("d", mode);
      const r = fn(tx.objectStore("d"));
      tx.oncomplete = () => (open.result.close(), res(r ? r.result : undefined));
      tx.onerror = tx.onabort = () => (open.result.close(), rej(tx.error));
    };
  });
}

/** Нови снимки: старата чернова отпада. Ако са прекалено тежки, пазят се първите, които се побират. */
export async function saveDraftFiles(uid: string, files: File[]) {
  let sum = 0;
  const fit = files.filter((f) => (sum += f.size) <= MAX_BYTES);
  await store("readwrite", (s) => {
    s.delete(`f:${uid}`);
    s.put({ files: fit, at: Date.now() }, `p:${uid}`);
  }).catch(() => {});
}

export const saveDraftFields = (uid: string, fields: object) => store("readwrite", (s) => void s.put(fields, `f:${uid}`)).catch(() => {});

export const clearDraft = (uid: string) =>
  store("readwrite", (s) => {
    s.delete(`p:${uid}`);
    s.delete(`f:${uid}`);
  }).catch(() => {});

export async function readDraft<F extends { pos: number }>(uid: string): Promise<{ files: File[]; fields: F } | null> {
  try {
    const p = (await store("readonly", (s) => s.get(`p:${uid}`))) as { files: File[]; at: number } | undefined;
    const fields = (await store("readonly", (s) => s.get(`f:${uid}`))) as F | undefined;
    if (!p || !fields) return null;
    if (Date.now() - p.at > KEEP || !p.files[fields.pos]) {
      await clearDraft(uid);
      return null;
    }
    return { files: p.files, fields };
  } catch {
    return null; // напр. частен режим
  }
}
