const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "just now", "5 minutes ago", "3 hours ago", "2 days ago", after a week "on Dec 4". */
export function formatAge(iso: string, now = Date.now()): string {
  const age = now - Date.parse(iso);
  if (Number.isNaN(age)) return "at an unknown time";
  if (age < MINUTE) return "just now";
  if (age >= 7 * DAY) {
    const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
    return `on ${day.format(Date.parse(iso))}`;
  }
  const [size, unit] = age < HOUR ? [MINUTE, "minute"] : age < DAY ? [HOUR, "hour"] : [DAY, "day"];
  const count = Math.floor(age / Number(size));
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}
