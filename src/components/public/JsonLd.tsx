import React from "react";
import { getSiteSettings } from "@/lib/data-fetching";

export async function JsonLd() {
  let settings: Awaited<ReturnType<typeof getSiteSettings>> = null;
  try {
    settings = await getSiteSettings();
  } catch {
    settings = null;
  }

  const baseUrl = "https://www.pesantrenbali.my.id";
  const schoolName = settings?.namaWeb || "Pondok Pesantren Bali Bina Insani";
  const rawPhone = settings?.noWa?.trim();
  const formattedPhone = rawPhone
    ? rawPhone.startsWith("+")
      ? rawPhone
      : `+${rawPhone.replace(/\D/g, "")}`
    : "+6282135717366";

  const sameAs = [settings?.fbUrl, settings?.igUrl, settings?.ytUrl].filter(
    (u): u is string => Boolean(u && u.trim().startsWith("http"))
  );

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["EducationalOrganization", "School"],
        "@id": `${baseUrl}/#organization`,
        name: schoolName,
        alternateName: "Bali Bina Insani Islamic Boarding School",
        url: baseUrl,
        logo: `${baseUrl}/logo-bina-insani.png`,
        image: `${baseUrl}/hero-poster.webp`,
        foundingDate: "1991",
        description:
          "Pondok Pesantren Bali Bina Insani (Est. 1991) di Tabanan, Bali. Pendidikan Islam terpadu jenjang PAUD, MI, MTs, dan MA dengan program Tahfidz Al-Qur'an.",
        address: {
          "@type": "PostalAddress",
          streetAddress:
            settings?.alamat || "Jl. Melati No.31, Desa Meliling, Kec. Kerambitan",
          addressLocality: "Tabanan",
          addressRegion: "Bali",
          postalCode: "82161",
          addressCountry: "ID",
        },
        ...(settings?.email ? { email: settings.email } : {}),
        telephone: formattedPhone,
        contactPoint: {
          "@type": "ContactPoint",
          telephone: formattedPhone,
          contactType: "Admissions",
          areaServed: "ID",
          availableLanguage: ["Indonesian", "Arabic", "English"],
        },
        ...(sameAs.length > 0 ? { sameAs } : {}),
        subOrganization: [
          {
            "@type": "Preschool",
            name: "PAUD Bali Bina Insani",
            url: `${baseUrl}/lembaga/paud`,
          },
          {
            "@type": "ElementarySchool",
            name: "MI Bali Bina Insani",
            url: `${baseUrl}/lembaga/mi`,
          },
          {
            "@type": "MiddleSchool",
            name: "MTs Bali Bina Insani",
            url: `${baseUrl}/lembaga/mts`,
          },
          {
            "@type": "HighSchool",
            name: "MA Bali Bina Insani",
            url: `${baseUrl}/lembaga/ma`,
          },
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${baseUrl}/#website`,
        url: baseUrl,
        name: schoolName,
        inLanguage: "id-ID",
        publisher: { "@id": `${baseUrl}/#organization` },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
