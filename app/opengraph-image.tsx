import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "CLB o365 - HUST";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Default 1200x630 link-preview card. The transparent logo is composited on
 * the brand navy so it stays legible on both light and dark chat backgrounds.
 * Text is ASCII-only on purpose: ImageResponse's built-in font has no
 * Vietnamese diacritics, and the page title/description already sit next to
 * the card in every platform's preview.
 */
export default async function Image() {
  const logo = await readFile(join(process.cwd(), "public", "logo-transparent.png"));
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 64,
          background: "linear-gradient(135deg, #071525 0%, #0c2442 100%)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoSrc} width={300} height={300} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: 148,
              fontWeight: 800,
              lineHeight: 1,
              color: "#F4F7FB",
              letterSpacing: -4,
            }}
          >
            CLB o365
          </div>
          <div
            style={{
              marginTop: 20,
              fontSize: 52,
              fontWeight: 600,
              color: "#2B7FFF",
              letterSpacing: 6,
            }}
          >
            HUST
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
