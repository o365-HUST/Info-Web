import type { Metadata } from "next";
import { Suspense } from "react";
import { Archivo, Be_Vietnam_Pro } from "next/font/google";
import { ThemeProvider } from "@/app/components/ThemeProvider";
import ThemeInitScript from "@/app/components/ThemeInitScript";
import SiteChrome from "@/app/components/SiteChrome";
import FirebaseAnalytics from "@/app/components/FirebaseAnalytics";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-be-vietnam-pro",
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700", "800", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://join.o365hust.club"),
  title: "CLB o365 - HUST | Đại sứ số học đường Đại học Bách khoa Hà Nội",
  description:
    "Website chính thức của Câu lạc bộ o365 - Đại học Bách khoa Hà Nội. Kết nối đam mê, lan tỏa giá trị - đồng hành kỹ năng số, Microsoft 365 và MOSWC.",
  // The share image comes from app/opengraph-image.tsx (1200x630).
  openGraph: {
    type: "website",
    siteName: "CLB o365 - HUST",
    locale: "vi_VN",
    title: "CLB o365 - HUST | Đại sứ số học đường ĐHBK Hà Nội",
    description:
      "Câu lạc bộ Đại sứ số học đường ĐHBK Hà Nội. Kết nối đam mê công nghệ, bồi dưỡng kỹ năng tin học văn phòng chuẩn quốc tế.",
  },
  twitter: {
    card: "summary_large_image",
  },
  icons: {
    icon: [
      { url: "/favicon/favicon.ico" },
      {
        url: "/favicon/favicon-16x16.png",
        sizes: "16x16",
        type: "image/png",
      },
      {
        url: "/favicon/favicon-32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
    ],
    apple: "/favicon/apple-touch-icon.png",
  },
  manifest: "/favicon/site.webmanifest",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${beVietnamPro.variable} ${archivo.variable} ${beVietnamPro.className} scroll-smooth`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <body className="min-h-dvh flex flex-col font-sans">
        <Suspense fallback={null}>
          <FirebaseAnalytics />
        </Suspense>
        <ThemeInitScript />
        <ThemeProvider>
          <SiteChrome>{children}</SiteChrome>
        </ThemeProvider>
      </body>
    </html>
  );
}
