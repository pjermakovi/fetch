/** Everything in the salon happens in Irish time; the database stores UTC. */
export const TZ = "Europe/Dublin";

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Local Irish wall-clock parts of an instant. */
export function local(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute), sec: Number(p.second) };
}

function offsetMin(d: Date) {
  const l = local(d);
  const [y, m, dd] = l.day.split("-").map(Number);
  const asUtc = Date.UTC(y, m - 1, dd, 0, l.min, l.sec);
  return Math.round((asUtc - Math.floor(d.getTime() / 1000) * 1000) / 60000);
}

/** Irish day + minutes since local midnight → UTC instant. */
export function toUtc(day: string, min: number) {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, min);
  let t = guess - offsetMin(new Date(guess)) * 60000;
  const again = guess - offsetMin(new Date(t)) * 60000;
  if (again !== t) t = again;
  return new Date(t);
}

export const today = () => local(new Date()).day;

export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 1 = Monday … 7 = Sunday */
export function weekday(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
}

export const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function toMin(s: string | null | undefined) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function fmtDur(min: number) {
  const h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`; // same in English
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "Saturday 9 January" */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function fmtDay(day: string, _lang?: string) {
  return new Intl.DateTimeFormat("en-IE", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${day}T12:00:00Z`));
}

/** "Saturday 9 January, 10:00" */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function fmtWhen(d: Date, _lang?: string) {
  const l = local(d);
  return `${fmtDay(l.day)}, ${hhmm(l.min)}`;
}
