import { getSetting, q, type Addon, type Prices } from "@/lib/db";
import { ADDONS } from "@/lib/db";
import { PAGE, SCRIPT } from "@/site/page";

export const dynamic = "force-dynamic";

/** JSON that is safe inside a <script> tag. */
const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** The public site: Edie's page, with the services, prices and add-ons she edits in the admin. */
export async function GET() {
  const [services, addons] = await Promise.all([
    q<{ id: number; name: string; description: string; img: string; prices: Prices; duration_min: number }>(
      "select id, name, description, img, prices, duration_min from services where active order by sort, id",
    ),
    getSetting<Addon[]>("addons"),
  ]);
  const svc = services.map((s) => ({ id: s.id, name: s.name, mins: s.duration_min, img: s.img, desc: s.description, prices: s.prices }));
  const script = `const SVC=${json(svc)};\nconst ADDONS=${json(addons ?? ADDONS)};\n${SCRIPT}`;
  return new Response(PAGE.replace("__SCRIPT__", () => script), {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
