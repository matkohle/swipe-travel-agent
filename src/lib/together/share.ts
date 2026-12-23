export type ShareOutcome = "shared" | "cancelled" | "copied" | "manual";

/** The system's share sheet, else the clipboard, else the person copies it. */
export async function shareLink(url: string, text: string): Promise<ShareOutcome> {
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "Drift", text, url });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "manual";
  }
}
