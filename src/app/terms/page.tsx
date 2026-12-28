import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { TextPage } from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Terms | Drift",
  description: "What you can expect from Drift, and what Drift expects from you.",
};

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6 max-w-[62ch] space-y-2 border-t border-[var(--separator)] pt-4">
      <h2 className="t-title-2">{title}</h2>
      {children}
    </section>
  );
}

export default function TermsPage() {
  return (
    <TextPage title="Terms of use">
      <p className="mt-3 max-w-[50ch] t-body">
        Drift helps you find trip ideas and compare prices. It is free, and it does not sell
        or book trips. These terms apply when you use Drift.
      </p>
      <p className="mt-2 t-footnote t-secondary">Last changed on 28 December 2026</p>

      <Part title="What Drift does">
        <p className="t-body">
          Drift suggests places, looks up flights and places to stay, and links to the sites
          where you can book. Drift is not a travel agency, tour operator or airline. If you
          book, your contract is with the site or company you book with. Their terms apply, also
          for payment, changes, cancellations and refunds.
        </p>
      </Part>

      <Part title="Prices and travel details">
        <p className="t-body">
          Prices marked with ~ are estimates. Other prices come from outside services and can
          change at any time. What counts is the price on the site where you book.
        </p>
        <p className="t-body">
          A layover can consist of two separate tickets. If you then miss the second flight
          because the first one was late, that airline may not have to help you.
        </p>
        <p className="t-body">
          Before you book, check entry rules, visas, health advice, safety, opening times and
          weather with official sources.
        </p>
      </Part>

      <Part title="AI answers">
        <p className="t-body">
          Trip ideas and chat answers can come from an AI model and can be wrong or out of date.
          Check anything important before you rely on it.
        </p>
      </Part>

      <Part title="Your account and your keys">
        <p className="t-body">
          You sign in with your Google account. Keep access to it safe. You can delete your
          Drift account at any time under Profile, Settings.
        </p>
        <p className="t-body">
          If you add your own API keys, use only keys you are allowed to use. The terms of
          their provider apply, and the provider may charge you for what Drift requests with
          them.
        </p>
      </Part>

      <Part title="Fair use">
        <p className="t-body">
          Please do not break the law with Drift, attack or overload it, get around its limits,
          collect its content automatically, or try to reach other people&apos;s data.
          Accounts that do this can be blocked.
        </p>
      </Part>

      <Part title="Photos and other content">
        <p className="t-body">
          Photos belong to the people who made them and have their own licences. You find them
          under{" "}
          <Link className="underline" href="/photos">
            Photo credits
          </Link>
          . Names and brands of other companies belong to those companies.
        </p>
      </Part>

      <Part title="Availability and liability">
        <p className="t-body">
          Drift is a free project. It can change, have faults, be unavailable or end. Saved
          trips are kept in your browser and can get lost, so note down what matters to you.
        </p>
        <p className="t-body">
          Liability is unlimited for intent and gross negligence, for harm to life, body or
          health, and wherever the law requires it. For slight negligence, Drift is liable only
          if an essential duty is broken, and then only for the damage that is typical and
          foreseeable. Otherwise liability is excluded. Drift is not responsible for
          what other sites offer.
        </p>
      </Part>

      <Part title="Changes and your rights">
        <p className="t-body">
          These terms can change when Drift changes. The current version is always on this page,
          with its date. Your legal rights as a consumer stay as they are.
        </p>
        <p className="t-body">
          What Drift stores and who receives it is described under{" "}
          <Link className="underline" href="/privacy">
            Privacy
          </Link>
          .
        </p>
      </Part>
    </TextPage>
  );
}
