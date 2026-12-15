"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/lib/auth-actions";
import type { Dictionary } from "@/lib/i18n";
import { saveProfileAction } from "@/lib/profile-actions";
import { stripJpegMetadata } from "@/lib/jpeg-strip";
import { createClient } from "@/lib/supabase/client";
import { BIO_MAX, BIO_MIN, CITY_GROUPS, normalizeCity } from "@/lib/cities";
import { useEquip } from "./Cosmetics";
import { frameClass } from "@/lib/shop";
import { Field, FormError, FormOk, Submit } from "./ui";

const box =
  "block w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-muted/60 focus:border-sea-400 focus:ring-4 focus:ring-sea-100";

type T = Pick<Dictionary, "onboarding" | "errors" | "settings">;
type ErrKey = keyof Dictionary["errors"];

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IN = 10 * 1024 * 1024;

/** Изрязва квадрат от средата и смалява до 512 px WebP, а на iPhone – JPEG (махат се и данните за GPS). */
async function toSquareWebp(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 512, 512);
  const as = (type: string) => new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), type, 0.86));
  const webp = await as("image/webp");
  // iPhone не записва WebP (връща PNG) – тогава JPEG без метаданни
  if (webp.type === "image/webp") return webp;
  return new Blob([new Uint8Array(stripJpegMetadata(new Uint8Array(await (await as("image/jpeg")).arrayBuffer())))], { type: "image/jpeg" });
}

/** frame: 1/2/3 = златна, сребърна, бронзова рамка (топ спотъри на миналия месец) */
export function Avatar({ url, name, size = "size-20", frame, uid, shopFrame }: { url?: string | null; name?: string | null; size?: string; frame?: 1 | 2 | 3 | null; uid?: string | null; shopFrame?: string | null }) {
  // купена рамка от магазина (по спотъра или изрично – за прегледа)
  const equipped = useEquip(uid).frame;
  const bought = shopFrame !== undefined ? shopFrame : equipped;
  const initial = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  const ring = frame === 1 ? "ring-4 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.7)]" : frame === 2 ? "ring-4 ring-slate-300" : frame === 3 ? "ring-4 ring-orange-300" : "ring-2 ring-white";
  const pic = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${size} shrink-0 rounded-full object-cover ${ring}`} />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-full bg-sea-100 font-display text-2xl font-bold text-sea-600 ${ring}`}>
      {initial}
    </span>
  );
  if (!bought || frame) return pic;
  return <span className={`${frameClass(bought)} inline-flex shrink-0`}>{pic}</span>;
}

export function ProfileForm({
  uid,
  t,
  initial,
  submitLabel,
  advance,
  onSaved,
}: {
  uid: string;
  t: T;
  initial: { display_name: string | null; tiktok: string | null; avatar_url: string | null; city?: string | null; bio?: string | null };
  submitLabel: string;
  advance?: boolean;
  onSaved?: () => void;
}) {
  // Старите свободно написани градове („Burgas“) → към града от списъка, иначе празно (трябва да избере)
  const initialCity = normalizeCity(initial.city) ?? "";
  const [state, action] = useActionState(saveProfileAction, undefined as FormState);
  const [avatar, setAvatar] = useState(initial.avatar_url ?? "");
  const [name, setName] = useState(initial.display_name ?? "");
  const [uploading, setUploading] = useState(false);
  const [avatarErr, setAvatarErr] = useState<string>();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state?.ok) onSaved?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  async function pick(file?: File) {
    setAvatarErr(undefined);
    if (!file) return;
    if (!TYPES.includes(file.type)) return setAvatarErr(t.errors.avatarType);
    if (file.size > MAX_IN) return setAvatarErr(t.errors.avatarTooBig);
    setUploading(true);
    try {
      const blob = await toSquareWebp(file);
      const db = createClient();
      const ext = blob.type === "image/jpeg" ? "jpg" : "webp";
      const path = `${uid}/${Date.now()}.${ext}`;
      const { error } = await db.storage.from("avatars").upload(path, blob, { contentType: blob.type, upsert: false });
      if (error) throw error;
      // Махаме старите снимки от папката
      const { data: old } = await db.storage.from("avatars").list(uid);
      const stale = (old ?? []).map((o) => `${uid}/${o.name}`).filter((p) => p !== path);
      if (stale.length) await db.storage.from("avatars").remove(stale);
      setAvatar(db.storage.from("avatars").getPublicUrl(path).data.publicUrl);
    } catch {
      setAvatarErr(t.errors.generic);
    } finally {
      setUploading(false);
    }
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="avatar_url" value={avatar} />
      {advance && <input type="hidden" name="advance" value="1" />}

      <div className="flex items-center gap-4">
        <Avatar url={avatar} name={name} />
        <div>
          <p className="text-sm font-medium">{t.onboarding.avatar}</p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="mt-1.5 rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:border-sea-300 hover:bg-sea-50 disabled:opacity-60"
          >
            {uploading ? "…" : avatar ? t.onboarding.changeAvatar : t.onboarding.chooseAvatar}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={TYPES.join(",")}
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>
      </div>
      <FormError message={avatarErr} />

      <Field
        label={t.onboarding.displayName}
        name="display_name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        minLength={2}
        maxLength={32}
        required
        autoComplete="nickname"
      />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink">{t.onboarding.city}</span>
        <select name="city" defaultValue={initialCity} required className={box}>
          <option value="" disabled>
            {t.onboarding.cityPick}
          </option>
          {CITY_GROUPS.map((g, i) => (
            <optgroup key={i} label={t.onboarding.cityGroups[i] ?? g.label.bg}>
              {g.cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="mt-1 block text-xs text-muted">{t.onboarding.cityHint}</span>
      </label>
      <Field
        label={t.onboarding.tiktok}
        hint={t.onboarding.tiktokHint}
        name="tiktok"
        defaultValue={initial.tiktok ?? ""}
        maxLength={25}
        pattern="@?[A-Za-z0-9._]{2,24}"
        required
        autoCapitalize="none"
      />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-ink">{t.onboarding.bio}</span>
        <textarea
          name="bio"
          defaultValue={initial.bio ?? ""}
          required
          minLength={BIO_MIN}
          maxLength={BIO_MAX}
          rows={3}
          placeholder={t.onboarding.bioPlaceholder}
          className={box}
        />
        <span className="mt-1 block text-xs text-muted">{t.onboarding.bioHint}</span>
      </label>
      <FormError message={state?.error ? (t.errors[state.error as ErrKey] ?? t.errors.generic) : undefined} />
      {!advance && <FormOk message={state?.ok ? t.settings.saved : undefined} />}
      <Submit disabled={uploading}>{submitLabel}</Submit>
    </form>
  );
}
