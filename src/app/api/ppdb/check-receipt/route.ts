import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { detectDocumentText, hasCachedOcrResult, isVisionOcrConfigured } from "@/lib/ocr/vision-ocr";
import { parseTransferReceipt } from "@/lib/ocr/receipt-parser";
import { checkDailyOcrQuota, checkOcrRateLimit, getClientIp } from "@/lib/ocr/quota-guard";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_PROOF_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = checkOcrRateLimit(clientIp, "check-receipt");
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          valid: false,
          status: "rate_limited",
          message:
            "Terlalu banyak percobaan pengecekan bukti transfer. Silakan tunggu beberapa menit lalu coba lagi.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    const formData = await req.formData();
    const buktiEntry = formData.get("fileBukti");

    if (!buktiEntry || typeof buktiEntry === "string" || buktiEntry.size === 0) {
      return NextResponse.json(
        {
          valid: false,
          status: "rejected",
          message: "Bukti transfer wajib diunggah.",
        },
        { status: 400 }
      );
    }

    if (!ALLOWED_PROOF_MIME_TYPES.has((buktiEntry.type || "").toLowerCase())) {
      return NextResponse.json(
        {
          valid: false,
          status: "rejected",
          message: "Format bukti transfer harus berupa gambar JPG, PNG, atau WEBP.",
        },
        { status: 400 }
      );
    }

    if (buktiEntry.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          valid: false,
          status: "rejected",
          message: "Ukuran file bukti transfer maksimal 5 MB.",
        },
        { status: 400 }
      );
    }

    if (!isVisionOcrConfigured()) {
      return NextResponse.json({
        valid: true,
        status: "pending",
        message:
          "Pemeriksaan OCR otomatis belum aktif. Bukti transfer akan diperiksa manual oleh admin.",
      });
    }

    const buktiArrayBuffer = await buktiEntry.arrayBuffer();
    const buktiBuffer = Buffer.from(buktiArrayBuffer);

    if (!hasCachedOcrResult(buktiBuffer)) {
      const quota = await checkDailyOcrQuota();
      if (!quota.allowed) {
        return NextResponse.json({
          valid: true,
          status: "pending",
          message:
            "Kuota OCR otomatis harian telah mencapai batas pengaman. Anda tetap dapat melanjutkan pendaftaran untuk diverifikasi manual oleh admin.",
        });
      }
    }

    const siteSettings = await db.query.pengaturanWeb.findFirst();
    const rawText = await detectDocumentText(buktiBuffer);
    const parsed = parseTransferReceipt(rawText, {
      expectedAccount: siteSettings?.infoRekening,
      expectedAmount: siteSettings?.biayaRegistrasi,
    });

    if (!parsed.isTransferReceipt) {
      return NextResponse.json(
        {
          valid: false,
          status: "rejected",
          message:
            parsed.rejectionReason ||
            "Gambar tidak terdeteksi sebagai bukti transfer yang valid.",
        },
        { status: 422 }
      );
    }

    const message =
      parsed.ocrStatus === "matched"
        ? "Bukti transfer cocok (Tujuan, Nominal, dan Status Berhasil terbaca OCR)."
        : "Bukti transfer terdeteksi. Sebagian teks buram atau nominal berbeda — Anda tetap bisa melanjutkan pendaftaran, admin akan memverifikasi manual.";

    return NextResponse.json({
      valid: true,
      status: parsed.ocrStatus,
      bank: parsed.bank,
      nominal: parsed.nominal,
      tanggal: parsed.tanggal,
      recipientMatched: parsed.recipientMatched,
      amountMatched: parsed.amountMatched,
      isSuccessStatus: parsed.isSuccessStatus,
      message,
    });
  } catch (err) {
    console.warn("Check-receipt OCR failed (allowing manual review fallback):", err);
    return NextResponse.json({
      valid: true,
      status: "pending",
      message:
        "Layanan pemeriksaan OCR sedang sibuk. Anda tetap dapat melanjutkan pendaftaran untuk diperiksa manual oleh admin.",
    });
  }
}

