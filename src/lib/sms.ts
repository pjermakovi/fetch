/** Twilio SMS. The sender shows as SMS_FROM (default "Fetching"); Edie's own Twilio account pays for the texts. */
export const smsConfigured = () => Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);

/** Irish numbers: "087 123 4567", "87 123 4567", "+353 87 123 4567" → "+353871234567"; anything else that starts with + is kept. */
export function toE164(phone: string) {
  const p = phone.replace(/[^\d+]/g, "");
  if (p.startsWith("+")) return p.length >= 9 ? p : null;
  if (p.startsWith("00")) return `+${p.slice(2)}`;
  if (p.startsWith("353") && p.length >= 11) return `+${p}`;
  if (p.startsWith("08") && p.length === 10) return `+353${p.slice(1)}`;
  if (p.startsWith("8") && p.length === 9) return `+353${p}`;
  return null;
}

const plain = (s: string) => s.replace(/[–—]/g, "-");

/** true when Twilio accepted the message, otherwise the reason (shown in the cron response for debugging). */
export async function sendSms(phone: string, text: string): Promise<true | string> {
  const to = toE164(phone);
  if (!to) return `netinkamas numeris: ${phone}`;
  if (!smsConfigured()) {
    console.log(`[SMS not sent – Twilio not set up] ${to}: ${text}`);
    return "Twilio nenustatytas";
  }
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}` },
    body: new URLSearchParams({ To: to, From: process.env.SMS_FROM || "Fetching", Body: plain(text) }),
  }).catch((e) => (console.error("[sms]", e), null));
  if (res?.ok) return true;
  const why = res ? `${res.status} ${await res.text().catch(() => "")}`.slice(0, 300) : "nepavyko prisijungti prie Twilio";
  console.error("[sms]", to, why);
  return why;
}
