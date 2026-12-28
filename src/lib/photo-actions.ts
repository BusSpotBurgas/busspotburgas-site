"use server";

import { changesText, editChanges, type EditChange } from "./edit-diff";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { getCurrentUser } from "./auth";
import { layout, sendMail, SITE } from "./mail";
import { askMates } from "./mates";
import { deliver, notifyUsers, pingAdmins } from "./notify";
import {
  BONUSES,
  BONUS_KEYS,
  DAY_RE,
  FILE_LIMITS,
  LINE_RE,
  MAX_ALSO,
  MAX_MATES,
  sofiaDay,
  PHOTO_FILES,
  PHOTO_KINDS,
  REJECT_REASONS,
  UUID_RE,
  publicPhotoUrl,
  saysNoAd,
  type BonusKey,
  type PhotoKind,
  type RejectReason,
} from "./photo-shared";
import * as store from "./photo-store";
import { logAdmin } from "./admin-log";
import { createAdminClient, createSessionClient } from "./supabase/server";

export type ActionResult = { ok?: boolean; error?: string; id?: string; status?: string; /** снимката е качена, но „нощна“/„дъждовна“ не се записа */ flagsFailed?: boolean; /** снимката е качена, но „с кого снима“ не се записа */ matesFailed?: boolean };

const clean = (v: unknown, max: number) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** Реклама при поправка на снимка: написана или отметката „Без реклама“ – както при качване. */
function adFields(v: unknown, noAd: unknown): { ad: string | null; no_ad: boolean; new_ad?: boolean } | { error: "ad" | "adNone" } {
  if (noAd === true) return { ad: null, no_ad: true, new_ad: false };
  const ad = clean(v, 80);
  if (!ad) return { error: "ad" };
  return saysNoAd(ad) ? { error: "adNone" } : { ad, no_ad: false };
}

/** Датата на снимане: празно → null; иначе ГГГГ-ММ-ДД между 2000 г. и днес; невалидна → "bad". */
function parseDay(v: unknown): string | null | "bad" {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (!DAY_RE.test(s) || isNaN(Date.parse(s)) || s < "2000-01-01" || s > sofiaDay()) return "bad";
  return s;
}

/** Точка на картата: и двете числа или нищо; само в България. "bad" = невалидна. */
function parsePoint(lat: unknown, lon: unknown): { lat: number | null; lon: number | null } | "bad" {
  if (lat == null || lon == null || lat === "" || lon === "") return { lat: null, lon: null };
  const a = Number(lat);
  const o = Number(lon);
  if (!Number.isFinite(a) || !Number.isFinite(o) || a < 41.2 || a > 44.3 || o < 22.3 || o > 28.7) return "bad";
  return { lat: Math.round(a * 1e5) / 1e5, lon: Math.round(o * 1e5) / 1e5 };
}

/** Още автобуси на снимката: само съществуващи номера, без главния, без повторения, до MAX_ALSO. null = грешен номер. */
async function parseAlso(db: Awaited<ReturnType<typeof createSessionClient>>, list: unknown, main: string): Promise<string[] | null> {
  const raw = Array.isArray(list) ? list : String(list ?? "").split(/[\s,;]+/);
  const nums = [...new Set(raw.map((x) => String(x).replace(/\D/g, "").slice(0, 6)).filter((x) => x && x !== main))];
  if (nums.length > MAX_ALSO) return null;
  if (!nums.length) return [];
  const { data } = await db.from("vehicles").select("fleet_number").in("fleet_number", nums);
  return (data ?? []).length === nums.length ? nums : null;
}

// ── Проверка на файл: да няма EXIF/XMP (GPS) ─────────────────────────────
function hasMetadata(buf: Uint8Array): boolean {
  // WebP: RIFF....WEBP + парчета; търсим EXIF и XMP
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46) {
    let i = 12;
    while (i + 8 <= buf.length) {
      const tag = String.fromCharCode(buf[i], buf[i + 1], buf[i + 2], buf[i + 3]);
      const size = buf[i + 4] | (buf[i + 5] << 8) | (buf[i + 6] << 16) | (buf[i + 7] << 24);
      if (tag === "EXIF" || tag === "XMP ") return true;
      i += 8 + size + (size & 1);
    }
    return false;
  }
  // JPEG: маркер APP1 (EXIF/XMP)
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 4 <= buf.length && buf[i] === 0xff) {
      const marker = buf[i + 1];
      if (marker === 0xe1) return true;
      if (marker === 0xda) return false; // започват самите пиксели
      i += 2 + ((buf[i + 2] << 8) | buf[i + 3]);
    }
    return false;
  }
  return true; // непознат формат
}

/** Проверява трите качени файла в частната папка на спотъра. */
async function verifyUpload(uid: string, id: string): Promise<string | null> {
  const files = await Promise.all(PHOTO_FILES.map((f) => store.readPrivate(uid, id, f)));
  for (let i = 0; i < PHOTO_FILES.length; i++) {
    const obj = files[i];
    if (!obj) return "upload_missing";
    if (obj.size <= 0 || obj.size > FILE_LIMITS[PHOTO_FILES[i]] || !["image/webp", "image/jpeg"].includes(obj.type)) return "upload_invalid";
    if (hasMetadata(obj.bytes)) return "upload_metadata";
  }
  return null;
}

