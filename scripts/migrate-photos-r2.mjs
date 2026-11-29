// Пренася всички снимки от Supabase Storage в Cloudflare R2 (еднократно).
//   node scripts/migrate-photos-r2.mjs          – само брои (нищо не копира)
//   node scripts/migrate-photos-r2.mjs --run    – копира и проверява
// Ключовете се четат от .env.local (никога не влизат в git). В Supabase нищо не се трие.

import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { AwsClient } from "aws4fetch";

const run = process.argv.includes("--run");
const env = existsSync(".env.local")
  ? Object.fromEntries(
      readFileSync(".env.local", "utf8")
        .replace(/^﻿/, "")
        .split(/\r?\n/)
        .filter((l) => l.includes("=") && !l.startsWith("#"))
        .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
    )
  : process.env;
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]) {
  if (!env[k]) {
    console.error(`Липсва ${k} в .env.local`);
    process.exit(1);
  }
}
const PUBLIC = env.R2_PUBLIC_BUCKET || "busspot-photos";
const PRIVATE = env.R2_PRIVATE_BUCKET || "busspot-private";
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const r2 = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
const r2url = (bucket, key) => `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

/** Всички файлове в кофа на Supabase (обхожда папките). */
async function listAll(bucket, prefix = "") {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const o of data ?? []) {
      const path = prefix ? `${prefix}/${o.name}` : o.name;
      if (o.id === null) out.push(...(await listAll(bucket, path))); // папка
      else out.push({ path, size: Number(o.metadata?.size ?? 0), type: o.metadata?.mimetype ?? "application/octet-stream" });
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function copyOne(fromBucket, toBucket, f, cache) {
  const head = await r2.fetch(r2url(toBucket, f.path), { method: "HEAD" });
  if (head.ok && Number(head.headers.get("content-length")) === f.size) return "skip"; // вече е там
  const { data, error } = await db.storage.from(fromBucket).download(f.path);
  if (error || !data) throw new Error(`изтегляне ${fromBucket}/${f.path}: ${error?.message}`);
  const headers = { "content-type": f.type };
  if (cache) headers["cache-control"] = cache;
  const res = await r2.fetch(r2url(toBucket, f.path), { method: "PUT", body: await data.arrayBuffer(), headers });
  if (!res.ok) throw new Error(`качване ${toBucket}/${f.path}: ${res.status} ${await res.text()}`);
  return "ok";
}

const jobs = [
  { from: "photos-private", to: PRIVATE, cache: null },
  { from: "photos-public", to: PUBLIC, cache: "public, max-age=31536000, immutable" },
];
let total = 0;
for (const j of jobs) {
  const files = await listAll(j.from);
  const mb = files.reduce((s, f) => s + f.size, 0) / 1048576;
  console.log(`${j.from} → ${j.to}: ${files.length} файла, ${mb.toFixed(1)} MB`);
  total += files.length;
  if (!run) continue;
  let done = 0, skipped = 0;
  for (let i = 0; i < files.length; i += 8) {
    const res = await Promise.all(files.slice(i, i + 8).map((f) => copyOne(j.from, j.to, f, j.cache)));
    done += res.filter((r) => r === "ok").length;
    skipped += res.filter((r) => r === "skip").length;
    process.stdout.write(`\r  копирани ${done}, вече там ${skipped} / ${files.length}`);
  }
  console.log("");
  // Проверка: всеки файл трябва да е в R2 със същия размер
  let bad = 0;
  for (const f of files) {
    const h = await r2.fetch(r2url(j.to, f.path), { method: "HEAD" });
    if (!h.ok || Number(h.headers.get("content-length")) !== f.size) bad++;
  }
  console.log(bad ? `  ❌ ${bad} файла не съвпадат!` : "  ✅ всички файлове са в R2 и с правилния размер");
  if (bad) process.exit(1);
}
console.log(run ? `Готово ✔ (${total} файла)` : `Само преброяване. За копиране: node scripts/migrate-photos-r2.mjs --run`);
