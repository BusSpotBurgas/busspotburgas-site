"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import Cropper from "react-easy-crop";
import type { MateOption } from "@/lib/mates";
import type { Dictionary } from "@/lib/i18n";
import {
  INPUT_TYPES,
  MAX_INPUT_BYTES,
  blurBoxes,
  cropThumb,
  dhash,
  encode,
  loadScaled,
  readTakenAt,
  resized,
  watermark,
  DISPLAY_EDGE,
  type Area,
  type Box,
} from "@/lib/image";
import { claimPhotoAction, findSimilarAction, submitPhotoAction, discardUploadAction, uploadUrlsAction } from "@/lib/photo-actions";
import { FILE_LIMITS, LINE_RE, MAX_ALSO, PHOTO_KINDS, saysNoAd, sofiaDay, type PhotoKind } from "@/lib/photo-shared";
import { clearDraft, readDraft, saveDraftFields, saveDraftFiles } from "@/lib/draft";
import { takeShared } from "@/lib/shared-photos";
import { NO_EDIT, isEdited, moveBoxes, renderEdit, type Edit } from "@/lib/photo-edit";
import { holdReload } from "@/lib/reload-lock";
import { createClient } from "@/lib/supabase/client";
import { AdInput } from "./AdInput";
import { MatePicker } from "./Mates";
import { Confetti } from "./GameClient";
import { MapPicker, type Point } from "./MapPicker";
import { PlacePicker, spotOf, type Spot } from "./PlacePicker";
import type { LinePlaces } from "@/lib/photo-map";
import { PhotoEdit } from "./PhotoEdit";
import { FormError, fmt } from "./ui";

type T = { upload: Dictionary["upload"]; kinds: Dictionary["kinds"] };
type VehicleOption = { fleet_number: string; model: string; model_id?: string; photos?: number; mine?: boolean; request?: boolean };
export type UploadChallenge = { id: number; title: string; kind: string; param: string | null; target: number; points: number };
const normLine = (s: string) => s.replace(/\s+/g, "").toUpperCase();
/** Отговаря ли снимката на предизвикателството? null = не може да се каже предварително (нощна – освен при админ, който сам я отбелязва) */
function matchesChallenge(c: UploadChallenge, v: VehicleOption | undefined, line: string, kind: string, night: boolean | null): boolean | null {
  if (c.kind === "vehicles") return true;
  if (c.kind === "model") return Boolean(v && v.model_id === c.param);
  if (c.kind === "line") return normLine(line) !== "" && normLine(line) === normLine(c.param ?? "");
  if (c.kind === "kind") return kind === c.param;
  if (c.kind === "night") return night;
  return null;
}
/** Какво пази черновата освен самите снимки. */
type Draft = {
  pos: number; sent: number; step: 1 | 2 | 3 | 4; edit: Edit; boxes: Box[]; crop: { x: number; y: number }; zoom: number; area: Area | null;
  fleet: string; line: string; place: string; spot?: Spot; kind: PhotoKind | ""; night: boolean; rain: boolean; ad: string; noAd: boolean; detour: boolean; detourNote: string;
  newAd: boolean; breakdown: boolean; breakdownNote: string; joined: number[]; shotOn: string; point: Point; also: string[]; description: string;
  /** липсва в черновите отпреди „Снимахме заедно“ */
  mates?: string[];
};
type Similar = { photo_id: string; author_name: string; fleet_number: string };

// Най-много снимки, избрани наведнъж
const MAX_BATCH = 10;

const input =
  "block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] outline-none transition placeholder:text-muted/60 focus:border-sea-400 focus:ring-4 focus:ring-sea-100";

function copyCanvas(src: HTMLCanvasElement) {
  const c = document.createElement("canvas");
  c.width = src.width;
  c.height = src.height;
  c.getContext("2d")!.drawImage(src, 0, 0);
  return c;
}

