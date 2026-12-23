import type { Metadata } from "next";
import { SharedLinkView } from "@/components/together/SharedLinkView";
import { TOGETHER_DESCRIPTION, TOGETHER_TITLE, shareMetadata } from "@/lib/poster/shareMetadata";

export const metadata: Metadata = shareMetadata(TOGETHER_TITLE, TOGETHER_DESCRIPTION, "/together");

export default function TogetherPage() {
  return <SharedLinkView />;
}