/** Премества display + thumb в публичната кофа (при одобрение). */
async function publish(uid: string | null, id: string) {
  if (!uid) return;
  await store.publish(uid, id);
}

async function unpublish(id: string) {
  await store.unpublish(id);
}

/** След одобрение: автор (камбанка), титуляри на колата и последователи на автора/колата. */
async function fanOutApproved(photoId: string, note = "") {
  try {
    const admin = createAdminClient();
    const { data: p } = await admin.from("photos").select("user_id,author_name,vehicle_id,vehicles(fleet_number)").eq("id", photoId).single();
    if (!p) return;
    const fleet = (p.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
    const data = { fleet, photo: photoId, author: p.author_name ?? "" };
    const [{ data: holders }, { data: followers }] = await Promise.all([
      admin.from("vehicle_holders").select("user_id").eq("vehicle_id", p.vehicle_id),
      admin
        .from("follows")
        .select("user_id")
        .or(`and(target_type.eq.vehicle,target_id.eq.${fleet}),and(target_type.eq.spotter,target_id.eq.${p.user_id ?? "-"})`),
    ]);
    const holderIds = (holders ?? []).map((h) => h.user_id as string).filter((id) => id !== p.user_id);
    const followerIds = (followers ?? []).map((f) => f.user_id as string).filter((id) => id !== p.user_id && !holderIds.includes(id));
    await notifyUsers([p.user_id], "photo_approved", note ? { ...data, text: note } : data);
    // Значки и рангове: базата ги записва сама – тук само пращаме push
    if (p.user_id) {
      const since = new Date(Date.now() - 2 * 60 * 1000).toISOString();
      const { data: fresh } = await admin.from("notifications").select("type,data").eq("user_id", p.user_id).in("type", ["badge", "rank"]).gte("created_at", since);
      for (const n of fresh ?? []) await deliver([p.user_id], n.type as string, n.data as Record<string, string>);
    }
    await notifyUsers(holderIds, "holder_new_photo", data);
    await notifyUsers(followerIds, "follow_photo", data);
  } catch (e) {
    console.error("fanout:", e);
  }
  await askMates(photoId);
}

function refresh() {
  updateTag("photos");
  updateTag("fleet");
}

// ── Спотър ───────────────────────────────────────────────────────────────

/** Адреси за качване направо в Cloudflare R2 (null = качва се както досега в Supabase). */
export async function uploadUrlsAction(id: string, types: Record<(typeof PHOTO_FILES)[number], string>): Promise<Record<(typeof PHOTO_FILES)[number], string> | null> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(id)) return null;
  if (!user.perms.includes("upload")) return null;
  for (const f of PHOTO_FILES) if (!["image/webp", "image/jpeg"].includes(types?.[f])) return null;
  return store.uploadUrls(user.id, id, types);
}

/** Чисти качените файлове, ако качването не е завършило. */
export async function discardUploadAction(id: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(id)) return;
  const db = await createSessionClient();
  const { data } = await db.from("photos").select("id").eq("id", id).maybeSingle();
  if (data) return; // снимката вече е записана – не трием
  await store.removePrivate(user.id, id);
}

export async function findSimilarAction(dhash: string) {
  if (!/^[0-9a-f]{16}$/.test(dhash)) return [];
  const db = await createSessionClient();
  const { data } = await db.rpc("find_similar_photos", { p_dhash: dhash });
  return (data ?? []) as { photo_id: string; author_name: string; fleet_number: string; distance: number }[];
}

