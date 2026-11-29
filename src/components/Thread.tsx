"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { markThreadReadAction, sendThreadMessageAction } from "@/lib/thread-actions";
import type { ThreadMessage } from "@/lib/threads";

type T = { admin: string; you: string; spotter: string; placeholder: string; send: string; empty: string; noThread: string; rateLimit: string; error: string; read: string };

/**
 * Разговор админ ↔ спотър.
 *  asAdmin – гледа админът (пише на userId); иначе – самият спотър (отговаря).
 */
export function Thread({ messages, userId, asAdmin, lang, t }: { messages: ThreadMessage[]; userId: string; asAdmin: boolean; lang: string; t: T }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const canWrite = asAdmin || messages.some((m) => m.from_admin);

  // Прочетено (само когато има нещо ново)
  useEffect(() => {
    markThreadReadAction(asAdmin ? userId : undefined).catch(() => {});
  }, [asAdmin, userId, messages.length]);

  // Обновяване на всеки 30 секунди, само докато разговорът се гледа (и веднага при връщане в раздела)
  useEffect(() => {
    let last = Date.now();
    const tick = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (Date.now() - last < 25000) return;
      last = Date.now();
      try {
        router.refresh();
      } catch {}
    };
    const id = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [router]);
  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [messages.length]);

  // Часът винаги по българско време – еднакъв на сървъра и в браузъра
  const when = (s: string) =>
    new Date(s).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Sofia" });
  const mine = (m: ThreadMessage) => (asAdmin ? m.from_admin : !m.from_admin);

  return (
    <div className="space-y-4">
      <div className="max-h-[60dvh] space-y-3 overflow-y-auto rounded-card border border-line bg-canvas p-3 sm:p-4">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{t.empty}</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex ${mine(m) ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] ${mine(m) ? "rounded-br-md bg-sea-500 text-white" : "rounded-bl-md border border-line bg-surface"}`}>
                <p suppressHydrationWarning className={`mb-0.5 text-[11px] font-semibold ${mine(m) ? "text-white/80" : "text-muted"}`}>
                  {mine(m) ? t.you : m.from_admin ? `🛡 ${t.admin}` : t.spotter} · {when(m.created_at)}
                </p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                {asAdmin && m.from_admin && m.read_by_user_at && <p className="mt-0.5 text-right text-[10px] text-white/70">✓✓ {t.read}</p>}
              </div>
            </div>
          ))
        )}
        <div ref={end} />
      </div>

      {canWrite ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            start(async () => {
              setErr(undefined);
              const r = await sendThreadMessageAction(text, asAdmin ? userId : undefined);
              if ("ok" in r) {
                setText("");
                router.refresh();
              } else setErr(r.error === "rate_limit" ? t.rateLimit : r.error === "no_thread" ? t.noThread : t.error);
            });
          }}
          className="flex items-end gap-2"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder={t.placeholder}
            className="min-w-0 flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 outline-none focus:border-sea-400"
          />
          <button type="submit" disabled={pending || !text.trim()} className="shrink-0 rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600 disabled:opacity-40">
            {pending ? "…" : t.send}
          </button>
        </form>
      ) : (
        <p className="text-sm text-muted">{t.noThread}</p>
      )}
      {err && <p className="text-sm text-scrapped">{err}</p>}
    </div>
  );
}
