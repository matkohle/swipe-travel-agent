import { PREVIEW_SIZE, previewImage } from "@/lib/poster/previewImage";

export const alt = "Swipe together on Drift";
export const size = PREVIEW_SIZE;
export const contentType = "image/png";

export default function Image() {
  return previewImage(["Where do you", "both want to go?"], "A friend picked ten places. Swipe yours.", "sky");
}
