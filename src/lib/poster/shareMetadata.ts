import type { Metadata } from "next";

export const HOME_TITLE = "Drift: swipe your next trip";
export const HOME_DESCRIPTION = "Swipe through trips that fit your budget. Real flight and hotel prices, and layovers worth a visit.";
export const TOGETHER_TITLE = "Swipe together on Drift";
export const TOGETHER_DESCRIPTION =
  "A friend picked from ten places. Swipe yours, then see where you both want to go.";

/** Title and link preview of one page. The picture comes from its `opengraph-image`. */
export function shareMetadata(title: string, description: string, url: string): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, url, siteName: "Drift", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}
