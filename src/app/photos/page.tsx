import type { Metadata } from "next";
import { TextPage } from "@/components/TextPage";
import { DESTINATIONS } from "@/data/destinations";
import { PHOTOS } from "@/data/destinations/photos";

export const metadata: Metadata = {
  title: "Photo credits | Drift",
  description: "Who took the photos in Drift, and under which licence.",
};

const credits = DESTINATIONS.map(({ slug, city }) => ({
  city,
  ...PHOTOS[slug as keyof typeof PHOTOS],
})).sort((a, b) => a.city.localeCompare(b.city, "en"));

export default function PhotosPage() {
  return (
    <TextPage title="Photo credits">
      <p className="mt-3 max-w-[50ch] t-body">
        All photos of the built-in places come from Wikimedia Commons. Drift shows them smaller
        and cropped to fit the screen. Thank you to everyone who shared them.
      </p>
      <ul className="mt-6 grid gap-x-6 border-b border-[var(--separator)] min-[700px]:grid-cols-2">
        {credits.map(({ city, author, page, license, licenseUrl }) => (
          <li key={city} className="min-w-0 border-t border-[var(--separator)] py-2">
            <p className="t-headline">{city}</p>
            <p className="break-words t-subhead">
              <a
                href={page}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center underline underline-offset-4"
              >
                {author}
              </a>
              ,{" "}
              <a
                href={licenseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center underline underline-offset-4"
              >
                {license}
              </a>
            </p>
          </li>
        ))}
      </ul>
    </TextPage>
  );
}
