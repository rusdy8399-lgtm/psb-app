import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { pendaftar, berkasDokumen } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const { id } = await params;

    await db.transaction(async (tx) => {
      await tx
        .update(pendaftar)
        .set({ status: "Terkonfirmasi", confirmedAt: new Date() })
        .where(eq(pendaftar.id, id));

      await tx
        .update(berkasDokumen)
        .set({ paymentStatus: "approved" })
        .where(eq(berkasDokumen.pendaftarId, id));
    });

    revalidatePath("/dashboard/pendaftar");
    revalidatePath(`/dashboard/pendaftar/${id}`);

    return NextResponse.json({ success: true, message: "Pembayaran berhasil disetujui" });
  } catch {
    return NextResponse.json({ error: "Gagal memproses verifikasi" }, { status: 500 });
  }
}
