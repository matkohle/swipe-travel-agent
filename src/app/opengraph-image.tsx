import { PREVIEW_SIZE, previewImage } from "@/lib/poster/previewImage";

export const alt = "Drift: swipe your next trip";
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default function Image() {
  return previewImage(["Swipe your", "next trip."], "Honest prices. No sign-up.", "sand");
}
