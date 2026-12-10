import { getSiteSettings, getActiveSliders, getKegiatanList } from "@/lib/data-fetching";
import { HeroSlider } from "@/components/public/HeroSlider";
import Link from "next/link";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { BookOpen, Users, Trophy, GraduationCap, ArrowRight, Library, Languages, Calendar, Newspaper } from "lucide-react";
import { resolveMediaUrl } from "@/lib/utils";
import { BatikOverlay } from "@/components/public/BatikPattern";

export const revalidate = 60; // Edge ISR + on-demand revalidatePath("/") from admin CMS mutations

export const metadata = {
  title: {
    absolute: "Pondok Pesantren Bali Bina Insani | Pesantren & PSB Bali",
  },
  description: "Pondok Pesantren Bali Bina Insani (Est. 1991) di Tabanan, Bali. Pendaftaran Santri Baru (PSB) 2027/2028 jenjang PAUD, MI, MTs & MA. Kurikulum terpadu & Tahfidz.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Pondok Pesantren Bali Bina Insani | Pesantren & PSB Bali",
    description: "Pilihan pesantren terbaik di Bali sejak 1991. Daftar PSB Online PAUD, MI, MTs, dan MA sekarang.",
    url: "https://www.pesantrenbali.my.id",
    type: "website" as const,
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
    card: "summary_large_image" as const,
    title: "Pondok Pesantren Bali Bina Insani | Pesantren Terbaik di Bali",
    description: "Pendaftaran Santri Baru (PSB) 2027/2028 jenjang PAUD, MI, MTs, dan MA di Tabanan, Bali.",
    images: ["https://www.pesantrenbali.my.id/hero-poster.webp"],
  },
};

