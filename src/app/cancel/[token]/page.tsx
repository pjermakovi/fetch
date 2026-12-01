import Link from "next/link";
import { revalidatePath } from "next/cache";
import { business } from "@/config/business";
import { getBooking, mailCancelled } from "@/lib/booking";
import { q } from "@/lib/db";
import { fmtWhen } from "@/lib/time";

export const metadata = { robots: { index: false } };

async function cancel(formData: FormData) {
  "use server";
  const b = await getBooking("token", String(formData.get("token")));
  if (!b || b.status !== "booked" || new Date(b.start_at) < new Date()) return;
  await q("update bookings set status = 'cancelled' where id = $1", [b.id]);
  await mailCancelled(b, true);
  revalidatePath(`/cancel/${b.token}`);
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b = await getBooking("token", token);
  const past = b && new Date(b.start_at) < new Date();
  return (
    <main className="grid min-h-svh place-items-center bg-paper px-5 py-16">
      <div className="w-full max-w-md rounded-[28px] bg-white p-8 text-center shadow-sm">
        <p className="text-sm font-semibold text-accent">{business.name}</p>
        {!b ? (
          <p className="mt-4 text-xl font-semibold">Booking not found.</p>
        ) : (
          <>
            <h1 className="mt-3 text-2xl">{b.status === "cancelled" ? "Appointment cancelled" : "Cancel your appointment?"}</h1>
            <p className="mt-4 text-lg">{b.service_name}</p>
            <p className="mt-1 text-ink/60 first-letter:uppercase">{fmtWhen(new Date(b.start_at))}</p>
            {b.status === "booked" && !past && (
              <form action={cancel} className="mt-8">
                <input type="hidden" name="token" value={token} />
                <button className="w-full rounded-full bg-ink px-6 py-3.5 font-semibold text-white">Yes, cancel it</button>
              </form>
            )}
            {b.status === "cancelled" && <p className="mt-6 text-ink/60">Thanks for letting us know. See you another time!</p>}
            {past && b.status === "booked" && <p className="mt-6 text-ink/60">This appointment has already passed.</p>}
          </>
        )}
        <Link href="/#book" className="mt-6 inline-block text-sm font-medium text-accent">Book another time ›</Link>
      </div>
    </main>
  );
}
