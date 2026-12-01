/** One colour per groomer (by their order), the same in the calendar and in the schedules. */
export const STAFF_COLORS = ["#5a2d82", "#c2410c", "#0f766e", "#1d4ed8", "#be185d", "#4d7c0f"];
export const staffColor = (order: number[], id: number) => STAFF_COLORS[Math.max(0, order.indexOf(id)) % STAFF_COLORS.length];