export async function submitPhotoAction(input: {
  id: string;
  fleet: string;
  kind: string;
  line: string;
  place: string;
  ad?: string;
  /** колата е без реклама (отметката) */
  noAd?: boolean;
  /** предизвикателства, в които участва снимката (базата пуска само активните) */
  challengeIds?: number[];
  /** 🚧 линията е по променен маршрут */
  detour?: boolean;
  detourNote?: string;
  /** 🌙 🌧 само за админ – за другите се отбелязват при одобрение */
  night?: boolean;
  rain?: boolean;
  /** 🎨 рекламата е нова */
  newAd?: boolean;
  /** 🛠 авария / на буксир */
  breakdown?: boolean;
  breakdownNote?: string;
  description?: string;
  rights: boolean;
  width: number;
  height: number;
  dhash: string;
  takenAt: string | null;
  shotOn?: string;
  also?: string[];
  lat?: number | null;
  lon?: number | null;
  /** 🤝 с кого е снимано (излизат чак след като потвърдят) */
  mates?: string[];
}): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "not_authenticated" };
  if (!user.perms.includes("upload")) return { error: "noPerm" };
  if (!user.emailConfirmed) return { error: "emailNotConfirmed" };
  if (!UUID_RE.test(input.id)) return { error: "generic" };

  const kind = input.kind as PhotoKind;
  const line = clean(input.line, 12);
  const place = clean(input.place, 80);
  if (!PHOTO_KINDS.includes(kind)) return { error: "kind" };
  if (!LINE_RE.test(line)) return { error: "line" };
  if (place.length < 2) return { error: "place" };
  // Реклама: задължително – или написана, или изрично „Без реклама“
  const ad = input.noAd ? null : clean(input.ad, 80) || null;
  if (!ad && !input.noAd) return { error: "ad" };
  if (ad && saysNoAd(ad)) return { error: "adNone" }; // „няма реклама“ се отбелязва с отметката
  if (!/^[0-9a-f]{16}$/.test(input.dhash)) return { error: "generic" };

  const db = await createSessionClient();
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", clean(input.fleet, 10)).maybeSingle();
  if (!v) return { error: "vehicle" };
  const shotOn = parseDay(input.shotOn);
  if (shotOn === "bad") return { error: "date" };
  const also = await parseAlso(db, input.also, clean(input.fleet, 10));
  if (!also) return { error: "also" };
  const point = parsePoint(input.lat, input.lon);
  if (point === "bad") return { error: "generic" };

  const bad = await verifyUpload(user.id, input.id);
  if (bad) return { error: bad };

  const { data: row, error } = await db
    .from("photos")
    .insert({
      id: input.id,
      vehicle_id: v.id,
      user_id: user.id,
      kind,
      line,
      place,
      ad,
      no_ad: !ad,
      challenge_ids: (input.challengeIds ?? []).filter((n) => Number.isInteger(n) && n > 0).slice(0, 5),
      detour: Boolean(input.detour),
      detour_note: input.detour ? clean(input.detourNote, 120) || null : null,
      new_ad: Boolean(input.newAd && ad),
      breakdown: Boolean(input.breakdown),
      breakdown_note: input.breakdown ? clean(input.breakdownNote, 120) || null : null,
      description: clean(input.description, 500) || null,
      rights_shared: Boolean(input.rights),
      width: Math.round(input.width),
      height: Math.round(input.height),
      dhash: input.dhash,
      shot_on: shotOn,
      also_fleet: also,
      lat: point.lat,
      lon: point.lon,
    })
    .select("id,status")
    .single();
  if (error || !row) {
    console.error("photo insert:", error);
    return { error: error?.message?.includes("email_not_confirmed") ? "emailNotConfirmed" : error?.message?.includes("upload_banned") ? "uploadBanned" : error?.message?.includes("uploads_paused") ? "uploads_paused" : "generic" };
  }

  const taken = input.takenAt && !isNaN(Date.parse(input.takenAt)) ? new Date(input.takenAt).toISOString() : null;
  await db.from("photo_private").insert({ photo_id: row.id, taken_at: taken });
  const mates = (Array.isArray(input.mates) ? input.mates : []).filter((x) => typeof x === "string" && UUID_RE.test(x)).slice(0, MAX_MATES);
  let matesFailed = false;
  if (mates.length) {
    const { error: e } = await db.rpc("tag_mates", { p_photo: row.id, p_users: mates });
    matesFailed = Boolean(e);
    if (e) console.error("tag_mates:", e.message);
  }

  if (row.status === "approved") {
    // снимка на админа – веднага; ако файловете не станат публични, не оставяме запис със счупена снимка
    try {
      await publish(user.id, row.id);
    } catch (e) {
      console.error("publish:", e);
      await db.from("photos").delete().eq("id", row.id);
      return { error: "generic" };
    }
    // Базата изчиства отметките при качване, затова се слагат веднага след това (статус approved = качва админ)
    let flagsFailed = false;
    if (input.night || input.rain) {
      const { data: marked, error: e } = await db.from("photos").update({ is_night: Boolean(input.night), is_rain: Boolean(input.rain) }).eq("id", row.id).select("id");
      flagsFailed = Boolean(e) || !marked?.length;
      if (flagsFailed) console.error("photo flags:", e);
      else if (input.night) {
        // предизвикателствата са преброени при качването, когато снимката още не е била нощна
        const { error: c } = await createAdminClient().rpc("check_challenges", { p_user: user.id });
        if (c) console.error("check_challenges:", c);
      }
    }
    refresh();
    after(async () => {
      await fanOutApproved(row.id);
      await notifyNewAd(row.id);
      await pushFulfilledRequests(row.id);
    });
    return { ok: true, id: row.id, status: row.status, flagsFailed, matesFailed };
  } else {
    after(() => pingAdmins()); // push до админите: ново за одобрение
  }
  return { ok: true, id: row.id, status: row.status, matesFailed };
}

