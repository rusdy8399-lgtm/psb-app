import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { berkasDokumen, ortuWakil, pendaftar } from "@/lib/db/schema";
import { and, desc, eq, like, or } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

// GET all pendaftar with guardian & berkas/OCR info (for admin Excel export)
export async function GET(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const jenjang = searchParams.get("jenjang")?.trim() || "";
    const q = searchParams.get("q")?.trim() || "";

    const conditions = [];
    if (jenjang && ["PAUD", "MI", "MTs", "MA"].includes(jenjang)) {
      conditions.push(eq(pendaftar.jenjang, jenjang));
    }
    if (q) {
      conditions.push(
        or(
          like(pendaftar.namaLengkap, `%${q}%`),
          like(pendaftar.kodePendaftaran, `%${q}%`),
          like(pendaftar.nisn, `%${q}%`)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [pendaftarRows, ortuRows, berkasRows] = await Promise.all([
      db.query.pendaftar.findMany({
        where: whereClause,
        orderBy: [desc(pendaftar.createdAt)],
      }),
      db.select().from(ortuWakil),
      db
        .select({
          pendaftarId: berkasDokumen.pendaftarId,
          kkUrl: berkasDokumen.kkUrl,
          aktaKelahiranUrl: berkasDokumen.aktaKelahiranUrl,
          ijazahUrl: berkasDokumen.ijazahUrl,
          pasFotoUrl: berkasDokumen.pasFotoUrl,
          buktiPembayaranUrl: berkasDokumen.buktiPembayaranUrl,
          namaPengirim: berkasDokumen.namaPengirim,
          tanggalTransfer: berkasDokumen.tanggalTransfer,
          ocrStatus: berkasDokumen.ocrStatus,
          ocrBank: berkasDokumen.ocrBank,
          ocrNominal: berkasDokumen.ocrNominal,
          paymentStatus: berkasDokumen.paymentStatus,
        })
        .from(berkasDokumen),
    ]);

    const ortuMap = new Map(ortuRows.map((o) => [o.pendaftarId, o]));
    const berkasMap = new Map(berkasRows.map((b) => [b.pendaftarId, b]));

    const enriched = pendaftarRows.map((p) => ({
      ...p,
      ortu: ortuMap.get(p.id) || null,
      berkas: berkasMap.get(p.id) || null,
    }));

    return NextResponse.json(enriched);
  } catch {
    return NextResponse.json({ error: "Failed to fetch pendaftar" }, { status: 500 });
  }
}
