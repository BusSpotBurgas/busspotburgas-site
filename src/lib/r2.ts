import "server-only";

import { AwsClient } from "aws4fetch";

// Cloudflare R2 (S3 съвместимо) – снимките на спотърите.
//   R2_PUBLIC_BUCKET  – одобрените снимки (display + thumb), публични през NEXT_PUBLIC_PHOTOS_URL
//   R2_PRIVATE_BUCKET – чакащите снимки и оригиналите (само с временни подписани адреси)
// Ключовете са само на сървъра (в .env.local и в Netlify) – никога в git.

const ACCOUNT = process.env.R2_ACCOUNT_ID ?? "";
const KEY = process.env.R2_ACCESS_KEY_ID ?? "";
const SECRET = process.env.R2_SECRET_ACCESS_KEY ?? "";
export const R2_PUBLIC = process.env.R2_PUBLIC_BUCKET ?? "busspot-photos";
export const R2_PRIVATE = process.env.R2_PRIVATE_BUCKET ?? "busspot-private";

export const hasR2 = Boolean(ACCOUNT && KEY && SECRET);

let client: AwsClient | null = null;
function r2() {
  if (!hasR2) throw new Error("r2_not_configured");
  client ??= new AwsClient({ accessKeyId: KEY, secretAccessKey: SECRET, service: "s3", region: "auto" });
  return client;
}

const url = (bucket: string, key: string) =>
  `https://${ACCOUNT}.r2.cloudflarestorage.com/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

/** Временен адрес за качване (PUT) направо от браузъра. Типът е подписан – друг тип не минава. */
export async function presignPut(bucket: string, key: string, contentType: string, seconds = 600): Promise<string> {
  const u = new URL(url(bucket, key));
  u.searchParams.set("X-Amz-Expires", String(seconds));
  const req = await r2().sign(new Request(u, { method: "PUT", headers: { "content-type": contentType } }), {
    aws: { signQuery: true, allHeaders: true },
  });
  return req.url;
}

/** Временен адрес за четене (за чакащи снимки и оригинала). */
export async function presignGet(bucket: string, key: string, seconds = 3600, downloadName?: string): Promise<string> {
  const u = new URL(url(bucket, key));
  u.searchParams.set("X-Amz-Expires", String(seconds));
  if (downloadName) u.searchParams.set("response-content-disposition", `attachment; filename="${downloadName}"`);
  const req = await r2().sign(new Request(u, { method: "GET" }), { aws: { signQuery: true } });
  return req.url;
}

/** Размер и тип на файла (null = няма го). */
export async function head(bucket: string, key: string): Promise<{ size: number; type: string } | null> {
  const res = await r2().fetch(url(bucket, key), { method: "HEAD" });
  if (!res.ok) return null;
  return { size: Number(res.headers.get("content-length") ?? 0), type: res.headers.get("content-type") ?? "" };
}

export async function getBytes(bucket: string, key: string): Promise<Uint8Array | null> {
  const res = await r2().fetch(url(bucket, key));
  return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
}

export async function put(bucket: string, key: string, body: Uint8Array, contentType: string, cache?: string): Promise<void> {
  const headers: Record<string, string> = { "content-type": contentType };
  if (cache) headers["cache-control"] = cache;
  const res = await r2().fetch(url(bucket, key), { method: "PUT", body: new Blob([new Uint8Array(body)]), headers });
  if (!res.ok) throw new Error(`r2_put_${res.status}`);
}

/** Копиране на сървъра на Cloudflare (бързо – файлът не минава през нас). */
export async function copy(fromBucket: string, fromKey: string, toBucket: string, toKey: string, cache?: string): Promise<void> {
  const headers: Record<string, string> = { "x-amz-copy-source": `/${fromBucket}/${fromKey.split("/").map(encodeURIComponent).join("/")}` };
  if (cache) {
    headers["x-amz-metadata-directive"] = "REPLACE";
    headers["cache-control"] = cache;
    const src = await head(fromBucket, fromKey);
    if (src?.type) headers["content-type"] = src.type;
  }
  const res = await r2().fetch(url(toBucket, toKey), { method: "PUT", headers });
  if (!res.ok) throw new Error(`r2_copy_${res.status}`);
}

/** Колко място заемат всички файлове в кофата (байтове). */
export async function bucketSize(bucket: string): Promise<number> {
  let total = 0;
  let token: string | null = null;
  for (let i = 0; i < 100; i++) {
    const u = new URL(`https://${ACCOUNT}.r2.cloudflarestorage.com/${bucket}`);
    u.searchParams.set("list-type", "2");
    u.searchParams.set("max-keys", "1000");
    if (token) u.searchParams.set("continuation-token", token);
    const res = await r2().fetch(u.toString());
    if (!res.ok) throw new Error(`r2_list_${res.status}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Size>(\d+)<\/Size>/g)) total += Number(m[1]);
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] ?? null) : null;
    if (!token) break;
  }
  return total;
}

/** Трие файловете (липсващите не са грешка). */
export async function remove(bucket: string, keys: string[]): Promise<void> {
  await Promise.all(keys.map((k) => r2().fetch(url(bucket, k), { method: "DELETE" })));
}

/** Всички файлове в кофата: ключ → размер в байтове. */
export async function listKeys(bucket: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  let token: string | null = null;
  for (let i = 0; i < 200; i++) {
    const u = new URL(`https://${ACCOUNT}.r2.cloudflarestorage.com/${bucket}`);
    u.searchParams.set("list-type", "2");
    u.searchParams.set("max-keys", "1000");
    if (token) u.searchParams.set("continuation-token", token);
    const res = await r2().fetch(u.toString());
    if (!res.ok) throw new Error(`r2_list_${res.status}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)) out.set(m[1].replace(/&amp;/g, "&"), Number(m[2]));
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] ?? null) : null;
    if (!token) break;
  }
  return out;
}
