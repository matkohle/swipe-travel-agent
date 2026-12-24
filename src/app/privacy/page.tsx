import type { Metadata } from "next";
import type { ReactNode } from "react";
import { TextPage } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Privacy | Drift",
  description: "What Drift stores, where, and who else gets to see something.",
};

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 max-w-[62ch] space-y-2 border-t border-[var(--separator)] pt-4">
      <h2 className="t-title-2">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <TextPage title="Privacy">
      <p className="mt-3 max-w-[50ch] t-body">
        Drift works without an account. It has no database, no ads and no tracking.
      </p>

      <Part title="In your browser">
        <p className="t-body">
          Your search, swipes, saved trips, countries, colour mode, the shared results you sent
          and any keys you add are stored in this browser. Built-in trips are put together here too, so that search is not
          sent anywhere. Only your own keys change that, see the last part.
        </p>
        <p className="t-body">
          Booking texts and calendar files you use to fill in Been there are read here as well.
          Only the countries you confirm are kept.
        </p>
        <p className="t-body">
          To remove them, use Profile, Settings, or clear the site data in your browser.
        </p>
      </Part>

      <Part title="Swipe together">
        <p className="t-body">
          The link holds places, dates, kinds of trip and your yes or no to each place. It
          holds no name, no email, no departure city and no budget. Anyone who has the link can
          read it. That part of a link is not sent to the Drift server when it is opened, but
          the app you send it with can see it.
        </p>
      </Part>

      <Part title="Who else is involved">
        <ul className="list-disc space-y-2 pl-5 t-body">
          <li>
            <strong>Vercel</strong> hosts Drift. Like any host it receives your IP address and
            the pages you ask for.
          </li>
          <li>
            <strong>Wikimedia</strong> delivers the photos, so it receives your IP address and
            which photos are loaded.
          </li>
          <li>
            <strong>Links to other sites</strong>, such as Google Flights, Google Hotels and
            Wikivoyage, open only when you tap them. Search links carry the place, dates and number of people, and for flights where
            you start. After that the rules of that site apply.
          </li>
        </ul>
      </Part>

      <Part title="Only if you sign in and add keys">
        <p className="t-body">
          Under Profile, Advanced you can sign in with Google. Google then tells Drift your
          name, email address and picture. They are kept in a signed cookie for up to seven
          days, and in this browser.
        </p>
        <p className="t-body">
          If you add your own keys, a live search sends your search, a summary of your taste and
          the countries to leave out through the Drift server to the services those keys belong
          to, for example Gemini, DeepSeek or SerpApi. Your keys go along with each request.
          Drift does not store them on its server.
        </p>
      </Part>
    </TextPage>
  );
}
