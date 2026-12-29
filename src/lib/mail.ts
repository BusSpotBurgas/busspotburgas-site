import "server-only";

import nodemailer from "nodemailer";

// Имейли от Gmail акаунта на сайта (парола за приложение в GMAIL_APP_PASSWORD – само в Netlify/.env.local).
const USER = process.env.GMAIL_USER ?? "busspotburgas@gmail.com";
const PASS = process.env.GMAIL_APP_PASSWORD ?? "";
export { layout, SITE } from "./mail-layout";

export const mailEnabled = Boolean(PASS);

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: USER, pass: PASS },
  });
  return transport;
}

export async function sendMail(to: string, subject: string, html: string, text: string) {
  if (!mailEnabled || !to) return false;
  try {
    await getTransport().sendMail({ from: `"busspotburgas" <${USER}>`, to, subject, html, text });
    return true;
  } catch (e) {
    console.error("mail:", e);
    return false;
  }
}