/** Авторът поправя отказана/чакаща снимка → отива отново за одобрение. */
export async function editPhotoAction(id: string, input: { fleet: string; kind: string; line: string; place: string; ad?: string; noAd?: boolean; description?: string; shotOn?: string; also?: string; lat?: number | null; lon?: number | null }): Promise<ActionResult> {
  if (!UUID_RE.test(id)) return { error: "generic" };
  const db = await createSessionClient();
  const kind = input.kind as PhotoKind;
  const line = clean(input.line, 12);
  const place = clean(input.place, 80);
  if (!PHOTO_KINDS.includes(kind)) return { error: "kind" };
  if (!LINE_RE.test(line)) return { error: "line" };
  if (place.length < 2) return { error: "place" };
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", clean(input.fleet, 10)).maybeSingle();
  if (!v) return { error: "vehicle" };
  const shotOn = parseDay(input.shotOn);
  if (shotOn === "bad") return { error: "date" };
  const also = await parseAlso(db, input.also, clean(input.fleet, 10));
  if (!also) return { error: "also" };
  const point = parsePoint(input.lat, input.lon);
  if (point === "bad") return { error: "generic" };
  const adv = adFields(input.ad, input.noAd);
  if ("error" in adv) return adv;
  const { error } = await db
    .from("photos")
    .update({ vehicle_id: v.id, kind, line, place, ...adv, description: clean(input.description, 500) || null, shot_on: shotOn, also_fleet: also, lat: point.lat, lon: point.lon })
    .eq("id", id);
  if (error) return { error: "generic" };
  await pingAdmins();
  return { ok: true };
}

/**
 * Авторът допълва вече одобрената си снимка – без ново одобрение, само „безопасните“ полета
 * (място, точка, дата, реклама, описание, още автобуси). Базата пази останалото.
 */
export async function completeApprovedPhotoAction(
  id: string,
  input: { place: string; ad?: string; noAd?: boolean; description?: string; shotOn?: string; also?: string; lat?: number | null; lon?: number | null }
): Promise<ActionResult> {
  if (!UUID_RE.test(id)) return { error: "generic" };
  const user = await getCurrentUser();
  if (!user) return { error: "not_authenticated" };
  const db = await createSessionClient();
  const { data: p } = await db.from("photos").select("user_id,status,also_fleet,vehicles(fleet_number)").eq("id", id).maybeSingle();
  if (!p || p.user_id !== user.id || p.status !== "approved") return { error: "generic" };
  const fleet = (p.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
  const place = clean(input.place, 80);
  if (place.length < 2) return { error: "place" };
  const shotOn = parseDay(input.shotOn);
  if (shotOn === "bad") return { error: "date" };
  const also = await parseAlso(db, input.also, fleet);
  if (!also) return { error: "also" };
  const point = parsePoint(input.lat, input.lon);
  if (point === "bad") return { error: "generic" };
  const adv = adFields(input.ad, input.noAd);
  if ("error" in adv) return adv;
  const { error } = await db
    .from("photos")
    .update({ place, ...adv, description: clean(input.description, 500) || null, shot_on: shotOn, also_fleet: also, lat: point.lat, lon: point.lon })
    .eq("id", id);
  if (error) return { error: "generic" };
  refresh();
  updateTag(`photo:${id}`);
  for (const n of new Set([fleet, ...also, ...((p.also_fleet as string[] | null) ?? [])])) if (n) updateTag(`vehicle:${n}`);
  return { ok: true };
}

export async function deletePhotoAction(id: string): Promise<ActionResult> {
  if (!UUID_RE.test(id)) return { error: "generic" };
  const user = await getCurrentUser();
  if (!user) return { error: "not_authenticated" };
  const db = await createSessionClient();
  const { data: p } = await db.from("photos").select("id,user_id").eq("id", id).maybeSingle();
  if (!p) return { error: "generic" };
  const { error } = await db.from("photos").delete().eq("id", id); // RLS: автор или админ
  if (error) return { error: "generic" };
  if (p.user_id) await store.removePrivate(p.user_id, id);
  await unpublish(id);
  refresh();
  return { ok: true };
}

/** Сваляне в пълен размер (2048 px, без воден знак) – само авторът. */
export async function originalUrlAction(id: string): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(id)) return null;
  const db = await createSessionClient();
  const { data: p } = await db.from("photos").select("user_id").eq("id", id).maybeSingle();
  if (!p || p.user_id !== user.id) return null;
  return store.originalUrl(user.id, id);
}

/** „Това е моя снимка“. */
export async function claimPhotoAction(id: string, note: string): Promise<ActionResult> {
  if (!UUID_RE.test(id)) return { error: "generic" };
  const user = await getCurrentUser();
  if (!user) return { error: "not_authenticated" };
  const db = await createSessionClient();
  const { error } = await db.from("photo_claims").insert({ photo_id: id, user_id: user.id, note: clean(note, 300) || null });
  return error ? { error: error.code === "23505" ? "already" : "generic" } : { ok: true };
}

// ── Админ ────────────────────────────────────────────────────────────────

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") throw new Error("not_admin");
  return user;
}

const REASON_TEXT: Record<RejectReason, { bg: string; en: string }> = {
  blurry: { bg: "размазана", en: "blurry" },
  dark: { bg: "твърде тъмна", en: "too dark" },
  low_quality: { bg: "ниско качество", en: "low quality" },
  cropped: { bg: "колата не се вижда цялата", en: "the vehicle is cut off" },
  obstructed: { bg: "колата е закрита (стълб, кола, хора…)", en: "the vehicle is blocked (pole, car, people…)" },
  wrong_number: { bg: "грешен номер", en: "wrong fleet number" },
  wrong_line: { bg: "грешна линия", en: "wrong line" },
  not_burgasbus: { bg: "не е кола на Бургасбус", en: "not a Burgasbus vehicle" },
  people: { bg: "видими лица на хора или номера на коли", en: "visible faces or car plates" },
  filters: { bg: "прекалено обработена (филтри, надписи)", en: "over-edited (filters, text)" },
  duplicate: { bg: "дубликат", en: "duplicate" },
  not_own: { bg: "не е твоя снимка", en: "not your photo" },
  other: { bg: "друго", en: "other" },
};