export default async function Home() {
  // Fetch site settings, active sliders, and latest activities in parallel
  const [settings, sliders, kegiatanList] = await Promise.all([
    getSiteSettings(),
    getActiveSliders(),
    getKegiatanList(),
  ]);
  const latestKegiatan = kegiatanList.slice(0, 3);

  // Default slide if DB is empty (shouldn't happen with seed)
  const defaultSliders = [
    {
      id: "1",
      badge: settings?.heroBadge || "PENERIMAAN PESERTA DIDIK BARU",
      title: settings?.heroTitle || "Melahirkan<br />Generasi Qur'ani",
      subtitle: settings?.heroSubtitle || "Excellent with<br />Integral Character",
      bgImageUrl: settings?.heroImageUrl || "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&q=80",
      fgImageUrl: settings?.heroForegroundImageUrl || "https://api.dicebear.com/7.x/shapes/svg?seed=quran_readers&backgroundColor=transparent",
    }
  ];

  const rawSliders = sliders.length > 0 ? sliders : defaultSliders;
  const displaySliders = rawSliders.map((slide) => ({
    ...slide,
    bgImageUrl: resolveMediaUrl(slide.bgImageUrl),
  }));

  // Split Misi into array if it's a string
  const misiArray = settings?.misi?.split("\n").filter(m => m.trim() !== "") || [
    "Menyelenggarakan pendidikan yang memadukan ilmu agama dan sains.",
    "Membangun karakter Islami melalui pembiasaan ibadah dan akhlak.",
    "Mengembangkan potensi santri secara optimal melalui kegiatan keagamaan."
  ];

  return (
    <div className="flex flex-col min-h-screen">
      {displaySliders[0]?.bgImageUrl === "/hero-bbi.mp4" && (
        <link rel="preload" as="image" href="/hero-poster.webp" fetchPriority="high" />
      )}
      {/* Dynamic Hero Slider */}
      <HeroSlider data={displaySliders} brosurUrl={settings?.brosurUrl} />

      {/* Tentang Kami - Redesigned */}
      <section className="py-12 bg-white" id="tentang">
        <div className="max-w-6xl mx-auto px-4">

          {/* Main 2-column grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">

            {/* Left Column: Text Content */}
            <div className="space-y-5">
              <span className="text-xs uppercase tracking-wide text-[#1A4D2E] font-semibold">
                Profile Pesantren
              </span>
              <h2 className="text-xl md:text-2xl lg:text-3xl font-semibold text-gray-800 leading-tight">
                Membangun Generasi Madani <br className="hidden md:block" />Secara Integral
              </h2>
              <p className="text-sm md:text-base text-gray-600 leading-relaxed">
                Pondok Pesantren Bali Bina Insani adalah lembaga pendidikan Islam terpadu yang berdiri di Pulau Dewata. Kami hadir untuk mencetak generasi yang unggul dalam ilmu agama, sains, dan teknologi — selaras dengan nilai-nilai Qur&apos;ani.
              </p>

              {/* Visi Card */}
              <div className="rounded-xl border border-gray-100 shadow-sm p-5 bg-[#1A4D2E]/5">
                <h3 className="text-sm font-semibold text-[#1A4D2E] mb-2 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-[#1A4D2E] text-white flex items-center justify-center text-xs font-bold">V</span>
                  Visi
                </h3>
                <p className="text-sm text-gray-600 leading-relaxed italic">
                  {settings?.visi || "Menjadi lembaga pendidikan Islam terpadu yang menghasilkan lulusan berakhlak mulia, cerdas, terampil, dan berwawasan global sesuai Qur'an & Sunnah."}
                </p>
              </div>

              {/* Misi Card */}
              <div className="rounded-xl border border-gray-100 shadow-sm p-5 bg-white">
                <h3 className="text-sm font-semibold text-[#1A4D2E] mb-3 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-[#1A4D2E] text-white flex items-center justify-center text-xs font-bold">M</span>
                  Misi
                </h3>
                <ul className="space-y-2">
                  {misiArray.map((misi, i) => (
                    <li key={i} className="flex gap-2 items-start text-sm text-gray-600">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1A4D2E] shrink-0"></span>
                      <span>{misi}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Right Column: Image */}
            <div className="rounded-2xl overflow-hidden h-100 shadow-md border border-gray-100 relative bg-slate-100">
              {settings?.heroImageUrl ? (
                <Image
                  src={settings.heroImageUrl}
                  alt="Kegiatan Pesantren Bali Bina Insani"
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  quality={75}
                />
              ) : (
                <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-400">
                  <div className="text-center">
                    <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-3 shadow-sm">
                      <BookOpen className="w-8 h-8 text-[#0f6c5e]" />
                    </div>
                    <p className="text-sm">Foto Kegiatan Pesantren</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Program Unggulan - 3 columns */}
          <div className="mt-10 content-visibility-auto">
            <h2 className="text-xs uppercase tracking-wide text-[#1A4D2E] font-semibold mb-4">Program Unggulan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {([
                {
                  Icon: BookOpen,
                  title: "Tahfidz Al-Qur'an",
                  badge: "Min. 5 Juz",
                  desc: "Program hafalan intensif dengan metode talaqqi, musyafahah, dan muraja'ah terjadwal."
                },
                {
                  Icon: Library,
                  title: "Kajian Kitab Kuning",
                  badge: "Klasik & Kontemporer",
                  desc: "Mempelajari kitab turats ulama salaf sebagai pondasi keilmuan Islam yang kuat."
                },
                {
                  Icon: Languages,
                  title: "Tahassus Bahasa",
                  badge: "Arab · Inggris · Jepang",
                  desc: "Pembiasaan percakapan aktif tiga bahasa untuk mencetak santri yang siap mendunia."
                },
              ] as const).map((item, idx) => (
                <div key={idx} className="rounded-xl border border-gray-100 shadow-sm p-5 bg-white hover:shadow-md hover:-translate-y-0.5 transition-all">
                  <div className="w-12 h-12 bg-[#1A4D2E]/5 rounded-xl flex items-center justify-center mb-3">
                    <item.Icon className="w-6 h-6 text-[#1A4D2E]" />
                  </div>
                  <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-[#1A4D2E] bg-[#1A4D2E]/10 px-2 py-0.5 rounded-full mb-2">
                    {item.badge}
                  </span>
                  <h3 className="text-sm font-semibold text-gray-800 mb-1.5">{item.title}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* Kabar & Kegiatan Terbaru */}
      <section className="py-14 bg-white border-t border-gray-100 content-visibility-auto">
        <div className="max-w-6xl mx-auto px-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs uppercase tracking-wide text-[#1A4D2E] font-semibold">
                Kabar Pesantren
              </span>
              <h2 className="text-xl md:text-2xl lg:text-3xl font-semibold text-gray-800 leading-tight mt-1">
                Kabar &amp; Kegiatan Terbaru
              </h2>
              <p className="text-sm md:text-base text-gray-600 leading-relaxed mt-1.5 max-w-xl">
                Ikuti informasi terbaru, aktivitas santri, dan prestasi Pondok Pesantren Bali Bina Insani.
              </p>
            </div>
            <Link
              href="/kegiatan"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A4D2E] hover:text-green-700 transition-colors shrink-0"
            >
              <span>Lihat Semua Kegiatan</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {latestKegiatan.length > 0 ? (
            <div className="grid md:grid-cols-3 gap-6">
              {latestKegiatan.map((item) => {
                const imgUrl = resolveMediaUrl(item.fotoUrl);
                return (
                  <Link
                    key={item.id}
                    href={`/kegiatan/${item.slug || item.id}`}
                    className="group rounded-2xl overflow-hidden border border-gray-100 bg-white shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 flex flex-col"
                  >
                    <div className="relative aspect-16/10 w-full bg-slate-100 overflow-hidden">
                      {imgUrl ? (
                        <Image
                          src={imgUrl}
                          alt={item.judul}
                          fill
                          className="object-cover group-hover:scale-105 transition-transform duration-500"
                          sizes="(max-width: 768px) 100vw, 380px"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-300">
                          <Newspaper className="w-10 h-10" />
                        </div>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1A4D2E] bg-[#1A4D2E]/10 px-2.5 py-0.5 rounded-full">
                          <Calendar className="w-3 h-3" />
                          <span>{item.tanggal}</span>
                        </div>
                        <h3 className="text-base font-semibold text-gray-800 group-hover:text-[#1A4D2E] transition-colors mt-2.5 line-clamp-2 leading-snug">
                          {item.judul}
                        </h3>
                        <p className="text-sm text-gray-500 mt-2 line-clamp-2 leading-relaxed">
                          {item.deskripsi}
                        </p>
                      </div>
                      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs font-semibold text-[#1A4D2E]">
                        <span>Baca Selengkapnya</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-gray-200 p-10 text-center text-sm text-gray-500">
              Belum ada kabar kegiatan yang dipublikasikan.
            </div>
          )}
        </div>
      </section>

      {/* Kenapa Memilih Kami - Consistent with Tentang Kami style */}
      <section className="py-12 bg-slate-50 border-t border-gray-100 content-visibility-auto">
        <div className="max-w-6xl mx-auto px-4">
          {/* Header */}
          <div className="mb-8">
            <span className="text-xs uppercase tracking-wide text-[#1A4D2E] font-semibold">Keunggulan Kami</span>
            <h2 className="text-xl md:text-2xl lg:text-3xl font-semibold text-gray-800 leading-tight mt-1">Kenapa Memilih Kami?</h2>
            <p className="text-sm md:text-base text-gray-600 leading-relaxed mt-2 max-w-xl">
              Kami berkomitmen memberikan pendidikan terbaik dengan keseimbangan ilmu agama, ilmu umum, dan pembentukan karakter.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: "Kurikulum Integral", desc: "Perpaduan kurikulum Pemerintah dan Pesantren yang teruji.", icon: BookOpen },
              { title: "Tenaga Pendidik", desc: "Ustadz/ah kompeten, berpengalaman, dan berdedikasi tinggi.", icon: GraduationCap },
              { title: "Fasilitas Kondusif", desc: "Lingkungan belajar yang asri, aman, dan tertib.", icon: Users },
              { title: "Karakter Islami", desc: "Pembiasaan ibadah sunnah dan adab islami setiap hari.", icon: Trophy },
            ].map((item, idx) => (
              <div key={idx} className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group">
                <div className="w-10 h-10 rounded-lg bg-[#1A4D2E]/5 text-[#1A4D2E] flex items-center justify-center mb-4 group-hover:bg-[#1A4D2E] group-hover:text-white transition-all duration-300">
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-semibold text-gray-800 mb-1.5">{item.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Section - Compact */}
      <section className="py-12 bg-white content-visibility-auto">
        <div className="max-w-4xl mx-auto px-4">
          <div className="bg-[#1A4D2E] rounded-3xl p-10 md:py-14 md:px-16 text-center relative overflow-hidden shadow-2xl border border-white/10">
            {/* Transparent Batik Ornament Overlay */}
            <BatikOverlay className="opacity-[0.06]" patternId="batik-cta-card-pattern" />

            <h2 className="relative text-2xl md:text-3xl lg:text-4xl font-bold text-white leading-tight font-heading">
              Daftarkan Putra-Putri Anda Sekarang
            </h2>
            <p className="relative text-sm md:text-base text-white/85 mt-4 max-w-xl mx-auto leading-relaxed">
              Bergabunglah bersama kami untuk mencetak generasi yang Qur&apos;ani, Berilmu, dan Berkarakter. Tersedia jenjang pendidikan PAUD, MI, MTs, dan MA.
            </p>
            <div className="relative mt-7">
              <Link href="/pendaftaran">
                <Button className="bg-linear-to-r from-amber-400 via-amber-300 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-green-950 font-bold px-6 py-3.5 h-auto rounded-full shadow-xl shadow-black/25 hover:scale-105 active:scale-95 transition-all inline-flex items-center justify-center gap-2 text-sm md:text-base w-full sm:w-auto uppercase tracking-wider border border-amber-200/50">
                  Klik Disini Untuk Mendaftar <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
