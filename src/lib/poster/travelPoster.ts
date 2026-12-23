/*
 * The travel profile as a picture: how many countries and territories, and which.
 * Nothing about the person is drawn.
 */
import { COUNTRY_CODES, countryName } from "@/data/countries";
import { START_COLORS } from "@/lib/constants/images";

const WIDTH = 1080;
const HEIGHT = 1350;
const MARGIN = 72;
const INK = "#14181b";
const PAPER = "#eef1f2";
const NAMES_TOP = 696;
const NAMES_HEIGHT = 560;
const SIZES = [52, 46, 40, 36, 32, 28, 26];
const LINE = 1.36;

type Measure = (text: string, size: number) => number;

function wrap(words: string[], width: (text: string) => number, maxWidth: number) {
  const lines: string[] = [];
  for (const word of words) {
    const longer = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && width(longer) <= maxWidth) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** The largest type in which all names fit. Too many names end in "and N more". */
export function fitNames(
  names: string[],
  measure: Measure,
  maxWidth = WIDTH - 2 * MARGIN,
  maxHeight = NAMES_HEIGHT
): { size: number; lines: string[] } {
  const listed = (count: number) =>
    names.slice(0, count).map((name, i) => (i < names.length - 1 ? `${name},` : name));
  const linesAt = (size: number, words: string[]) =>
    wrap(words, (text) => measure(text, size), maxWidth);
  const fits = (size: number, lines: string[]) => lines.length * size * LINE <= maxHeight;

  for (const size of SIZES) {
    const lines = linesAt(size, listed(names.length));
    if (fits(size, lines)) return { size, lines };
  }
  const size = SIZES.at(-1)!;
  for (let count = names.length - 1; count > 0; count -= 1) {
    const lines = linesAt(size, [...listed(count), `and ${names.length - count} more`]);
    if (fits(size, lines)) return { size, lines };
  }
  return { size, lines: [] };
}

async function drawPoster(codes: string[]): Promise<HTMLCanvasElement> {
  const names = codes.map(countryName).sort((a, b) => a.localeCompare(b, "en"));
  const family =
    getComputedStyle(document.documentElement).getPropertyValue("--font-archivo").trim() ||
    "Arial, sans-serif";
  const font = (weight: number, size: number) => `${weight} ${size}px ${family}`;
  const total = `of ${COUNTRY_CODES.length} countries and territories`;
  // The accented letters are a separate font file, loaded only when asked for.
  const text = `Been there Drift and more, 0123456789 ${total} ${names.join(" ")}`;
  await Promise.all(
    [500, 650, 800].map((weight) => document.fonts.load(font(weight, 40), text))
  );

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  const write = (value: string, x: number, y: number, style: string) => {
    ctx.font = style;
    ctx.fillText(value, x, y);
  };

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = START_COLORS[1];
  ctx.fillRect(0, 0, WIDTH, 620);
  ctx.fillStyle = INK;
  write("Been there", MARGIN, 144, font(800, 76));
  write(String(codes.length), MARGIN - 12, 484, font(800, 340));
  write(total, MARGIN, 560, font(650, 44));

  const { size, lines } = fitNames(names, (value, at) => {
    ctx.font = font(500, at);
    return ctx.measureText(value).width;
  });
  lines.forEach((line, i) => write(line, MARGIN, NAMES_TOP + i * size * LINE, font(500, size)));
  write("Drift", MARGIN, HEIGHT - 48, font(800, 40));
  return canvas;
}

function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Shares the picture where the device can, and downloads it otherwise. */
export async function savePoster(codes: string[]): Promise<void> {
  const canvas = await drawPoster(codes);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("No image");
  const file = new File([blob], "been-there.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "AbortError") return;
      // The browser no longer counts the tap, so the file is downloaded.
      if (name !== "NotAllowedError") throw error;
    }
  }
  download(blob, file.name);
}