export function Uploader({
  t,
  lang,
  uid,
  authorName,
  isAdmin,
  vehicles,
  initialFleet,
  stops = [],
  streets = [],
  linePlaces = {},
  watermarkOpts,
  ads = [],
  challenges = [],
  pausedUntil = null,
  spotters = [],
}: {
  t: T;
  lang: string;
  uid: string;
  authorName: string;
  isAdmin: boolean;
  vehicles: VehicleOption[];
  initialFleet?: string;
  stops?: string[];
  /** улици и места извън спирките */
  streets?: string[];
  /** спирките и улиците на всяка линия */
  linePlaces?: LinePlaces;
  /** къде и колко голям е водният знак (от настройките на спотъра) */
  watermarkOpts?: { pos: "br" | "bl" | "tr" | "tl"; size: "s" | "m" | "l" };
  ads?: string[];
  /** активните предизвикателства днес */
  challenges?: UploadChallenge[];
  /** админът е спрял качването до… (съобщение за обновяване) */
  pausedUntil?: string | null;
  /** 🤝 кого може да отбележи */
  spotters?: MateOption[];
}) {
  const u = t.upload;
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [phase, setPhase] = useState<"pick" | "busy" | "faces" | "edit" | "crop">("pick");
  const [busyText, setBusyText] = useState("");
  const [err, setErr] = useState<string>();

  const base = useRef<HTMLCanvasElement | null>(null);
  // снимката преди изправянето – така промяната може да се върне без загуба
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [edit, setEdit] = useState<Edit>(NO_EDIT);
  const [draft, setDraft] = useState<{ files: File[]; fields: Draft } | null>(null);
  const [takenAt, setTakenAt] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [preview, setPreview] = useState<string>();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [similar, setSimilar] = useState<Similar[]>([]);
  const [claimed, setClaimed] = useState<string[]>([]);

  const [fleet, setFleet] = useState(initialFleet ?? "");
  const [search, setSearch] = useState(initialFleet ?? "");
  const [line, setLine] = useState("");
  const [place, setPlace] = useState("");
  // 🚏 на спирка или 🛣 другаде
  const [spot, setSpot] = useState<Spot>("");
  const [kind, setKind] = useState<PhotoKind | "">("");
  // 🌙 🌧 само за админ: неговите снимки не минават през опашката, където се отбелязват
  const [night, setNight] = useState(false);
  const [rain, setRain] = useState(false);
  const [ad, setAd] = useState("");
  const [noAd, setNoAd] = useState(false);
  // 🚧 линията е по променен маршрут
  const [detour, setDetour] = useState(false);
  const [detourNote, setDetourNote] = useState("");
  const [newAd, setNewAd] = useState(false);
  const [breakdown, setBreakdown] = useState(false);
  const [breakdownNote, setBreakdownNote] = useState("");
  // предизвикателства, в които участва тази снимка
  const [joined, setJoined] = useState<number[]>([]);
  const [earned, setEarned] = useState(0);
  const [shotOn, setShotOn] = useState("");
  const [point, setPoint] = useState<Point>(null);
  const [also, setAlso] = useState<string[]>([]);
  const [alsoInput, setAlsoInput] = useState("");
  const [description, setDescription] = useState("");
  const [mates, setMates] = useState<string[]>([]);
  const [rights, setRights] = useState(false);
  const [result, setResult] = useState<"pending" | "approved">();

  // Преглед със замазаните лица (обновява се при всяка промяна на замазванията)
  useEffect(() => {
    if (!base.current || (phase !== "faces" && phase !== "crop")) return;
    let url = "";
    let cancelled = false;
    const c = copyCanvas(base.current);
    blurBoxes(c, boxes);
    c.toBlob(
      (b) => {
        if (!b || cancelled) return;
        url = URL.createObjectURL(b);
        setPreview(url);
      },
      "image/jpeg",
      0.85
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [boxes, phase]);

  // Няколко снимки наведнъж: опашка, минава се през тях една по една
  const [queue, setQueue] = useState<File[]>([]);
  const [pos, setPos] = useState(0);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [sent, setSent] = useState(0); // колко снимки от опашката вече са изпратени

  // Зарежда снимка; връща текст на грешката, ако не става
  async function load(file: File): Promise<string | undefined> {
    if (!INPUT_TYPES.includes(file.type)) return u.errors.type;
    if (file.size > MAX_INPUT_BYTES) return u.errors.size;
    try {
      const [c, taken] = await Promise.all([loadScaled(file), readTakenAt(file)]);
      if (Math.max(c.width, c.height) < 800) return u.errors.small;
      base.current = c;
      setSource(c);
      setEdit(NO_EDIT);
      setTakenAt(taken);
      // Датата от снимката (ако я има) – спотърът може да я смени
      setShotOn(taken ? sofiaDay(taken) : "");
      setSimilar([]);
      setClaimed([]);
      findSimilarAction(dhash(c)).then(setSimilar).catch(() => {});
      // Без автоматично търсене на лица – спотърът сам докосва, ако иска да замаже нещо
      setBoxes([]);
      setArea(null);
      setZoom(1);
      setCrop({ x: 0, y: 0 });
      return undefined;
    } catch {
      return u.errors.generic;
    }
  }

  // Отваря първата годна снимка от опашката, започвайки от start
  async function openFrom(files: File[], start: number) {
    setPhase("busy");
    setBusyText(u.processing);
    const bad: string[] = [];
    for (let i = start; i < files.length; i++) {
      const e = await load(files[i]);
      if (!e) {
        setPos(i);
        setSkipped((s) => [...s, ...bad]);
        setStep(1);
        setPhase("faces");
        return true;
      }
      bad.push(files.length > 1 ? `${files[i].name} – ${e}` : e);
    }
    setSkipped((s) => [...s, ...bad]);
    setPhase("pick");
    if (files.length === 1 && bad[0]) setErr(bad[0]);
    return false;
  }

  async function pick(list?: FileList | File[] | null) {
    setErr(undefined);
    const files = Array.from(list ?? []).slice(0, MAX_BATCH);
    if (!files.length) return;
    setQueue(files);
    setSkipped([]);
    setSent(0);
    setDraft(null);
    const ok = await openFrom(files, 0);
    if (ok) await saveDraftFiles(uid, files);
    if (!ok && files.length > 1) setErr(u.errors.noneUsable);
  }

  const openShared = useRef(pick);

  // 📝 Чернова: ако спотърът излезе или телефонът затвори сайта, снимката и попълненото го чакат
  useEffect(() => {
    let gone = false;
    void (async () => {
      const shared = await takeShared(); // „Сподели → busspot“ от галерията
      if (shared.length) return openShared.current(shared);
      const d = await readDraft<Draft>(uid);
      if (!gone) setDraft(d);
    })();
    return () => {
      gone = true;
    };
  }, [uid]);

  useEffect(() => {
    if (step === 5 || !source || (phase !== "faces" && phase !== "crop")) return;
    const fields: Draft = { pos, sent, step, edit, boxes, crop, zoom, area, fleet, line, place, spot, kind, night, rain, ad, noAd, detour, detourNote, newAd, breakdown, breakdownNote, joined, shotOn, point, also, description, mates };
    const id = setTimeout(() => void saveDraftFields(uid, fields), 300);
    return () => clearTimeout(id);
  }, [uid, source, phase, pos, sent, step, edit, boxes, crop, zoom, area, fleet, line, place, spot, kind, night, rain, ad, noAd, detour, detourNote, newAd, breakdown, breakdownNote, joined, shotOn, point, also, description, mates]);

  async function resume({ files, fields: f }: { files: File[]; fields: Draft }) {
    setErr(undefined);
    setPhase("busy");
    setBusyText(u.processing);
    const e = await load(files[f.pos]);
    setDraft(null);
    if (e || !base.current) {
      setPhase("pick");
      setErr(e ?? u.errors.generic);
      void clearDraft(uid);
      return;
    }
    if (isEdited(f.edit)) base.current = renderEdit(base.current, f.edit);
    setQueue(files);
    setPos(f.pos);
    setSent(f.sent);
    setEdit(f.edit);
    setBoxes(f.boxes);
    setCrop(f.crop);
    setZoom(f.zoom);
    setArea(f.area);
    setFleet(f.fleet);
    setSearch(f.fleet);
    setLine(f.line);
    setPlace(f.place);
    setSpot(f.spot ?? spotOf(f.place, stops));
    setKind(f.kind);
    setNight(f.night);
    setRain(f.rain);
    setAd(f.ad);
    setNoAd(f.noAd);
    setDetour(f.detour);
    setDetourNote(f.detourNote);
    setNewAd(f.newAd);
    setBreakdown(f.breakdown);
    setBreakdownNote(f.breakdownNote);
    setJoined(f.joined.filter((id) => challenges.some((c) => c.id === id)));
    setShotOn(f.shotOn);
    setPoint(f.point);
    setAlso(f.also);
    setDescription(f.description);
    setMates((f.mates ?? []).filter((id) => spotters.some((x) => x.id === id)));
    setStep(f.area ? f.step : 1);
    setPhase(f.step > 1 && f.area ? "crop" : "faces");
  }

  function applyEdit(next: Edit) {
    if (source) {
      base.current = isEdited(next) ? renderEdit(source, next) : source;
      setBoxes(moveBoxes(source, edit, next, boxes));
      setEdit(next);
      setArea(null);
      setZoom(1);
      setCrop({ x: 0, y: 0 });
    }
    setPhase("faces");
  }

  // Следваща снимка от опашката – колата, линията, мястото и видът остават от предишната
  async function nextPhoto() {
    setErr(undefined);
    const ok = await openFrom(queue, pos + 1);
    if (ok) {
      // Всяка снимка може да е на друга кола – колата, линията, рекламата, описанието
      // и другите автобуси започват празни; мястото, точката и видът остават
      setResult(undefined);
      setFleet(initialFleet ?? "");
      setSearch(initialFleet ?? "");
      setLine("");
      setAd("");
      setNoAd(false);
      setDetour(false);
      setDetourNote("");
      setNewAd(false);
      setBreakdown(false);
      setBreakdownNote("");
      setDescription("");
      setAlso([]);
      setAlsoInput("");
      setJoined([]);
    } else {
      // Няма повече годни снимки – край на опашката
      setQueue((q) => q.slice(0, pos + 1));
      setStep(5);
    }
  }

  const batch = queue.length > 1;
  const hasNext = batch && pos + 1 < queue.length;

  function tapFace(e: MouseEvent<HTMLImageElement>) {
    const c = base.current;
    if (!c) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * c.width;
    const y = ((e.clientY - r.top) / r.height) * c.height;
    const hit = boxes.findIndex((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (hit >= 0) return setBoxes(boxes.filter((_, i) => i !== hit));
    const s = Math.round(c.width * 0.07);
    setBoxes([...boxes, { x: Math.max(0, x - s / 2), y: Math.max(0, y - s / 2), w: s, h: s * 1.2 }]);
  }

  const matches = useMemo(() => {
    const q = search.trim();
    if (!q) {
      // препоръчани: моите титуляри, коли със заявка, коли без снимка – после останалите
      const score = (v: VehicleOption) => (v.mine ? 0 : v.request ? 1 : v.photos === 0 ? 2 : 3);
      return [...vehicles].sort((a, b) => score(a) - score(b)).slice(0, 24);
    }
    return vehicles.filter((v) => v.fleet_number.includes(q)).slice(0, 24);
  }, [search, vehicles]);

  async function submit() {
    const c0 = base.current;
    if (!c0 || !area) return;
    setErr(undefined);
    if (!vehicles.some((v) => v.fleet_number === fleet)) return setErr(u.errors.vehicle);
    if (!LINE_RE.test(line.trim())) return setErr(u.errors.line);
    if (place.trim().length < 2) return setErr(u.errors.place);
    if (!kind) return setErr(u.errors.kind);
    if (!ad.trim() && !noAd) return setErr(u.errors.ad);
    if (!noAd && saysNoAd(ad)) return setErr(u.errors.adNone);

    setPhase("busy");
    setBusyText(u.uploading);
    const id = crypto.randomUUID();
    const db = createClient();
    const paths: string[] = [];
    let r2Used = false;
    const release = holdReload();
    try {
      const clean = copyCanvas(c0);
      blurBoxes(clean, boxes);
      const display = resized(clean, DISPLAY_EDGE);
      watermark(display, authorName, watermarkOpts);
      const [original, displayBlob, thumb] = await Promise.all([
        encode(clean, FILE_LIMITS.original, 0.9),
        encode(display, FILE_LIMITS.display, 0.88),
        encode(cropThumb(clean, area), FILE_LIMITS.thumb, 0.82),
      ]);
      const files = [
        ["original", original],
        ["display", displayBlob],
        ["thumb", thumb],
      ] as const;
      // Cloudflare R2: сървърът дава временни адреси и файловете отиват направо там
      const urls = await uploadUrlsAction(id, { original: original.type, display: displayBlob.type, thumb: thumb.type });
      if (urls) {
        r2Used = true;
        const res = await Promise.all(files.map(([name, blob]) => fetch(urls[name], { method: "PUT", body: blob, headers: { "content-type": blob.type } })));
        if (res.some((r) => !r.ok)) throw new Error("upload_missing");
      } else {
        for (const [name, blob] of files) {
          const path = `${uid}/${id}/${name}`;
          const { error } = await db.storage.from("photos-private").upload(path, blob, { contentType: blob.type, upsert: false });
          if (error) throw new Error("upload_missing");
          paths.push(path);
        }
      }
      const r = await submitPhotoAction({
        id,
        fleet,
        kind,
        line: line.trim(),
        place: place.trim(),
        ad: noAd ? "" : ad,
        noAd,
        challengeIds: joined,
        detour,
        detourNote: detour ? detourNote : "",
        night: isAdmin && night,
        rain: isAdmin && rain,
        newAd: newAd && !noAd && Boolean(ad.trim()),
        breakdown,
        breakdownNote: breakdown ? breakdownNote : "",
        description,
        rights,
        width: clean.width,
        height: clean.height,
        dhash: dhash(clean),
        takenAt,
        shotOn,
        also,
        lat: point?.lat ?? null,
        lon: point?.lon ?? null,
        mates,
      });
      if (!r.ok) throw new Error(r.error ?? "generic");
      setEarned(pointsMax);
      setResult(r.status === "approved" ? "approved" : "pending");
      setSent((n) => n + 1);
      // черновата: следващата снимка от опашката или нищо
      if (hasNext)
        void saveDraftFields(uid, {
          pos: pos + 1, sent: sent + 1, step: 1, edit: NO_EDIT, boxes: [], crop: { x: 0, y: 0 }, zoom: 1, area: null, fleet: initialFleet ?? "", line: "", place, spot, kind, night, rain, ad: "", noAd: false,
          detour: false, detourNote: "", newAd: false, breakdown: false, breakdownNote: "", joined: [], shotOn: "", point, also: [], description: "", mates,
        } satisfies Draft);
      else void clearDraft(uid);
      if (r.flagsFailed) setErr(u.errors.flags);
      else if (r.matesFailed) setErr(u.errors.mates);
      setStep(5);
      setPhase("pick"); // край на „Качвам…“ – иначе кръгчето остава да се върти над готовия екран
    } catch (e) {
      if (paths.length) await db.storage.from("photos-private").remove(paths);
      if (r2Used) await discardUploadAction(id).catch(() => {});
      const key = (e instanceof Error ? e.message : "generic") as keyof typeof u.errors;
      setErr(u.errors[key] ?? u.errors.generic);
      setPhase("crop");
    } finally {
      release();
    }
  }

  function reset() {
    void clearDraft(uid);
    base.current = null;
    setSource(null);
    setEdit(NO_EDIT);
    setStep(1);
    setPhase("pick");
    setBoxes([]);
    setSimilar([]);
    setClaimed([]);
    setArea(null);
    setZoom(1);
    setCrop({ x: 0, y: 0 });
    setFleet(initialFleet ?? "");
    setSearch(initialFleet ?? "");
    setLine("");
    setPlace("");
    setSpot("");
    setKind("");
    setNight(false);
    setRain(false);
    setAd("");
    setNoAd(false);
    setDetour(false);
    setDetourNote("");
    setNewAd(false);
    setBreakdown(false);
    setBreakdownNote("");
    setShotOn("");
    setPoint(null);
    setAlso([]);
    setAlsoInput("");
    setDescription("");
    setMates([]);
    setRights(false);
    setResult(undefined);
    setErr(undefined);
    setQueue([]);
    setPos(0);
    setSkipped([]);
    setSent(0);
    setJoined([]);
  }

  const steps = [u.step1, u.step2, u.step3, u.step4];
  // Колко точки може да вземе с тази снимка (след одобрение)
  const chosen = vehicles.find((v) => v.fleet_number === fleet);
  const pointsParts = [
    { n: 10, l: u.ptPhoto },
    ...(chosen?.photos === 0 ? [{ n: 20, l: u.ptFirst }] : []),
    ...(chosen?.request ? [{ n: 15, l: u.ptRequest }] : []),
    ...challenges.filter((c) => joined.includes(c.id) && c.target === 1 && matchesChallenge(c, chosen, line, kind, isAdmin ? night : null) !== false).map((c) => ({ n: c.points, l: "🎯" })),
  ];
  const pointsMax = pointsParts.reduce((a, b) => a + b.n, 0);
  const busy = phase === "busy" && step < 5;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-display text-[clamp(1.9rem,8.5vw,3.2rem)] leading-[1.1]">{u.title}</h1>
      <p className="mt-2 text-muted">{u.lead}</p>

      {pausedUntil && (
        <p className="mt-4 rounded-card border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
          🛠 {fmt(u.paused, { time: new Date(pausedUntil).toLocaleTimeString(lang === "en" ? "en-GB" : "bg-BG", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" }) })}
        </p>
      )}

      {step < 5 && (
        <ol className="relative mt-6 grid grid-cols-4">
          <span className="absolute inset-x-[12.5%] top-5 h-1 rounded-full bg-line" aria-hidden="true" />
          <span className="absolute left-[12.5%] top-5 h-1 rounded-full bg-sea-500 transition-all duration-500" style={{ width: `${((step - 1) / 3) * 75}%` }} aria-hidden="true" />
          {steps.map((s, i) => {
            const n = i + 1;
            const done = n < step;
            const now = n === step;
            return (
              <li key={s} className="relative flex flex-col items-center gap-1.5 text-center">
                <span
                  className={`grid size-11 place-items-center rounded-full border-2 text-lg transition ${
                    done ? "border-sea-500 bg-sea-500 text-white" : now ? "border-sea-500 bg-surface shadow-[0_0_0_4px_rgba(11,111,164,0.15)]" : "border-line bg-surface opacity-60"
                  }`}
                >
                  {done ? "✓" : ["📷", "🚌", "🛣", "📝"][i]}
                </span>
                <span className={`text-[11px] font-semibold sm:text-xs ${now ? "text-sea-600" : "text-muted"}`}>{s}</span>
              </li>
            );
          })}
        </ol>
      )}

      {step >= 2 && step < 5 && preview && (
        <div className="mt-5 flex items-center gap-3 rounded-card border border-line bg-surface p-2.5 shadow-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="aspect-video w-28 shrink-0 rounded-lg object-cover" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {fleet ? <span className="num rounded-md bg-ink px-2 py-0.5 text-sm font-extrabold text-white">{fleet}</span> : <span className="text-sm text-muted">🚌 …</span>}
              {line.trim() && <span className="rounded-md bg-sea-500 px-2 py-0.5 text-sm font-bold text-white">{line.trim()}</span>}
              {detour && <span className="rounded-md bg-amber-400 px-2 py-0.5 text-xs font-bold text-white">🚧</span>}
              {breakdown && <span className="rounded-md bg-red-500 px-2 py-0.5 text-xs font-bold text-white">🛠</span>}
              {newAd && !noAd && <span className="rounded-md bg-violet-500 px-2 py-0.5 text-xs font-bold text-white">🎨</span>}
              {night && <span className="rounded-md bg-canvas px-2 py-0.5 text-xs" title={u.night}>🌙</span>}
              {rain && <span className="rounded-md bg-canvas px-2 py-0.5 text-xs" title={u.rain}>🌧</span>}
              {kind && <span className="rounded-md bg-canvas px-2 py-0.5 text-xs font-semibold">{t.kinds[kind]}</span>}
            </div>
            <p className="truncate text-xs text-muted">
              {[place.trim() && `📍 ${place.trim()}`, noAd ? `🚫 ${u.noAd}` : ad.trim() && `📢 ${ad.trim()}`].filter(Boolean).join(" · ") || vehicles.find((v) => v.fleet_number === fleet)?.model || " "}
            </p>
          </div>
        </div>
      )}

      <div className="mt-5 rounded-card border border-line bg-surface p-5 shadow-card sm:p-7">
        {busy && (
          <div className="flex flex-col items-center gap-3 py-12 text-muted">
            <span className="size-8 animate-spin rounded-full border-4 border-sea-100 border-t-sea-500" />
            {busyText}
          </div>
        )}

        {!busy && step === 1 && phase === "pick" && draft && (
          <div className="mb-4 rounded-xl bg-sea-50 p-4">
            <p className="font-semibold">📝 {lang === "en" ? "You have an unfinished photo" : "Имаш недовършена снимка"}{draft.fields.fleet && <span className="num"> · {draft.fields.fleet}</span>}</p>
            <p className="mt-0.5 text-sm text-muted">{lang === "en" ? "The photo and what you filled in are kept on this device." : "Снимката и попълненото се пазят на това устройство."}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => resume(draft)} className="min-h-11 rounded-xl bg-sea-500 px-5 font-semibold text-white hover:bg-sea-600">
                {lang === "en" ? "Continue" : "Продължи"}
              </button>
              <button type="button" onClick={() => (setDraft(null), void clearDraft(uid))} className="min-h-11 rounded-xl px-4 font-semibold text-scrapped">
                {lang === "en" ? "Delete it" : "Изтрий я"}
              </button>
            </div>
          </div>
        )}

        {!busy && step === 1 && phase === "pick" && (
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-sea-200 bg-sea-50/50 px-4 py-14 text-center transition hover:border-sea-400">
            <span className="text-4xl" aria-hidden="true">📷</span>
            <span className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white">{u.choose}</span>
            <span className="text-xs text-muted">{u.chooseHint}</span>
            <span className="text-xs text-muted">{fmt(u.chooseMany, { n: MAX_BATCH })}</span>
            <input
              type="file"
              multiple
              accept={INPUT_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                pick(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        )}

        {!busy && batch && step < 5 && (
          <div className="mb-4 space-y-1 rounded-xl bg-sea-50 px-4 py-2.5 text-sm">
            <p className="font-semibold text-sea-700">{fmt(u.batchOf, { i: pos + 1, n: queue.length })}</p>
            {sent > 0 && step === 1 && <p className="text-muted">{u.batchPrefill}</p>}
          </div>
        )}

        {!busy && skipped.length > 0 && step === 1 && (
          <div className="mb-4 rounded-xl border border-stop/30 bg-sand px-4 py-2.5 text-sm">
            <p className="font-semibold">{u.skippedTitle}</p>
            <ul className="mt-1 list-disc pl-5 text-muted">
              {skipped.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}

        {!busy && step === 1 && phase === "edit" && source && <PhotoEdit source={source} initial={edit} lang={lang} onCancel={() => setPhase("faces")} onDone={applyEdit} />}

        {!busy && step === 1 && phase === "faces" && preview && (
          <div className="space-y-4">
            <p className="text-sm text-muted">{boxes.length ? fmt(u.facesFound, { n: boxes.length }) : u.facesNone}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt={u.faceTap} onClick={tapFace} className="w-full cursor-crosshair rounded-xl" />
            <button type="button" onClick={() => setPhase("edit")} className="min-h-11 w-full rounded-xl border border-line px-4 font-semibold hover:bg-canvas">
              ✂️ {lang === "en" ? "Straighten and crop" : "Изправи и изрежи"}{isEdited(edit) && " ✓"}
            </button>
            {similar.length > 0 && (
              <div className="rounded-xl border border-stop/30 bg-sand p-4 text-sm">
                <p className="font-semibold">{u.duplicateTitle}</p>
                <ul className="mt-2 space-y-2">
                  {similar.map((s) => (
                    <li key={s.photo_id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>{fmt(u.duplicateBy, { n: s.fleet_number, author: s.author_name })}</span>
                      {claimed.includes(s.photo_id) ? (
                        <span className="text-xs text-run">{u.claimSent}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await claimPhotoAction(s.photo_id, "");
                            if (r.ok || r.error === "already") setClaimed((c) => [...c, s.photo_id]);
                          }}
                          className="rounded-lg border border-line bg-surface px-3 py-1 text-xs font-semibold hover:border-sea-300"
                        >
                          {u.claim}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={reset} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">
                {u.back}
              </button>
              {hasNext && (
                <button type="button" onClick={nextPhoto} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">
                  {u.skipPhoto}
                </button>
              )}
              <button type="button" onClick={() => setPhase("crop")} className="flex-1 rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600">
                {similar.length ? u.duplicateContinue : u.next}
              </button>
            </div>
          </div>
        )}

        {!busy && step === 1 && phase === "crop" && preview && (
          <div className="space-y-4">
            <div>
              <p className="font-semibold">{u.cropTitle}</p>
              <p className="text-sm text-muted">{u.cropHint}</p>
            </div>
            <div className="relative aspect-video overflow-hidden rounded-xl bg-night">
              <Cropper
                image={preview}
                crop={crop}
                zoom={zoom}
                aspect={16 / 9}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_, px) => setArea(px)}
              />
            </div>
            <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-sea-500" aria-label="zoom" />
            <div className="flex gap-3">
              <button type="button" onClick={() => setPhase("faces")} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">
                {u.back}
              </button>
              <button type="button" disabled={!area} onClick={() => setStep(2)} className="flex-1 rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600 disabled:opacity-50">
                {u.next}
              </button>
            </div>
          </div>
        )}

        {!busy && step === 2 && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">{u.vehicle}</span>
              <input
                className={`${input} num text-lg`}
                inputMode="numeric"
                value={search}
                placeholder={u.vehiclePlaceholder}
                onChange={(e) => {
                  setSearch(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setFleet("");
                }}
              />
            </label>
            {!search && <p className="-mb-1 text-xs text-muted">{u.legend}</p>}
            <ul className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
              {matches.map((v) => (
                <li key={v.fleet_number}>
                  <button
                    type="button"
                    onClick={() => {
                      setFleet(v.fleet_number);
                      setSearch(v.fleet_number);
                    }}
                    aria-pressed={fleet === v.fleet_number}
                    className={`w-full rounded-xl border px-2 py-2 text-left transition ${
                      fleet === v.fleet_number ? "border-sea-500 bg-sea-500 text-white" : "border-line bg-surface hover:border-sea-300"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className="num text-base font-bold">{v.fleet_number}</span>
                      <span className="text-xs" aria-hidden="true">
                        {v.mine && "⭐"}
                        {v.request && "📣"}
                        {v.photos === 0 && "🆕"}
                      </span>
                    </span>
                    <span className={`block truncate text-[11px] ${fleet === v.fleet_number ? "text-white/80" : "text-muted"}`}>{v.model}</span>
                    {(v.photos === 0 || v.request) && (
                      <span className={`block text-[10px] font-bold ${fleet === v.fleet_number ? "text-white" : "text-run"}`}>
                        +{(v.photos === 0 ? 20 : 0) + (v.request ? 15 : 0)} {u.pts}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
            <div className="rounded-xl border border-line bg-canvas p-3">
              <p className="text-sm font-medium">🚌 {u.also}</p>
              <p className="mt-0.5 text-xs text-muted">{u.alsoHint}</p>
              {also.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {also.map((n) => (
                    <li key={n}>
                      <button type="button" onClick={() => setAlso(also.filter((x) => x !== n))} className="num rounded-lg bg-sea-500 px-2.5 py-1 text-sm font-bold text-white" aria-label={`${n} ✕`}>
                        {n} ✕
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {also.length < MAX_ALSO && (
                <div className="mt-2 flex gap-2">
                  <input
                    className={`${input} num`}
                    inputMode="numeric"
                    value={alsoInput}
                    placeholder={u.vehiclePlaceholder}
                    onChange={(e) => setAlsoInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const n = alsoInput;
                      if (!vehicles.some((v) => v.fleet_number === n) || n === fleet) return setErr(u.errors.also);
                      setErr(undefined);
                      if (!also.includes(n)) setAlso([...also, n]);
                      setAlsoInput("");
                    }}
                    className="shrink-0 rounded-xl border border-line bg-surface px-4 font-semibold hover:border-sea-300"
                  >
                    + {u.alsoAdd}
                  </button>
                </div>
              )}
            </div>
            <FormError message={err} />
            <Nav onBack={() => setStep(1)} onNext={() => (vehicles.some((v) => v.fleet_number === fleet) ? (setErr(undefined), setStep(3)) : setErr(u.errors.vehicle))} t={u} />
          </div>
        )}

        {!busy && step === 3 && (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">{u.line}</span>
              <input className={input} value={line} maxLength={12} placeholder={u.linePlaceholder} onChange={(e) => setLine(e.target.value)} />
            </label>
            <div className={`rounded-xl border p-3 ${detour ? "border-amber-400/60 bg-amber-400/15" : "border-line bg-canvas"}`}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                <input type="checkbox" checked={detour} onChange={(e) => setDetour(e.target.checked)} className="size-4.5 accent-amber-500" />
                🚧 {u.detour}
              </label>
              <p className="mt-1 text-xs text-muted">{u.detourHint}</p>
              {detour && (
                <input className={`${input} mt-2`} value={detourNote} maxLength={120} placeholder={u.detourPh} onChange={(e) => setDetourNote(e.target.value)} />
              )}
            </div>
            <div className={`rounded-xl border p-3 ${breakdown ? "border-red-400/60 bg-red-400/15" : "border-line bg-canvas"}`}>
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                <input type="checkbox" checked={breakdown} onChange={(e) => setBreakdown(e.target.checked)} className="size-4.5 accent-red-500" />
                🛠 {u.breakdown}
              </label>
              {breakdown && (
                <input className={`${input} mt-2`} value={breakdownNote} maxLength={120} placeholder={u.breakdownPh} onChange={(e) => setBreakdownNote(e.target.value)} />
              )}
            </div>
            <PlacePicker t={u} input={input} line={line} detour={detour} spot={spot} place={place} stops={stops} streets={streets} linePlaces={linePlaces} onChange={(s, p) => { setSpot(s); setPlace(p); setErr(undefined); }} />
            <details className="rounded-xl border border-line bg-canvas p-3">
              <summary className="cursor-pointer text-sm font-medium">📍 {u.pin}{point ? " ✓" : ""}</summary>
              <p className="mb-2 mt-1 text-xs text-muted">{u.pinHint}</p>
              <MapPicker value={point} onChange={setPoint} clearLabel={u.pinClear} />
            </details>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">📅 {u.shotOn}</span>
              <input type="date" className={input} value={shotOn} min="2000-01-01" max={sofiaDay()} onChange={(e) => setShotOn(e.target.value)} />
              <span className="mt-1 block text-xs text-muted">{takenAt ? u.shotOnFromPhoto : u.shotOnHint}</span>
            </label>
            <FormError message={err} />
            <Nav
              onBack={() => setStep(2)}
              onNext={() => {
                if (!LINE_RE.test(line.trim())) return setErr(u.errors.line);
                if (!spot) return setErr(u.errors.spot);
                if (place.trim().length < 2) return setErr(spot === "stop" ? u.errors.stop : u.errors.street);
                if (shotOn && (shotOn < "2000-01-01" || shotOn > sofiaDay())) return setErr(u.errors.date);
                setErr(undefined);
                setStep(4);
              }}
              t={u}
            />
          </div>
        )}

        {!busy && step === 4 && (
          <div className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">{u.kind}</legend>
              <div className="grid grid-cols-2 gap-2">
                {PHOTO_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    aria-pressed={kind === k}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${kind === k ? "border-sea-500 bg-sea-500 text-white" : "border-line hover:border-sea-300"}`}
                  >
                    {t.kinds[k]}
                  </button>
                ))}
              </div>
            </fieldset>
            {isAdmin && (
              <div className="grid grid-cols-2 gap-2">
                {([["🌙", u.night, night, setNight], ["🌧", u.rain, rain, setRain]] as const).map(([icon, text, on, set]) => (
                  <label key={text} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold ${on ? "border-sea-500 bg-sea-50 text-sea-700" : "border-line"}`}>
                    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="size-4.5 accent-sea-500" />
                    {icon} {text}
                  </label>
                ))}
              </div>
            )}
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">{u.ad} <span className="text-scrapped">*</span></span>
              {noAd ? (
                <p className={`${input} text-muted`}>🚫 {u.noAd}</p>
              ) : (
                <AdInput className={input} value={ad} onChange={setAd} ads={ads} placeholder={u.adPlaceholder} hint={u.adHint} />
              )}
            </label>
            {!noAd && saysNoAd(ad) && (
              <p role="alert" className="-mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
                👇 {u.errors.adNone}
              </p>
            )}
            <label className={`-mt-2 flex w-fit cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${noAd ? "border-sea-500 bg-sea-50 text-sea-700" : "border-line"}`}>
              <input
                type="checkbox"
                checked={noAd}
                onChange={(e) => {
                  setNoAd(e.target.checked);
                  if (e.target.checked) setAd("");
                }}
                className="size-4.5 accent-sea-500"
              />
              🚫 {u.noAd}
            </label>
            {!noAd && ad.trim() && !saysNoAd(ad) && (
              <label className={`flex w-fit cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${newAd ? "border-violet-400 bg-violet-50 text-violet-800" : "border-line"}`}>
                <input type="checkbox" checked={newAd} onChange={(e) => setNewAd(e.target.checked)} className="size-4.5 accent-violet-500" />
                🎨 {u.newAd}
              </label>
            )}
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">{u.description}</span>
              <textarea className={`${input} min-h-24`} value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
            </label>
            {spotters.length > 0 && (
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">🤝 {u.mates}</legend>
                <MatePicker options={spotters} value={mates} onChange={setMates} lang={lang} />
                <p className="mt-1.5 text-sm text-muted">{u.matesHint}</p>
              </fieldset>
            )}
            <label className="flex items-start gap-2.5 text-sm">
              <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 size-4.5 shrink-0 accent-sea-500" />
              <span>{u.rights}</span>
            </label>
            {challenges.length > 0 && (
              <div className="space-y-2 rounded-xl border border-sea-200 bg-sea-50/60 p-3">
                <p className="text-sm font-bold">🎯 {u.chTitle}</p>
                <p className="-mt-1 text-xs text-muted">{u.chHint}</p>
                {challenges.map((c) => {
                  const v = vehicles.find((x) => x.fleet_number === fleet);
                  const m = matchesChallenge(c, v, line, kind, isAdmin ? night : null);
                  const on = joined.includes(c.id);
                  return (
                    <label key={c.id} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border bg-surface p-3 text-sm ${on ? "border-sea-500 shadow-[0_0_0_3px_rgba(11,111,164,0.12)]" : "border-line"}`}>
                      <input type="checkbox" checked={on} onChange={(e) => setJoined(e.target.checked ? [...joined, c.id] : joined.filter((x) => x !== c.id))} className="mt-0.5 size-4.5 shrink-0 accent-sea-500" />
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{c.title}</span> <span className="font-bold text-run">+{c.points} {u.pts}</span>
                        {c.target > 1 && <span className="text-xs text-muted"> · {fmt(u.chTarget, { n: c.target })}</span>}
                        <span className={`block text-xs font-semibold ${m === true ? "text-run" : m === false ? "text-scrapped" : "text-muted"}`}>
                          {m === true ? `✅ ${u.chYes}` : m === false ? `⚠️ ${u.chNo}` : `ℹ️ ${u.chMaybe}`}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
              <span className="text-xs text-muted">
                {pointsParts.map((x) => `+${x.n} ${x.l}`).join(" · ")}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted">{u.willEarn}</span>
                <span className="font-display text-xl font-extrabold text-run">+{pointsMax}</span>
              </span>
            </div>

            <FormError message={err} />
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(3)} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">
                {u.back}
              </button>
              <button type="button" onClick={submit} disabled={Boolean(pausedUntil) && !isAdmin} className="flex-1 rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600 disabled:opacity-50">
                {isAdmin ? u.submitAdmin : u.submit} ✓
              </button>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="py-6 text-center">
            <Confetti fire />
            <p className="text-5xl" aria-hidden="true">🎉</p>
            <p className="mt-2 font-display text-2xl font-extrabold">{u.doneTitle}</p>
            {earned > 0 && (
              <p className="mx-auto mt-3 w-fit rounded-full bg-run/10 px-4 py-1.5 font-display text-lg font-extrabold text-run">
                {fmt(result === "approved" ? u.earnedNow : u.earnedSoon, { n: earned })}
              </p>
            )}
            {joined.length > 0 && <p className="mt-2 text-sm font-semibold text-sea-700">🎯 {fmt(u.chJoined, { n: joined.length })}</p>}
            <p className="mt-2 text-muted">{result === "approved" ? u.doneApproved : u.donePending}</p>
            <FormError message={err} />
            {batch && !hasNext && <p className="mt-2 font-semibold text-sea-700">{fmt(u.batchDone, { n: queue.length })}</p>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {hasNext ? (
                <button type="button" onClick={nextPhoto} className="rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600">
                  {fmt(u.nextPhoto, { i: pos + 2, n: queue.length })}
                </button>
              ) : (
                <button type="button" onClick={reset} className="rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600">
                  {u.another}
                </button>
              )}
              <Link href={`/${lang}/me/photos`} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">
                {u.myPhotos}
              </Link>
              <button
                type="button"
                onClick={() => {
                  const text = fmt(u.shareText, { fleet });
                  const url = `${location.origin}/${lang}/bus/${fleet}`;
                  if (navigator.share) navigator.share({ title: "busspotburgas", text, url }).catch(() => {});
                  else navigator.clipboard?.writeText(`${text} ${url}`).then(() => alert(u.copied)).catch(() => {});
                }}
                className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas"
              >
                📤 {u.share}
              </button>
            </div>
          </div>
        )}

        {!busy && step === 1 && phase === "pick" && <div className="mt-3"><FormError message={err} /></div>}
      </div>
    </div>
  );
}

function Nav({ onBack, onNext, t }: { onBack: () => void; onNext: () => void; t: Dictionary["upload"] }) {
  return (
    <div className="flex gap-3">
      <button type="button" onClick={onBack} className="rounded-xl border border-line px-5 py-3 font-semibold hover:bg-canvas">
        {t.back}
      </button>
      <button type="button" onClick={onNext} className="flex-1 rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600">
        {t.next}
      </button>
    </div>
  );
}
