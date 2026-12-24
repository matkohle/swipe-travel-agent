import type { Metadata } from "next";
import { TextPage } from "@/components/TextPage";

export const metadata: Metadata = { title: "Page not found | Drift" };

export default function NotFound() {
  return (
    <TextPage title="Nothing here.">
      <p className="mt-3 max-w-[46ch] t-body">
        This page does not exist. Links from a friend start with /together.
      </p>
    </TextPage>
  );
}
