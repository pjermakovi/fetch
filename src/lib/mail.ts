import nodemailer from "nodemailer";
import { business } from "@/config/business";

export function siteUrl() {
  // take just the address, even if a pasted command ended up in the variable
  const url = process.env.SITE_URL?.match(/https?:\/\/[^\s|"']+/)?.[0];
  if (url) return url.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

export const mailConfigured = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

let transport: nodemailer.Transporter | null = null;

/**
 * Sends through any SMTP account (Gmail app password works).
 * Without SMTP settings the mail is only logged, so bookings never fail because of e-mail.
 */
export async function sendMail(to: string | null | undefined, subject: string, text: string) {
  if (!to || !/@/.test(to) || /\.invalid$/i.test(to)) return;
  if (!mailConfigured()) {
    console.log(`[mail not sent – SMTP not set up] ${to}: ${subject}\n${text}`);
    return;
  }
  const port = Number(process.env.SMTP_PORT || 465);
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  try {
    await transport.sendMail({
      from: process.env.MAIL_FROM || `${business.name} <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.55;color:#1d1d1f">${text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/(https?:\/\/\S+)/g, '<a href="$1">$1</a>')
        .replace(/\n/g, "<br>")}</div>`,
    });
  } catch (e) {
    console.error("[mail klaida]", to, subject, e);
  }
}
