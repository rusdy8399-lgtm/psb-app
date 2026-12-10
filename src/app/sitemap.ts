import { MetadataRoute } from "next";
import { getFasilitas, getGaleriList, getKegiatanList } from "@/lib/data-fetching";
import { LEMBAGA_LIST } from "@/lib/lembaga-data";
import { isVideoUrl, resolveMediaUrl } from "@/lib/utils";

export const revalidate = 3600; // Cache sitemap for 1 hour

function parseValidDate(dateStr: string | null | undefined): Date | undefined {
  if (!dateStr) return undefined;
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? undefined : parsed;
}

function toPublicImageUrl(rawUrl: string | null | undefined, baseUrl: string): string | null {
  if (!rawUrl || isVideoUrl(rawUrl)) return null;
  const resolved = resolveMediaUrl(rawUrl);
  if (!resolved || isVideoUrl(resolved)) return null;
  // Never expose private student upload paths in sitemap
  if (resolved.includes("/ppdb/") || resolved.startsWith("ppdb/")) return null;
  if (resolved.startsWith("http://") || resolved.startsWith("https://")) {
    return resolved;
  }
  return `${baseUrl}${resolved.startsWith("/") ? resolved : `/${resolved}`}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rawSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  const baseUrl =
    rawSiteUrl && !rawSiteUrl.includes("localhost") && !rawSiteUrl.includes("127.0.0.1")
      ? rawSiteUrl
      : "https://www.pesantrenbali.my.id";

  const [kegiatanItems, galeriItems, fasilitasItems] = await Promise.all([
    getKegiatanList().catch((err) => {
      console.error("Failed to fetch kegiatan for sitemap:", err);
      return [];
    }),
    getGaleriList().catch((err) => {
      console.error("Failed to fetch galeri for sitemap:", err);
      return [];
    }),
    getFasilitas().catch((err) => {
      console.error("Failed to fetch fasilitas for sitemap:", err);
      return [];
    }),
  ]);

  // Determine latest publication dates for list pages
  const sortedKegiatanDates = kegiatanItems
    .map((item) => parseValidDate(item.tanggal))
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.getTime() - a.getTime());
  const latestKegiatanDate = sortedKegiatanDates[0];

  const sortedGaleriDates = galeriItems
    .map((item) => {
      if (item.createdAt) {
        const d = new Date(item.createdAt);
        if (!isNaN(d.getTime())) return d;
      }
      return parseValidDate(item.tanggal);
    })
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.getTime() - a.getTime());
  const latestGaleriDate = sortedGaleriDates[0];

  const kegiatanImages = kegiatanItems
    .map((item) => toPublicImageUrl(item.fotoUrl, baseUrl))
    .filter((u): u is string => Boolean(u))
    .slice(0, 50);

  const galeriImages = galeriItems
    .map((item) => toPublicImageUrl(item.fotoUrl, baseUrl))
    .filter((u): u is string => Boolean(u))
    .slice(0, 100);

  const fasilitasImages = fasilitasItems
    .map((item) => toPublicImageUrl(item.fotoUrl, baseUrl))
    .filter((u): u is string => Boolean(u))
    .slice(0, 50);

  // Dynamic news/activity detail URLs with article cover image
  const kegiatanUrls: MetadataRoute.Sitemap = kegiatanItems
    .filter((item) => Boolean(item.slug || item.id))
    .map((item) => {
      const slugOrId = encodeURIComponent(item.slug || item.id);
      const articleDate = parseValidDate(item.tanggal);
      const imgUrl = toPublicImageUrl(item.fotoUrl, baseUrl);
      return {
        url: `${baseUrl}/kegiatan/${slugOrId}`,
        ...(articleDate ? { lastModified: articleDate } : {}),
        ...(imgUrl ? { images: [imgUrl] } : {}),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      };
    });

  // Valid public pages
  const staticUrls: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      ...(latestKegiatanDate ? { lastModified: latestKegiatanDate } : {}),
      images: [
        `${baseUrl}/hero-poster.webp`,
        `${baseUrl}/bg-pendaftaran-hero.jpg`,
        `${baseUrl}/logo-bina-insani.png`,
      ],
      changeFrequency: "daily" as const,
      priority: 1.0,
    },
    {
      url: `${baseUrl}/kegiatan`,
      ...(latestKegiatanDate ? { lastModified: latestKegiatanDate } : {}),
      ...(kegiatanImages.length > 0 ? { images: kegiatanImages } : {}),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/pendaftaran`,
      images: [`${baseUrl}/bg-pendaftaran-hero.jpg`],
      changeFrequency: "weekly" as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/download-brosur`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/fasilitas`,
      ...(fasilitasImages.length > 0 ? { images: fasilitasImages } : {}),
      changeFrequency: "monthly" as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/galeri`,
      ...(latestGaleriDate ? { lastModified: latestGaleriDate } : {}),
      ...(galeriImages.length > 0 ? { images: galeriImages } : {}),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/kontak`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    },
  ];

  const lembagaUrls: MetadataRoute.Sitemap = LEMBAGA_LIST.map((item) => ({
    url: `${baseUrl}/lembaga/${item.slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.85,
  }));

  return [...staticUrls, ...lembagaUrls, ...kegiatanUrls];
}