async function notifyAuthor(photoId: string, kind: "approved" | "rejected" | "edited", note = "", changes: EditChange[] = []) {
  try {
    const admin = createAdminClient();
    const { data: p } = await admin
      .from("photos")
      .select("user_id,line,reject_reason,reject_note,vehicles(fleet_number),profiles:user_id(locale,email_prefs)")
      .eq("id", photoId)
      .single();
    const row = p as unknown as {
      user_id: string | null;
      line: string;
      reject_reason: RejectReason | null;
      reject_note: string | null;
      vehicles: { fleet_number: string } | null;
      profiles: { locale: string; email_prefs: Record<string, boolean> } | null;
    } | null;
    if (!row?.user_id || row.profiles?.email_prefs?.photo_review === false) return;
    const { data: u } = await admin.auth.admin.getUserById(row.user_id);
    const email = u.user?.email;
    if (!email) return;
    const en = row.profiles?.locale === "en";
    const num = row.vehicles?.fleet_number ?? "";
    const lang = en ? "en" : "bg";
    const t = {
      approved: { s: en ? `Your photo of ${num} is approved` : `Снимката ти на ${num} е одобрена`, l: en ? "It is now visible to everyone." : "Вече се вижда от всички." },
      edited: { s: en ? `The admin corrected your photo of ${num}` : `Админът поправи снимката ти на ${num}`, l: `${en ? "What changed" : "Какво е сменено"}: ${changesText(changes, lang)}.` },
      rejected: {
        s: en ? `Your photo of ${num} was not approved` : `Снимката ти на ${num} не е одобрена`,
        l: `${en ? "Reason" : "Причина"}: ${row.reject_reason ? REASON_TEXT[row.reject_reason][lang] : "—"}${row.reject_note ? ` – ${row.reject_note}` : ""}`,
      },
    }[kind];
    const lines = [t.l];
    if (kind === "approved" && note) lines.push(`${en ? "Note from the admin" : "Бележка от админа"}: ${note}`);
    if (kind === "rejected") lines.push(en ? "You can fix it and send it again within 30 days." : "Можеш да я поправиш и да я изпратиш отново до 30 дни.");
    const href = kind === "rejected" ? `${SITE}/${lang}/me` : `${SITE}/${lang}/photo/${photoId}`;
    const html = layout({
      title: t.s,
      lines,
      image: kind === "rejected" ? undefined : publicPhotoUrl(photoId, "thumb"),
      button: { label: en ? "Open" : "Отвори", href },
      footer: en ? "You can turn off these emails in Settings." : "Можеш да спреш тези имейли от Настройки.",
    });
    await sendMail(email, `${t.s} · busspotburgas`, html, `${t.s}\n${lines.join("\n")}\n${href}`);
  } catch (e) {
    console.error("notify:", e);
  }
}

/**
 * Админът изтрива снимка (и вече публикувана) с причина.
 * Авторът получава известие в сайта + имейл с причината (имейлът идва винаги – важно е).
 */
export async function adminDeletePhotoAction(id: string, reason: string, note: string): Promise<ActionResult> {
  const me = await requireAdmin();
  if (!UUID_RE.test(id) || !REJECT_REASONS.includes(reason as RejectReason)) return { error: "generic" };
  const why = clean(note, 300);
  const admin = createAdminClient();
  const { data: p } = await admin
    .from("photos")
    .select("user_id,status,also_fleet,vehicles(fleet_number),profiles:user_id(locale,display_name)")
    .eq("id", id)
    .maybeSingle();
  const row = p as unknown as {
    user_id: string | null;
    status: string;
    also_fleet: string[] | null;
    vehicles: { fleet_number: string } | null;
    profiles: { locale: string; display_name: string | null } | null;
  } | null;
  if (!row) return { error: "generic" };
  const fleet = row.vehicles?.fleet_number ?? "";
  // имейлът на автора – взимаме го ПРЕДИ изтриването
  const email = row.user_id ? (await admin.auth.admin.getUserById(row.user_id)).data.user?.email ?? null : null;

  const db = await createSessionClient(); // през входа на админа – така се записва и в дневника
  // В кошчето за 30 дни: базата пази точките и какво е била снимката (миграция 0053)
  const { error } = await db.rpc("trash_photo", { p_id: id, p_reason: reason, p_note: why });
  if (error) return { error: "generic" };
  // Частните файлове остават за връщане. Снимка без автор има само публични файлове, затова те не се пипат.
  if (row.user_id) await unpublish(id);
  refresh();
  updateTag(`photo:${id}`);
  for (const n of new Set([fleet, ...(row.also_fleet ?? [])])) if (n) updateTag(`vehicle:${n}`);

  after(async () => {
    const en = row.profiles?.locale === "en";
    const lang = en ? "en" : "bg";
    const reasonText = REASON_TEXT[reason as RejectReason][lang] + (why ? ` – ${why}` : "");
    if (row.user_id) await notifyUsers([row.user_id], "photo_deleted", { fleet, text: reasonText });
    if (email) {
      const title = en ? `Your photo of ${fleet} was removed` : `Снимката ти на ${fleet} беше изтрита`;
      const lines = [
        `${en ? "Reason" : "Причина"}: ${reasonText}`,
        en ? "If you think this is a mistake, write to the admin from the site." : "Ако смяташ, че е грешка, пиши на админа от сайта.",
      ];
      const href = `${SITE}/${lang}/messages`;
      await sendMail(
        email,
        `${title} · busspotburgas`,
        layout({ title, lines, button: { label: en ? "Write to the admin" : "Пиши на админа", href }, footer: en ? "This email is about your photo on busspotburgas." : "Този имейл е за твоя снимка в busspotburgas." }),
        [title, ...lines, href].join("\n")
      ).catch(() => undefined);
    }
    await logAdmin({ id: me.id, name: me.profile.display_name }, "delete_photo", { table: "photos", id }, {
      about: { fleet, user: row.profiles?.display_name ?? null },
      reason: REASON_TEXT[reason as RejectReason].bg,
      note: why || null,
      was: row.status,
      emailed: Boolean(email),
    });
  });
  return { ok: true };
}

