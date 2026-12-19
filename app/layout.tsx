import type { Metadata, Viewport } from "next";
import "./globals.css";
import Providers from "./providers";

const SITE_URL = "https://breakmal.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "말뽀 BREAKMAL — 한글 맞춤법·어휘 학습",
  description:
    "살면서 헷갈리는 맞춤법·띄어쓰기와, 대화할 때 떠오르지 않는 어휘를 매일 조금씩 훈련하는 개인 학습사이트.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "말뽀 BREAKMAL",
    description: "헷갈리는 표현과 어휘를 매일 훈련하는 한글 학습사이트",
    url: SITE_URL,
    siteName: "BREAKMAL",
    locale: "ko_KR",
    type: "website",
    images: [{ url: "/og-image.svg", width: 1200, height: 630, alt: "말뽀 BREAKMAL" }],
  },
  twitter: { card: "summary_large_image", title: "말뽀 BREAKMAL", images: ["/og-image.svg"] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1d4ed8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
