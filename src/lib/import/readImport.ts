import { isCalendar, readCalendar } from "@/lib/import/calendar";
import { findCountries, type FoundCountry } from "@/lib/import/findCountries";

export const MAX_IMPORT_BYTES = 1_000_000;

export type ImportProblem = "empty" | "too-large" | "wrong-file" | "unreadable";

export type ImportResult =
  | { problem: ImportProblem }
  | {
      problem: null;
      countries: FoundCountry[];
      /** Calendar events that were left out. */
      skipped: { future: number; cancelled: number; undated: number };
    };

export function readImportText(text: string, now: Date): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) return { problem: "too-large" };
  if (!text.trim()) return { problem: "empty" };
  if (!isCalendar(text)) {
    return {
      problem: null,
      countries: findCountries(text),
      skipped: { future: 0, cancelled: 0, undated: 0 },
    };
  }
  const calendar = readCalendar(text, now);
  if (!calendar) return { problem: "unreadable" };
  const { text: events, ...skipped } = calendar;
  return { problem: null, countries: findCountries(events), skipped };
}

export async function readImportFile(file: File, now: Date): Promise<ImportResult> {
  const isCalendarFile = /\.(?:ics|ical)$/i.test(file.name) || file.type === "text/calendar";
  const isTextFile = /\.txt$/i.test(file.name) || file.type === "text/plain";
  if (!isCalendarFile && !isTextFile) return { problem: "wrong-file" };
  if (file.size > MAX_IMPORT_BYTES) return { problem: "too-large" };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { problem: "unreadable" };
  }
  if (!text.trim()) return { problem: "empty" };
  if (text.includes("\0") || (isCalendarFile && !isCalendar(text))) return { problem: "unreadable" };
  return readImportText(text, now);
}
