import type { Metadata } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { JsonLd } from "@/components/public/JsonLd";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "600"],
  display: "swap",
});

export const viewport = {
  themeColor: "#1A4D2E",
  width: "device-width",
  initialScale: 1,
};

const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
const PRODUCTION_SITE_URL =
  rawSiteUrl && !rawSiteUrl.includes("localhost") && !rawSiteUrl.includes("127.0.0.1")
    ? rawSiteUrl
    : "https://www.pesantrenbali.my.id";

export const metadata: Metadata = {
  title: {
    default: "Pondok Pesantren Bali Bina Insani | PSB 2027/2028 Tabanan Bali",
    template: "%s | Bali Bina Insani"
  },
  description: "Pondok Pesantren Bali Bina Insani (Est. 1991) di Tabanan, Bali. Pendaftaran Santri Baru (PSB) PAUD, MI, MTs, dan MA dengan program Tahfidz Al-Qur'an & kurikulum terpadu.",
  keywords: [
    "pondok pesantren bali bina insani",
    "pondok pesantren bali bina insani tabanan",
    "alamat pondok pesantren bali bina insani",
    "pesantren di bali",
    "pesantren di tabanan bali",
    "pondok pesantren bali",
    "pondok pesantren modern di bali",
    "islamic boarding school di bali",
    "boarding school islam bali",
    "sekolah islam di bali",
    "sekolah islam di tabanan",
    "pesantren tahfidz al quran di bali",
    "sekolah asrama islam di bali",
    "pesantren terbaik di bali",
    "psb bali bina insani",
    "pendaftaran santri baru bali bina insani 2027/2028",
    "ppdb pesantren bali 2027",
    "mts ma bali bina insani",
    "kegiatan santri bali bina insani",
    "fasilitas asrama pondok pesantren bali",
  ],
  metadataBase: new URL(PRODUCTION_SITE_URL),
  openGraph: {
    title: "Pondok Pesantren Bali Bina Insani | Pesantren & PSB Bali",
    description: "Pendidikan Islam terpadu jenjang PAUD, MI, MTs, dan MA di Tabanan, Bali sejak 1991. Daftar PSB Online 2027/2028 sekarang.",
    url: "https://www.pesantrenbali.my.id",
    siteName: "Pondok Pesantren Bali Bina Insani",
    locale: "id_ID",
    type: "website",
    images: [
      {
        url: "https://www.pesantrenbali.my.id/hero-poster.webp",
        width: 962,
        height: 540,
        alt: "Pondok Pesantren Bali Bina Insani",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Pondok Pesantren Bali Bina Insani | Pesantren Terbaik di Bali",
    description: "Pendaftaran Santri Baru (PSB) PAUD, MI, MTs, dan MA di Tabanan, Bali.",
    images: ["https://www.pesantrenbali.my.id/hero-poster.webp"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/logo-bina-insani.png", type: "image/png", sizes: "512x512" },
    ],
    apple: "/logo-bina-insani.png",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  alternates: {
    canonical: "/",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${inter.variable} ${poppins.variable} h-full antialiased`}
    >
      <head>
        <JsonLd />
        <link rel="preconnect" href="https://images.unsplash.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://api.dicebear.com" crossOrigin="anonymous" />
        {process.env.R2_PUBLIC_URL && (
          <link rel="preconnect" href={process.env.R2_PUBLIC_URL} crossOrigin="anonymous" />
        )}
      </head>
      <body className="min-h-full flex flex-col font-sans overflow-x-hidden">{children}</body>
    </html>
  );
}