/** Връща снимка от кошчето: файловете, точките и статуса ѝ. */
export async function restorePhotoAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return { error: "generic" };
  const admin = createAdminClient();
  const [{ data: t }, { data: p }] = await Promise.all([
    admin.from("photo_trash").select("was").eq("photo_id", id).maybeSingle(),
    admin.from("photos").select("user_id,also_fleet,vehicles(fleet_number)").eq("id", id).maybeSingle(),
  ]);
  if (!t || !p) return { error: "generic" };
  const live = (t.was as { status?: string }).status === "approved";
  const author = p.user_id as string | null;
  // Първо файловете, после записът – иначе остава видима, но счупена снимка
  if (live && author) {
    try {
      await publish(author, id);
    } catch (e) {
      console.error("restore publish:", e);
      return { error: "generic" };
    }
  }
  const db = await createSessionClient();
  const { error } = await db.rpc("restore_photo", { p_id: id });
  if (error) {
    if (live && author) await unpublish(id).catch(() => {});
    return { error: "generic" };
  }
  const fleet = (p.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
  refresh();
  updateTag(`photo:${id}`);
  for (const n of new Set([fleet, ...((p.also_fleet as string[] | null) ?? [])])) if (n) updateTag(`vehicle:${n}`);
  if (author) after(() => notifyUsers([author], "photo_restored", { fleet, photo: live ? id : undefined }));
  return { ok: true };
}

/** Изтрива снимка от кошчето завинаги, заедно с файловете. */
export async function purgePhotoAction(id: string): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return { error: "generic" };
  const { data: t } = await createAdminClient().from("photo_trash").select("photo_id,photos(user_id)").eq("photo_id", id).maybeSingle();
  if (!t) return { error: "generic" };
  const uid = (t.photos as unknown as { user_id: string | null } | null)?.user_id;
  const db = await createSessionClient();
  const { error } = await db.from("photos").delete().eq("id", id);
  if (error) return { error: "generic" };
  if (uid) await store.removePrivate(uid, id);
  await unpublish(id);
  refresh();
  return { ok: true };
}

/** Бонусите на снимка (само позволените ключове). Връща колко точки са дадени. */
async function setBonuses(db: Awaited<ReturnType<typeof createSessionClient>>, id: string, keys: unknown): Promise<number | null> {
  const list = (Array.isArray(keys) ? keys : []).filter((k): k is string => typeof k === "string" && (BONUS_KEYS as string[]).includes(k));
  const { data, error } = await db.rpc("admin_set_bonuses", { p_photo: id, p_keys: list });
  return error ? null : Number(data ?? 0);
}

/** Админът сменя бонусите на вече одобрена снимка (от страницата ѝ). */
export async function adminSetBonusesAction(id: string, keys: string[]): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return { error: "generic" };
  const db = await createSessionClient();
  const { data: before } = await db.from("photos").select("user_id,bonuses,vehicles(fleet_number)").eq("id", id).maybeSingle();
  const total = await setBonuses(db, id, keys);
  if (total === null) return { error: "generic" };
  refresh();
  updateTag(`photo:${id}`);
  const had = new Set((before?.bonuses as string[] | null) ?? []);
  const added = keys.filter((k): k is BonusKey => k in BONUSES && !had.has(k));
  const plus = added.reduce((s, k) => s + BONUSES[k].pts, 0); // само новите – старите вече са му казани
  if (added.length && before?.user_id) {
    const fleet = (before.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
    after(() => notifyUsers([before.user_id as string], "bonus", { fleet, photo: id, count: plus }));
  }
  return { ok: true };
}

