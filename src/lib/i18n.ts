/** The few texts the shared booking picker needs (the admin is English only). */
const dict = {
  "pick.none": "No free times soon.",
  "pick.calendar": "Calendar",
  "pick.more": "More",
  "pick.dayFull": "No free times this day – try another.",
} as const;
export type Key = keyof typeof dict;
export const t = (k: Key) => dict[k];
