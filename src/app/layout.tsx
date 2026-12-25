import type { Metadata, Viewport } from "next";
import { Red_Hat_Display, Red_Hat_Text } from "next/font/google";
import { HOME_DESCRIPTION, HOME_TITLE, shareMetadata } from "@/lib/poster/shareMetadata";
import { APPLY_THEME_SCRIPT } from "@/lib/preferences/theme";
import "./globals.css";

const headings = Red_Hat_Display({
  subsets: ["latin", "latin-ext"],
  variable: "--font-red-hat-display",
  display: "swap",
});
const text = Red_Hat_Text({
  subsets: ["latin", "latin-ext"],
  variable: "--font-red-hat-text",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://swipe-travel-agent.vercel.app"),
  ...shareMetadata(HOME_TITLE, HOME_DESCRIPTION, "/"),
  applicationName: "Drift",
  appleWebApp: {
    capable: true,
    title: "Drift",
    statusBarStyle: "black-translucent",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${headings.variable} ${text.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: APPLY_THEME_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
