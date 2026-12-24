export interface CalendarText {
  /** Title, place and notes of the events that have begun. */
  text: string;
  future: number;
  cancelled: number;
  undated: number;
}

const TEXT_FIELDS = ["SUMMARY", "LOCATION", "DESCRIPTION"];
const CANCELLED_TITLE = /^\W{0,3}(?:cancell?ed|abgesagt|storniert)\b/i;

export const isCalendar = (text: string) => /^\uFEFF?\s{0,100}BEGIN:VCALENDAR/i.test(text);

const unescape = (value: string) =>
  value.replaceAll(/\\([\\;,nN])/g, (_, char: string) => (char.toLowerCase() === "n" ? "\n" : char));

/** `NAME;PARAM="a:b":value` */
function property(line: string) {
  let isQuoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') isQuoted = !isQuoted;
    else if (line[i] === ":" && !isQuoted) {
      return { name: line.slice(0, i).split(";")[0].toUpperCase(), value: line.slice(i + 1) };
    }
  }
  return null;
}

/** A time without a zone is read as this device's own, which is close enough for "has it begun". */
function startOf(value: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/i.exec(value.trim());
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map((part) => Number(part ?? 0));
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return match[7]
    ? Date.UTC(year, month - 1, day, hour, minute, second)
    : new Date(year, month - 1, day, hour, minute, second).getTime();
}

/** Null if the file holds no calendar that can be read. */
export function readCalendar(source: string, now: Date): CalendarText | null {
  if (!isCalendar(source)) return null;
  const lines = source.replaceAll(/(?:\r\n|\r|\n)[ \t]/g, "").split(/\r\n|\r|\n/);

  const result: CalendarText = { text: "", future: 0, cancelled: 0, undated: 0 };
  const texts: string[] = [];
  const open: string[] = [];
  let event: Map<string, string> | null = null;
  let isAllCancelled = false;
  let hasEnded = false;

  for (const line of lines) {
    const field = property(line);
    if (!field) continue;
    const { name, value } = field;
    if (name === "BEGIN") {
      open.push(value.trim().toUpperCase());
      if (open.at(-1) === "VEVENT") event = new Map();
    } else if (name === "END") {
      const kind = open.pop();
      if (kind === "VCALENDAR") hasEnded = true;
      if (kind !== "VEVENT" || !event) continue;
      const start = startOf(event.get("DTSTART") ?? "");
      if (
        isAllCancelled ||
        event.get("STATUS")?.trim().toUpperCase() === "CANCELLED" ||
        CANCELLED_TITLE.test(event.get("SUMMARY") ?? "")
      ) {
        result.cancelled++;
      } else if (start === null) result.undated++;
      else if (start > now.getTime()) result.future++;
      else texts.push(TEXT_FIELDS.map((key) => unescape(event?.get(key) ?? "")).join("\n"));
      event = null;
    } else if (open.at(-1) === "VEVENT") {
      // Not in a reminder inside the event, which has its own description.
      if (event && !event.has(name)) event.set(name, value);
    } else if (name === "METHOD" && value.trim().toUpperCase() === "CANCEL") {
      isAllCancelled = true;
    }
  }

  const count = texts.length + result.future + result.cancelled + result.undated;
  if (count === 0 && !hasEnded) return null;
  return { ...result, text: texts.join("\n\n") };
}
