/*
 * The picture a link shows in a chat, in the poster look: type on flat colour, no
 * photo. It uses the font next/og brings, as Archivo is only downloaded as woff2,
 * which the image renderer cannot read.
 */
import { ImageResponse } from "next/og";

export const PREVIEW_SIZE = { width: 1200, height: 630 };

const INK = "#14181b";
/** The place colours of the app icon, light enough for ink. */
const SAND = "#efad78";
const SKY = "#8ccadb";

/** The renderer has one weight, so large type is thickened by its own outline. */
const bold = (width: number) => ({
  WebkitTextStroke: `${width}px ${INK}`,
});

export function previewImage(headline: string[], line: string, ground: "sand" | "sky") {
  const [top, side] = ground === "sand" ? [SAND, SKY] : [SKY, SAND];
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: top, color: INK }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: 1040,
            padding: "64px 72px",
          }}
        >
          <div style={{ display: "flex", fontSize: 56, ...bold(2.5) }}>Drift</div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: Math.max(...headline.map((text) => text.length)) > 12 ? 116 : 144,
              lineHeight: 1,
              letterSpacing: -5,
              ...bold(5),
            }}
          >
            {headline.map((text) => (
              <div key={text} style={{ display: "flex" }}>
                {text}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 38, ...bold(0.6) }}>{line}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", width: 160 }}>
          <div style={{ display: "flex", flex: 2, background: side }} />
          <div style={{ display: "flex", flex: 1, background: INK }} />
        </div>
      </div>
    ),
    PREVIEW_SIZE
  );
}
