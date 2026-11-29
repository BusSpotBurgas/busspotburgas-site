"use client";

import { useState, useTransition } from "react";
import { sendNewsAction } from "@/lib/news-actions";

type T = { placeholder: string; send: string; confirm: string; confirmOne: string; sent: string; sentOne: string; error: string; preview: string; to: string; everyone: string; filter: string };

export function AdminNews({ t, users, initialTo = "" }: { t: T; users: { id: string; name: string }[]; initialTo?: string }) {
  const [text, setText] = useState("");
  const [to, setTo] = useState(initialTo);
  const [q, setQ] = useState("");
  const shown = users.filter((u) => u.id === to || u.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toName = users.find((u) => u.id === to)?.name;
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block min-w-0">
          <span className="mb-1 block text-sm font-medium">{t.to}</span>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="w-full rounded-lg border border-line bg-canvas px-3 py-2">
            <option value="">📢 {t.everyone}</option>
            {shown.map((u) => (
              <option key={u.id} value={u.id}>✉️ {u.name}</option>
            ))}
          </select>
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-sm font-medium">&nbsp;</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.filter} className="w-full rounded-lg border border-line bg-canvas px-3 py-2" />
        </label>
      </div>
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
          <p className="mb-1 text-xs font-semibold uppercase text-muted">{t.preview}</p>
          {toName ? `✉️ ${text.trim()}` : `📢 ${text.trim()}`}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={text.trim().length < 3 || pending}
          onClick={() =>
            confirm(toName ? t.confirmOne.replace("{name}", toName) : t.confirm) &&
            start(async () => {
              const r = await sendNewsAction(text, to || undefined);
              if ("error" in r) setMsg(t.error);
              else {
                setMsg(toName ? t.sentOne.replace("{name}", toName) : t.sent.replace("{n}", String(r.count)));
                setText("");
              }
            })
          }
          className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {to ? "✉️" : "📢"} {pending ? "…" : t.send}
        </button>
        {msg && <span className="text-sm">{msg}</span>}
      </div>
    </div>
  );
}