export async function approvePhotoAction(id: string, flags: { night: boolean; rain: boolean }, bonuses: string[] = [], comment = ""): Promise<ActionResult> {
  const note = clean(comment, 300);
  const admin = await requireAdmin();
  if (!UUID_RE.test(id)) return { error: "generic" };
  const db = await createSessionClient();
  // Първо файловете стават публични, после снимката се одобрява – иначе при грешка остава одобрена, но счупена
  const { data: cur } = await db.from("photos").select("user_id,status").eq("id", id).maybeSingle();
  if (!cur) return { error: "generic" };
  try {
    await publish(cur.user_id, id);
  } catch (e) {
    console.error("publish:", e);
    return { error: "generic" };
  }
  const { data: p, error } = await db
    .from("photos")
    .update({ status: "approved", reviewed_at: new Date().toISOString(), reviewed_by: admin.id, reject_reason: null, reject_note: null, is_night: !!flags.night, is_rain: !!flags.rain })
    .eq("id", id)
    .select("user_id")
    .single();
  if (error || !p) {
    if (cur.status !== "approved") await unpublish(id).catch(() => {});
    return { error: "generic" };
  }
  const bonus = await setBonuses(db, id, bonuses);
  refresh();
  announceApproved(id, note, p.user_id, bonus);
  return { ok: true };
}

