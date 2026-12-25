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
        You sign in with Google. Your trips and searches stay in your browser. Drift stores
        only one thing on a server, and only if you switch it on: your API keys, encrypted.
        There are no ads and no tracking.
      </p>

      <Part title="In your browser">
        <p className="t-body">
          Your last searches with what they found, checked prices, swipes, saved trips,
          countries, colour mode, the shared results you sent and any keys you add are stored in
          this browser. After you sign out they stay here, hidden until you sign in again. The feed and the quick look without
          signing in are put together here too, so they are not sent anywhere.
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
            the pages you ask for. Until you choose an airport, Drift uses the rough place that
            Vercel derives from this address to start with the closest one. Drift does not
            store the address or the place. Only the airport can end up in this browser, with
            your search.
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

      <Part title="Signing in">
        <p className="t-body">
          Google tells Drift your name, email address and picture. They are kept in a signed
          cookie for up to seven days, and in this browser.
        </p>
      </Part>

      <Part title="When you look up real prices">
        <p className="t-body">
          Opening a trip and searching sends places, dates, the number of people, the currency
          and a price limit through the Drift server to Kiwi.com and trivago. Open-Meteo gets
          the name of the place. None of them gets your name, your email address or your IP
          address from Drift. Hotel photos come from trivago, which
          then receives your IP address like any site that delivers a picture.
        </p>
        <p className="t-body">
          When you compare layovers, your browser asks Kiwi.com directly. Kiwi.com then receives
          your IP address together with the cities, dates, number of people and currency, but no
          name, email address or cookie. Only if your browser cannot reach Kiwi.com does the
          Drift server ask instead.
        </p>
      </Part>

      <Part title="Only if you add your own keys">
        <p className="t-body">
          An AI search sends your search, a summary of your taste and the countries to leave out
          through the Drift server to Gemini or DeepSeek. The trip chat sends the trip and your
          messages. With a SerpApi, SearchApi or Apify key, price searches go there as well.
          Your keys go along with each request. Drift does not keep them on its server, unless
          you switch on what the next part describes.
        </p>
      </Part>

      <Part title="Only if you use your keys on all your devices">
        <p className="t-body">
          Under Profile, Keys, you can store your keys in your Drift account. Drift encrypts
          them before they go into a database at Upstash. The password for that is kept apart
          from the database, on the server at Vercel. Upstash sees neither your keys nor your
          name or email address. Whoever runs Drift could technically decrypt them, as Drift
          has to use them for you.
        </p>
        <p className="t-body">
          Switch it off, clear your keys or delete your account, and they are deleted from the
          database at once. Your other devices delete their copy the next time Drift opens
          there with a connection. A note that something was deleted, without any key, stays
          for up to 400 days, so that all devices learn about it. Keys you have not used on any
          device for 400 days are deleted by themselves.
        </p>
      </Part>
    </TextPage>
  );
}
