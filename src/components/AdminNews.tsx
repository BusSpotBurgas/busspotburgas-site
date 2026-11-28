"use client";

import { useState, useTransition } from "react";
import { sendNewsAction } from "@/lib/news-actions";

type T = { placeholder: string; send: string; confirm: string; sent: string; error: string; preview: string };

export function AdminNews({ t }: { t: T }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <textarea
        value={text}
        maxLength={300}
        rows={4}
        placeholder={t.placeholder}
        onChange={(e) => setText(e.target.value)}
        className="w-full rounded-lg border border-line bg-canvas px-3 py-2"
      />
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{text.length}/300</span>
      </div>
      {text.trim() && (
        <div className="rounded-lg bg-canvas p-3 text-sm">
          <p className="mb-1 text-xs font-semibold uppercase text-muted">{t.preview}</p>📢 {text.trim()}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={text.trim().length < 3 || pending}
          onClick={() =>
            confirm(t.confirm) &&
            start(async () => {
              const r = await sendNewsAction(text);
              if ("error" in r) setMsg(t.error);
              else {
                setMsg(t.sent.replace("{n}", String(r.count)));
                setText("");
              }
            })
          }
          className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          📢 {pending ? "…" : t.send}
        </button>
        {msg && <span className="text-sm">{msg}</span>}
      </div>
    </div>
  );
}
