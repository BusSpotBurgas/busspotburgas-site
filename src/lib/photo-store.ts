import "server-only";

import { PHOTO_FILES, USE_R2 } from "./photo-shared";
import * as R2 from "./r2";
import { createAdminClient } from "./supabase/server";

// Едно място за файловете на снимките: Cloudflare R2 (когато е настроен) или Supabase Storage (досега).
// Пътищата са еднакви: частни – <uid>/<id>/<file>, публични – <id>/<file>.

type File = (typeof PHOTO_FILES)[number];
const PUBLIC_CACHE = "public, max-age=31536000, immutable";

export const onR2 = () => USE_R2 && R2.hasR2;

/** Адреси за качване направо от браузъра (само при R2; при Supabase браузърът качва сам). */
export async function uploadUrls(uid: string, id: string, types: Record<File, string>): Promise<Record<File, string> | null> {
  if (!onR2()) return null;
  const out = {} as Record<File, string>;
  await Promise.all(PHOTO_FILES.map(async (f) => (out[f] = await R2.presignPut(R2.R2_PRIVATE, `${uid}/${id}/${f}`, types[f]))));
  return out;
}

/** Размер, тип и съдържание на качения файл – за проверката на сървъра. */
export async function readPrivate(uid: string, id: string, f: File): Promise<{ size: number; type: string; bytes: Uint8Array } | null> {
  const key = `${uid}/${id}/${f}`;
  if (onR2()) {
    const meta = await R2.head(R2.R2_PRIVATE, key);
    if (!meta) return null;
    const bytes = await R2.getBytes(R2.R2_PRIVATE, key);
    return bytes ? { ...meta, bytes } : null;
  }
  const admin = createAdminClient();
  const { data: list } = await admin.storage.from("photos-private").list(`${uid}/${id}`);
  const obj = list?.find((o) => o.name === f);
  if (!obj) return null;
  const { data: blob } = await admin.storage.from("photos-private").download(key);
  if (!blob) return null;
  return { size: Number(obj.metadata?.size ?? 0), type: String(obj.metadata?.mimetype ?? ""), bytes: new Uint8Array(await blob.arrayBuffer()) };
}

/** При одобрение: display + thumb стават публични. */
export async function publish(uid: string, id: string): Promise<void> {
  if (onR2()) {
    await Promise.all((["display", "thumb"] as const).map((f) => R2.copy(R2.R2_PRIVATE, `${uid}/${id}/${f}`, R2.R2_PUBLIC, `${id}/${f}`, PUBLIC_CACHE)));
    return;
  }
  const admin = createAdminClient();
  await admin.storage.from("photos-public").remove([`${id}/display`, `${id}/thumb`]);
  const results = await Promise.all(
    (["display", "thumb"] as const).map((f) =>
      admin.storage.from("photos-private").copy(`${uid}/${id}/${f}`, `${id}/${f}`, { destinationBucket: "photos-public" })
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) throw failed.error;
}

export async function unpublish(id: string): Promise<void> {
  if (onR2()) return R2.remove(R2.R2_PUBLIC, [`${id}/display`, `${id}/thumb`]);
  await createAdminClient().storage.from("photos-public").remove([`${id}/display`, `${id}/thumb`]);
}

export async function removePrivate(uid: string, id: string): Promise<void> {
  const keys = PHOTO_FILES.map((f) => `${uid}/${id}/${f}`);
  if (onR2()) return R2.remove(R2.R2_PRIVATE, keys);
  await createAdminClient().storage.from("photos-private").remove(keys);
}

/** Временни адреси за чакащи снимки (опашката на админа, „Моите снимки“). */
export async function previews(items: { uid: string; id: string }[], seconds = 3600, file: "display" | "thumb" = "display"): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!items.length) return out;
  if (onR2()) {
    await Promise.all(items.map(async (i) => out.set(i.id, await R2.presignGet(R2.R2_PRIVATE, `${i.uid}/${i.id}/${file}`, seconds))));
    return out;
  }
  const { data } = await createAdminClient().storage.from("photos-private").createSignedUrls(items.map((i) => `${i.uid}/${i.id}/${file}`), seconds);
  for (const s of data ?? []) if (s.path && s.signedUrl) out.set(s.path.split("/")[1], s.signedUrl);
  return out;
}

/** Оригиналът за сваляне (само за автора). */
export async function originalUrl(uid: string, id: string): Promise<string | null> {
  const name = `busspot-${id.slice(0, 8)}`;
  if (onR2()) {
    const meta = await R2.head(R2.R2_PRIVATE, `${uid}/${id}/original`);
    const ext = meta?.type === "image/jpeg" ? "jpg" : "webp";
    return R2.presignGet(R2.R2_PRIVATE, `${uid}/${id}/original`, 120, `${name}.${ext}`);
  }
  const { data } = await createAdminClient().storage.from("photos-private").createSignedUrl(`${uid}/${id}/original`, 120, { download: `${name}.webp` });
  return data?.signedUrl ?? null;
}

/** Колко място заемат снимките: в R2 (безплатно до 10 GB) или в Supabase (до 1 GB). null = не можа да се измери. */
export async function photoStorage(supabaseBytes: number): Promise<{ used: number; total: number; r2: boolean } | null> {
  if (!onR2()) return { used: supabaseBytes, total: 1024 ** 3, r2: false };
  try {
    const [a, b] = await Promise.all([R2.bucketSize(R2.R2_PUBLIC), R2.bucketSize(R2.R2_PRIVATE)]);
    return { used: a + b, total: 10 * 1024 ** 3, r2: true };
  } catch {
    return null;
  }
}

/** Списък на файловете в двете кофи (само при R2) – за проверката на админа. */
export async function listAllFiles(): Promise<{ pub: Map<string, number>; priv: Map<string, number> } | null> {
  if (!onR2()) return null;
  const [pub, priv] = await Promise.all([R2.listKeys(R2.R2_PUBLIC), R2.listKeys(R2.R2_PRIVATE)]);
  return { pub, priv };
}