/** Известия, push и имейл за одобрена снимка – след като админът вече е получил отговор. */
function announceApproved(id: string, note: string, author: string | null, bonus: number | null = 0) {
  after(async () => {
    if (bonus && author) {
      const { data: v } = await createAdminClient().from("photos").select("vehicles(fleet_number)").eq("id", id).maybeSingle();
      await notifyUsers([author], "bonus", { fleet: (v?.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "", photo: id, count: bonus });
    }
    await fanOutApproved(id, note);
    await notifyNewAd(id);
    await notifyAuthor(id, "approved", note);
    await pushFulfilledRequests(id);
  });
}

/** 👀 „Погледнете пак“: спотърът моли друг админ да види отказаната му снимка (веднъж за снимка). */
export async function askSecondLookAction(id: string, text: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(id)) return { error: "generic" };
  const t = clean(text, 300);
  if (t.length < 5) return { error: "text" };
  const db = await createSessionClient();
  const { error } = await db.rpc("ask_second_look", { p_photo: id, p_text: t });
  if (error) return { error: error.message.includes("already") ? "already" : "generic" };
  after(async () => {
    const admin = createAdminClient();
    const [{ data: p }, { data: admins }] = await Promise.all([
      admin.from("photos").select("reviewed_by,vehicles(fleet_number)").eq("id", id).maybeSingle(),
      admin.from("profiles").select("id").eq("role", "admin"),
    ]);
    const all = (admins ?? []).map((a) => a.id as string);
    const others = all.filter((a) => a !== p?.reviewed_by);
    await notifyUsers(others.length ? others : all, "appeal_new", { fleet: (p?.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "", author: user.profile.display_name ?? "", text: t });
  });
  return { ok: true };
}

/** 👀 Решението на другия админ. Базата не дава да решава този, който я е отказал. */
export async function judgeSecondLookAction(id: string, yes: boolean, comment: string, flags: { night: boolean; rain: boolean }): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return { error: "generic" };
  const note = clean(comment, 300);
  const db = await createSessionClient();
  if (yes) {
    // Файловете стават публични преди одобрението, както при approvePhotoAction
    const { data: open } = await db.from("photo_appeals").select("user_id").eq("photo_id", id).eq("status", "open").maybeSingle();
    if (!open) return { error: "gone" };
    try {
      await publish(open.user_id as string, id);
    } catch (e) {
      console.error("publish:", e);
      return { error: "generic" };
    }
  }
  const { data: author, error } = await db.rpc("judge_second_look", { p_photo: id, p_yes: yes, p_note: note, p_night: !!flags.night, p_rain: !!flags.rain });
  if (error) {
    if (yes) {
      // може междувременно друг да я е одобрил – тогава файловете остават публични
      const { data: cur } = await db.from("photos").select("status").eq("id", id).maybeSingle();
      if (cur && cur.status !== "approved") await unpublish(id).catch(() => {});
    }
    return { error: error.message.includes("same_admin") ? "same_admin" : error.message.includes("gone") ? "gone" : "generic" };
  }
  refresh();
  if (yes) announceApproved(id, note, author as string);
  else
    after(async () => {
      const { data: p } = await createAdminClient().from("photos").select("vehicles(fleet_number)").eq("id", id).maybeSingle();
      await notifyUsers([author as string], "appeal_no", { fleet: (p?.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "", text: note || undefined });
    });
  return { ok: true };
}

/** 🎨 Нова реклама: титулярите на колата получават известие */
async function notifyNewAd(photoId: string) {
  const admin = createAdminClient();
  const { data: p } = await admin.from("photos").select("new_ad,ad,user_id,vehicle_id,vehicles(fleet_number)").eq("id", photoId).maybeSingle();
  if (!p?.new_ad || !p.ad) return;
  const { data: holders } = await admin.from("vehicle_holders").select("user_id").eq("vehicle_id", p.vehicle_id);
  const fleet = (p.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
  await notifyUsers((holders ?? []).map((h) => h.user_id as string).filter((u) => u !== p.user_id), "new_ad", { fleet, photo: photoId, text: String(p.ad) });
}

/** Push за изпълнени заявки (известията в камбанката ги пише базата). */
async function pushFulfilledRequests(photoId: string) {
  const db = createAdminClient();
  const { data } = await db.from("photo_requests").select("user_id,fulfilled_by,vehicles(fleet_number)").eq("photo_id", photoId);
  for (const r of data ?? []) {
    const fleet = (r.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
    if (r.user_id) await deliver([r.user_id as string], "request_done", { fleet, photo: photoId });
    if (r.fulfilled_by) await deliver([r.fulfilled_by as string], "request_bonus", { fleet, photo: photoId, count: 15 });
  }
}

export async function rejectPhotoAction(id: string, reason: string, note: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!UUID_RE.test(id) || !REJECT_REASONS.includes(reason as RejectReason)) return { error: "generic" };
  const db = await createSessionClient();
  const { error } = await db
    .from("photos")
    .update({ status: "rejected", reviewed_at: new Date().toISOString(), reviewed_by: admin.id, reject_reason: reason, reject_note: clean(note, 300) || null })
    .eq("id", id);
  if (error) return { error: "generic" };
  await unpublish(id);
  refresh();
  const { data: who } = await db.from("photos").select("user_id,vehicles(fleet_number)").eq("id", id).single();
  after(async () => {
    await notifyUsers([who?.user_id], "photo_rejected", { fleet: (who?.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "" });
    await notifyAuthor(id, "rejected");
  });
  return { ok: true };
}

export type AdminPhotoEdit = { fleet: string; line: string; kind: string; place: string; ad: string; noAd: boolean; description: string; shotOn: string; also: string; lat: number | null; lon: number | null };

/**
 * Админът поправя данните на снимка – в опашката или вече публикувана
 * (номер, линия, вид, място, реклама, описание). Авторът получава известие.
 */
export async function adminEditPhotoAction(id: string, input: AdminPhotoEdit): Promise<ActionResult> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return { error: "generic" };
  const fleet = clean(input.fleet, 10);
  const line = clean(input.line, 12);
  const place = clean(input.place, 80);
  const kind = input.kind as PhotoKind;
  if (!PHOTO_KINDS.includes(kind)) return { error: "kind" };
  if (!LINE_RE.test(line)) return { error: "line" };
  if (place.length < 2) return { error: "place" };
  const db = await createSessionClient();
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", fleet).maybeSingle();
  if (!v) return { error: "vehicle" };
  const shotOn = parseDay(input.shotOn);
  if (shotOn === "bad") return { error: "date" };
  const also = await parseAlso(db, input.also, fleet);
  if (!also) return { error: "also" };
  const point = parsePoint(input.lat, input.lon);
  if (point === "bad") return { error: "generic" };
  const adv = adFields(input.ad, input.noAd);
  if ("error" in adv) return adv;
  const { data: before } = await db.from("photos").select("user_id,status,line,kind,place,ad,description,shot_on,lat,lon,also_fleet,vehicles(fleet_number)").eq("id", id).maybeSingle();
  if (!before) return { error: "generic" };
  const { error } = await db
    .from("photos")
    .update({ vehicle_id: v.id, line, kind, place, ...adv, description: clean(input.description, 500) || null, shot_on: shotOn, also_fleet: also, lat: point.lat, lon: point.lon, edited_by_admin: true })
    .eq("id", id);
  if (error) return { error: "generic" };
  if (before.status === "approved") {
    // публикувана снимка → страниците на колата (старата и новата), галерията и снимката се обновяват
    refresh();
    updateTag(`photo:${id}`);
    updateTag(`vehicle:${fleet}`);
    const old = (before.vehicles as unknown as { fleet_number: string } | null)?.fleet_number;
    if (old && old !== fleet) updateTag(`vehicle:${old}`);
    for (const n of new Set([...also, ...((before.also_fleet as string[] | null) ?? [])])) updateTag(`vehicle:${n}`);
  }
  after(async () => {
    const pin = (lat: unknown, lon: unknown) => (lat == null || lon == null ? "" : `${lat},${lon}`);
    const list = (x: unknown) => ((x as string[] | null) ?? []).join(", ");
    const changes = editChanges(
      { fleet: (before.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "", line: before.line, kind: before.kind, place: before.place, ad: before.ad ?? "", shotOn: before.shot_on ?? "", also: list(before.also_fleet), description: before.description ?? "", point: pin(before.lat, before.lon) },
      { fleet, line, kind, place, ad: adv.ad ?? "", shotOn: shotOn ?? "", also: list(also), description: clean(input.description, 500), point: pin(point.lat, point.lon) }
    );
    if (!changes.length) return; // натиснато е „Запази“, без да е сменено нещо
    await notifyUsers([before.user_id as string | null], "photo_edited", { fleet, photo: id, changes });
    await notifyAuthor(id, "edited", "", changes);
  });
  return { ok: true };
}

export async function resolveClaimAction(claimId: number): Promise<ActionResult> {
  await requireAdmin();
  const db = await createSessionClient();
  const { error } = await db.from("photo_claims").update({ resolved: true }).eq("id", claimId);
  return error ? { error: "generic" } : { ok: true };
}
