import { NextResponse } from "next/server";
import { business } from "@/config/business";
import { q } from "@/lib/db";
import { sendMail, siteUrl } from "@/lib/mail";
import { sendSms, smsConfigured } from "@/lib/sms";
import { addDays, fmtDay, hhmm, local, today, toUtc } from "@/lib/time";

export const dynamic = "force-dynamic";

type B = { id: number; reminded: boolean; start_at: Date; end_at: Date; service_name: string; customer_name: string; phone: string; email: string; pet: string; notes: string; token: string; staff_name: string; staff_email: string };

/**
 * Called by Vercel Cron (vercel.json):
 *  ?kind=client – day-before reminder by e-mail (free); also by text when SMS_CLIENT_REMINDERS=1 and Twilio is set up
 *  ?kind=staff  – morning agenda to every groomer with bookings today
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization");
  const secret = process.env.CRON_SECRET;
  if (secret ? auth !== `Bearer ${secret}` : !req.headers.get("user-agent")?.includes("vercel-cron") && process.env.NODE_ENV === "production")
    return new NextResponse("Unauthorized", { status: 401 });

  const kind = new URL(req.url).searchParams.get("kind");
  const day = kind === "staff" ? today() : addDays(today(), 1);
  const rows = await q<B>(
    `select b.*, s.name as staff_name, s.email as staff_email from bookings b join staff s on s.id = b.staff_id
     where b.status = 'booked' and b.start_at >= $1::timestamptz and b.start_at < $2::timestamptz order by b.start_at`,
    [toUtc(day, 0).toISOString(), toUtc(addDays(day, 1), 0).toISOString()],
  );
  const t = (d: Date) => hhmm(local(new Date(d)).min);

  if (kind === "staff") {
    const byStaff = new Map<string, B[]>();
    for (const r of rows) byStaff.set(r.staff_email, [...(byStaff.get(r.staff_email) ?? []), r]);
    for (const [email, list] of byStaff)
      await sendMail(
        email,
        `Today: ${list.length} booking${list.length === 1 ? "" : "s"} – ${business.short}`,
        `Morning ${list[0].staff_name}! Your bookings for ${fmtDay(day)}:\n\n${list
          .map((r) => `${t(r.start_at)}–${t(r.end_at)}  ${r.service_name}\n${r.customer_name}, ${r.phone}${r.pet ? `, ${r.pet}` : ""}${r.notes ? `\n${r.notes}` : ""}`)
          .join("\n\n")}\n\nCalendar: ${siteUrl()}/admin`,
      );
    return NextResponse.json({ sent: byStaff.size });
  }

  const texts = smsConfigured() && process.env.SMS_CLIENT_REMINDERS === "1";
  let mailed = 0, texted = 0;
  const errors: string[] = [];
  for (const r of rows) {
    const [claim] = await q("update bookings set reminded = true where id = $1 and not reminded returning id", [r.id]);
    if (!claim) continue;
    if (r.email) {
      await sendMail(
        r.email,
        `Reminder: tomorrow at ${t(r.start_at)} – ${business.name}`,
        `Hi ${r.customer_name},\n\nJust a reminder about your appointment tomorrow:\n${r.service_name}\n${fmtDay(day)}, ${t(r.start_at)}\n\n${business.address}\n\nCan't make it? Cancel here: ${siteUrl()}/cancel/${r.token}\nor call ${business.phone}.\n\n${business.name}`,
      );
      mailed++;
    }
    if (texts && r.phone) {
      const ok = await sendSms(r.phone, `${business.short}: see you tomorrow at ${t(r.start_at)}, ${business.address.split(",")[0]}, Wexford. Can't make it? Call ${business.phone}`);
      if (ok === true) texted++;
      else errors.push(ok);
    }
  }
  return NextResponse.json({ mailed, texted, tomorrow: rows.length, errors });
}
