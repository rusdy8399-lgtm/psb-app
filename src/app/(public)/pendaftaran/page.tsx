import { getSiteSettings } from "@/lib/data-fetching";
import { PPDBForm } from "@/components/public/PPDBForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pendaftaran Santri Baru (PSB) 2027/2028",
  description: "Daftar PSB Online Pondok Pesantren Bali Bina Insani 2027/2028 untuk jenjang PAUD, MI, MTs, dan MA di Tabanan, Bali. Cek rincian biaya dan isi formulir di sini.",
  keywords: [
    "pendaftaran santri baru bali bina insani 2027/2028",
    "ppdb pesantren bali 2027",
    "biaya masuk pondok pesantren bali bina insani",
    "syarat pendaftaran pesantren di bali",
    "brosur psb bali bina insani",
    "sekolah islam di bali",
    "sekolah islam di tabanan",
  ],
  alternates: {
    canonical: "/pendaftaran",
  },
  openGraph: {
    title: "Pendaftaran Santri Baru (PSB) 2027/2028 | Bali Bina Insani",
    description: "Formulir pendaftaran santri baru (PSB) online jenjang PAUD, MI, MTs, dan MA Pondok Pesantren Bali Bina Insani.",
    url: "https://www.pesantrenbali.my.id/pendaftaran",
    type: "website",
    images: [
      {
        url: "https://www.pesantrenbali.my.id/bg-pendaftaran-hero.jpg",
        width: 1200,
        height: 675,
        alt: "Pendaftaran Santri Baru Pondok Pesantren Bali Bina Insani",
      },
    ],
  },
};

export default async function PPDBPage({
  searchParams,
}: {
  searchParams: Promise<{ jenjang?: string }>;
}) {
  const [settings, resolvedParams] = await Promise.all([
    getSiteSettings(),
    searchParams,
  ]);

  const validJenjang = ["PAUD", "MI", "MTs", "MA"];
  const initialJenjang =
    resolvedParams.jenjang && validJenjang.includes(resolvedParams.jenjang)
      ? resolvedParams.jenjang
      : "";

  return (
    <div className="bg-slate-50/70 min-h-screen pb-24">
      <PPDBForm settings={settings || null} initialJenjang={initialJenjang} />
    </div>
  );
}
