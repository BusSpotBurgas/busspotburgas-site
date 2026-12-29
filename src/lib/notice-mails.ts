// ✉️ Новина по имейл и 👋 писмо при одобряване.
import type { SupabaseClient } from "@supabase/supabase-js";
import { approvedPeople, mailEach, type L, type Mail } from "./broadcast";
import { layout, SITE } from "./mail-layout";

export function newsMail(text: string, l: L): Mail {
  const title = l === "bg" ? "📢 Новина от busspotburgas" : "📢 News from busspotburgas";
  const href = `${SITE}/${l}/notifications`;
  const footer = l === "bg" ? "Можеш да спреш тези имейли от Настройки → Имейли." : "You can turn off these emails in Settings → Emails.";
  return {
    subject: `📢 ${text.length > 70 ? `${text.slice(0, 69).trimEnd()}…` : text}`,
    html: layout({ title, lines: [text], button: { label: l === "bg" ? "Отвори сайта" : "Open the site", href }, footer }),
    text: [title, text, href, "", footer, `${SITE}/${l}/settings`].join("\n"),
  };
}

/** Новината до всички одобрени, които не са спрели тези имейли. */
export async function mailNews(db: SupabaseClient, text: string) {
  const mails = { bg: newsMail(text, "bg"), en: newsMail(text, "en") };
  const people = await approvedPeople(db);
  await mailEach(db, new Map(people.filter((p) => p.prefs.news !== false).map((p) => [p.id, mails[p.l]])));
}

export function welcomeMail(name: string, l: L): Mail {
  const title = l === "bg" ? `👋 Здравей, ${name}! Профилът ти е одобрен` : `👋 Welcome, ${name}!`;
  const lines =
    l === "bg"
      ? [
          "Вече можеш да качваш снимки. Ето как да започнеш:",
          "📷 Първата снимка: отвори „Качи снимка“, избери я от телефона и напиши номера на автобуса. Админ я преглежда и щом я одобри, излиза в сайта.",
          "⭐ Точки: одобрена снимка носи +10, а първа снимка на кола, която никой не е снимал, +20.",
          "🪙 Монети: всяка точка е и монета за магазина. С тях взимаш рамки, стилове за името и корици за профила. Не се плаща с истински пари.",
          "Имаш въпрос? Пиши на админите от „Съобщения“ в сайта.",
        ]
      : [
          "Your profile is approved and you can now upload photos.",
          "📷 Your first photo: open “Upload”, pick it from your phone and type the bus number. An admin reviews it, and once approved it appears on the site.",
          "⭐ Points: an approved photo earns +10, and the first photo of a bus nobody has photographed earns +20.",
          "🪙 Coins: every point is also a coin for the shop. Use them for frames, name styles and profile covers. No real money is involved.",
          "Any questions? Write to the admins from “Messages” on the site.",
        ];
  const href = `${SITE}/${l}/upload`;
  const footer = l === "bg" ? "Това писмо идва само веднъж, при одобряване на профила." : "This email is sent only once, when your profile is approved.";
  return {
    subject: `${title} · busspotburgas`,
    html: layout({ title, lines, button: { label: l === "bg" ? "Качи първата си снимка" : "Upload your first photo", href }, footer }),
    text: [title, ...lines, href, "", footer].join("\n"),
  };
}

/** Само при първото одобряване: ако одобрението е махнато и върнато, второ писмо няма. */
export async function mailWelcome(db: SupabaseClient, userId: string) {
  const [{ count }, { data: p }] = await Promise.all([
    db.from("notifications").select("id", { count: "exact" }).eq("user_id", userId).eq("type", "account_approved").limit(1),
    db.from("profiles").select("display_name,locale").eq("id", userId).maybeSingle(),
  ]);
  if (count !== 1 || !p) return;
  await mailEach(db, new Map([[userId, welcomeMail((p.display_name as string | null) ?? "спотър", p.locale === "en" ? "en" : "bg")]]));
}
