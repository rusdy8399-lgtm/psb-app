import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { pendaftar, ortuWakil, berkasDokumen } from "@/lib/db/schema";
import crypto from "crypto";
import { Resend } from "resend";
import { uploadToStorage, deleteFromStorage } from "@/lib/upload";
import { extractR2Key } from "@/lib/r2";
import { detectDocumentText, hasCachedOcrResult, isVisionOcrConfigured } from "@/lib/ocr/vision-ocr";
import { parseTransferReceipt } from "@/lib/ocr/receipt-parser";
import { checkDailyOcrQuota, checkOcrRateLimit, getClientIp } from "@/lib/ocr/quota-guard";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_PROOF_MIME_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);


const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

// Helper to save files to storage
async function saveFile(file: FormDataEntryValue | null, subDir: string) {
  if (!file || typeof file === "string" || file.size === 0) return null;
  try {
    return await uploadToStorage(file, `ppdb/${subDir}`);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    throw new Error(`Gagal upload berkas ${subDir}: ${message}`);
  }
}

// Helper to normalize WhatsApp number to +62 format
function normalizeWhatsApp(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed || trimmed === "-") return "";
  const cleaned = trimmed.replace(/[\s-]/g, "");
  if (cleaned.startsWith("0")) {
    return "+62" + cleaned.slice(1);
  }
  if (cleaned.startsWith("62")) {
    return "+" + cleaned;
  }
  if (cleaned.startsWith("+62")) {
    return cleaned;
  }
  // Fallback if it doesn't match standard patterns but looks like a local number without 0
  if (cleaned.startsWith("8") && cleaned.length >= 9) {
    return "+62" + cleaned;
  }
  return cleaned;
}

function parseHobiJson(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const cleaned = parsed
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 20);
    return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
  } catch {
    return null;
  }
}

function parsePrestasiJson(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const cleaned = parsed
      .map((item) => ({
        namaPrestasi:
          item && typeof item === "object" && typeof item.namaPrestasi === "string"
            ? item.namaPrestasi.trim()
            : "",
        tahun:
          item && typeof item === "object" && typeof item.tahun === "string"
            ? item.tahun.trim()
            : "",
      }))
      .filter((item) => item.namaPrestasi !== "" || item.tahun !== "")
      .slice(0, 30);
    return cleaned.length > 0 ? JSON.stringify(cleaned) : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rateLimit = checkOcrRateLimit(clientIp, "submit-ppdb");
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Terlalu banyak percobaan pendaftaran dari perangkat Anda. Silakan tunggu beberapa menit lalu coba lagi.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    console.log("PPDB API: Starting request processing...");
    const formData = await req.formData();
    console.log("PPDB API: FormData extracted.");
    
    // Extract Text Data (NISN and NIK preserved strictly as strings so leading zeros remain intact)
    const rawAlamatOrtu = formData.get("alamatOrtu")?.toString().trim() || "";
    const rawAlamat = formData.get("alamat")?.toString().trim() || rawAlamatOrtu;
    const rawAnakKe = formData.get("anakKe")?.toString().trim() || "";
    const rawJumlahSaudara = formData.get("jumlahSaudara")?.toString().trim() || "";
    const noHpAyah = normalizeWhatsApp(formData.get("noHpAyah")?.toString() || "");
    const noHpIbu = normalizeWhatsApp(formData.get("noHpIbu")?.toString() || "");
    const resolvedNoHpWali =
      normalizeWhatsApp(formData.get("noHpWali")?.toString() || "") ||
      noHpAyah ||
      noHpIbu;

    const data = {
      // Profile
      jenjang: formData.get("jenjang")?.toString().trim() || "",
      namaLengkap: formData.get("namaLengkap")?.toString().trim() || "",
      tempatLahir: formData.get("tempatLahir")?.toString().trim() || "",
      tanggalLahir: formData.get("tanggalLahir")?.toString().trim() || "",
      jenisKelamin: formData.get("jenisKelamin")?.toString().trim() || "",
      alamat: rawAlamat,
      email: formData.get("email")?.toString().trim() || "",
      nik: formData.get("nik")?.toString().trim() || "",
      nisn: formData.get("nisn")?.toString().trim() || "-",
      noKk: formData.get("noKk")?.toString().trim() || "",
      anakKe:
        rawAnakKe && /^\d+$/.test(rawAnakKe) ? Number.parseInt(rawAnakKe, 10) : null,
      jumlahSaudara:
        rawJumlahSaudara && /^\d+$/.test(rawJumlahSaudara)
          ? Number.parseInt(rawJumlahSaudara, 10)
          : null,
      asalSekolah: formData.get("asalSekolah")?.toString().trim() || "-",
      hobi: parseHobiJson(formData.get("hobiJson")?.toString()),
      prestasi: parsePrestasiJson(formData.get("prestasiJson")?.toString()),

      // Parents
      namaAyah: formData.get("namaAyah")?.toString().trim() || "",
      pekerjaanAyah: formData.get("pekerjaanAyah")?.toString().trim() || "",
      pendidikanAyah: formData.get("pendidikanAyah")?.toString().trim() || null,
      noHpAyah: noHpAyah || null,
      penghasilanAyah: formData.get("penghasilanAyah")?.toString().trim() || "",
      namaIbu: formData.get("namaIbu")?.toString().trim() || "",
      pekerjaanIbu: formData.get("pekerjaanIbu")?.toString().trim() || "",
      pendidikanIbu: formData.get("pendidikanIbu")?.toString().trim() || null,
      noHpIbu: noHpIbu || null,
      noHpWali: resolvedNoHpWali,
      alamatOrtu: rawAlamatOrtu || rawAlamat,

      // Payment
      namaPengirim: formData.get("namaPengirim")?.toString().trim() || "",
      tanggalTransfer: formData.get("tanggalTransfer")?.toString() || new Date().toISOString().split('T')[0],
      paymentAutoVerified: false, // Security: public submission is never auto-verified by client flag
    };

    // Validation
    const isMtsOrMa = data.jenjang === "MTs" || data.jenjang === "MA";
    if (!data.namaLengkap || !data.jenjang || (isMtsOrMa && data.nisn === "-")) {
      return NextResponse.json({ error: "Data wajib (Nama, Jenjang, NISN) tidak lengkap" }, { status: 400 });
    }

    if (isMtsOrMa) {
      if (!data.nik || !data.asalSekolah || data.asalSekolah === "-") {
        return NextResponse.json(
          { error: "Data NIK dan Asal Sekolah wajib diisi untuk jenjang MTs & MA" },
          { status: 400 }
        );
      }
      if (
        !data.namaAyah ||
        !data.pekerjaanAyah ||
        !data.pendidikanAyah ||
        !data.namaIbu ||
        !data.pekerjaanIbu ||
        !data.pendidikanIbu ||
        !data.alamatOrtu ||
        !data.penghasilanAyah
      ) {
        return NextResponse.json(
          { error: "Data Wali (Ayah, Ibu, Alamat, dan Penghasilan Orang Tua) wajib dilengkapi" },
          { status: 400 }
        );
      }
    }

    if (!data.noHpWali) {
      return NextResponse.json({ error: "Nomor WhatsApp wajib diisi" }, { status: 400 });
    }

    if (!data.namaPengirim.trim()) {
      return NextResponse.json({ error: "Nama rekening pengirim wajib diisi" }, { status: 400 });
    }

    const buktiEntry = formData.get("fileBukti");
    if (!buktiEntry || typeof buktiEntry === "string" || buktiEntry.size === 0) {
      return NextResponse.json({ error: "Bukti transfer wajib diunggah" }, { status: 400 });
    }

    if (!ALLOWED_PROOF_MIME_TYPES.has((buktiEntry.type || "").toLowerCase())) {
      return NextResponse.json(
        { error: "Format bukti transfer harus berupa gambar JPG, PNG, atau WEBP" },
        { status: 400 }
      );
    }

    if (buktiEntry.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file bukti transfer maksimal 5 MB" },
        { status: 400 }
      );
    }

    // Generate IDs
    const studentId = crypto.randomUUID();
    const currentYear = new Date().getFullYear();
    const timestamp = Date.now().toString().slice(-4);
    const random = Math.floor(Math.random() * 9000) + 1000;
    const kodePendaftaran = `REG-${currentYear}-${timestamp}-${random}`;

    console.log("PPDB API: Processing files in parallel...");
    const files = {
      kk: formData.get("fileKK") as File,
      akta: formData.get("fileAkta") as File,
      ijazah: formData.get("fileIjazah") as File,
      foto: formData.get("fileFoto") as File,
      bukti: buktiEntry,
    };

    for (const [label, optionalFile] of Object.entries({
      KK: files.kk,
      Akta: files.akta,
      Ijazah: files.ijazah,
      "Pas Foto": files.foto,
    })) {
      if (optionalFile && typeof optionalFile !== "string" && optionalFile.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: `Ukuran file ${label} maksimal 5 MB` },
          { status: 400 }
        );
      }
    }

    // Run all uploads to Cloudflare R2 in parallel
    const [urlKk, urlAkta, urlIjazah, urlFoto, urlBukti] = await Promise.all([
      saveFile(files.kk, "kk"),
      saveFile(files.akta, "akta"),
      saveFile(files.ijazah, "ijazah"),
      saveFile(files.foto, "foto"),
      saveFile(files.bukti, "payment"),
    ]);

    const urls = {
      kk: urlKk,
      akta: urlAkta,
      ijazah: urlIjazah,
      foto: urlFoto,
      bukti: urlBukti,
    };
    console.log("PPDB API: Files processed successfully.");

    // Extract R2 metadata for payment proof
    const buktiR2Key = urlBukti ? extractR2Key(urlBukti) : null;
    const buktiMimeType = files.bukti.type || "image/jpeg";
    const buktiFileSize = files.bukti.size;

    // Run Google Cloud Vision OCR (DOCUMENT_TEXT_DETECTION) after R2 upload succeeds
    let ocrResult = parseTransferReceipt("");
    let ocrExecuted = false;
    if (urlBukti && isVisionOcrConfigured()) {
      try {
        const buktiArrayBuffer = await files.bukti.arrayBuffer();
        const buktiBuffer = Buffer.from(buktiArrayBuffer);
        const fromCache = hasCachedOcrResult(buktiBuffer);
        const quota = fromCache ? { allowed: true } : await checkDailyOcrQuota();

        if (!fromCache && !quota.allowed) {
          console.warn("PPDB OCR skipped: daily quota safety cap reached");
          ocrResult = {
            rawText: "",
            bank: null,
            nominal: null,
            tanggal: null,
            pengirim: null,
            isSuccessStatus: false,
            recipientMatched: false,
            amountMatched: false,
            hasTransferIndicator: false,
            isTransferReceipt: true,
            rejectionReason: null,
            ocrStatus: "review",
          };
        } else {
          const siteSettings = await db.query.pengaturanWeb.findFirst();
          const rawText = await detectDocumentText(buktiBuffer);
          ocrResult = parseTransferReceipt(rawText, {
            expectedAccount: siteSettings?.infoRekening,
            expectedAmount: siteSettings?.biayaRegistrasi,
          });
          ocrExecuted = true;
          console.log(
            `PPDB OCR: isReceipt=${ocrResult.isTransferReceipt}, status=${ocrResult.ocrStatus}, bank=${ocrResult.bank}, nominal=${ocrResult.nominal}`
          );
        }
      } catch (ocrErr) {
        console.warn("PPDB OCR failed (falling back to manual review):", ocrErr);
        ocrResult = {
          rawText: "",
          bank: null,
          nominal: null,
          tanggal: null,
          pengirim: null,
          isSuccessStatus: false,
          recipientMatched: false,
          amountMatched: false,
          hasTransferIndicator: false,
          isTransferReceipt: true,
          rejectionReason: null,
          ocrStatus: "review",
        };
      }
    }

    // Layer 1 enforcement: reject non-receipt uploads cleanly & clean up R2 objects
    if (ocrExecuted && !ocrResult.isTransferReceipt) {
      await Promise.allSettled([
        deleteFromStorage(urlKk),
        deleteFromStorage(urlAkta),
        deleteFromStorage(urlIjazah),
        deleteFromStorage(urlFoto),
        deleteFromStorage(urlBukti),
      ]);
      return NextResponse.json(
        {
          error: "Bukti transfer ditolak",
          details:
            ocrResult.rejectionReason ||
            "Gambar tidak terdeteksi sebagai bukti transfer yang valid.",
        },
        { status: 422 }
      );
    }

    // Database Inserts (Transactional)
    console.log("PPDB API: Starting transaction...");
    await db.transaction(async (tx) => {
      console.log("PPDB API: Inserting into 'pendaftar'...");
      await tx.insert(pendaftar).values({
        id: studentId,
        kodePendaftaran,
        jenjang: data.jenjang,
        namaLengkap: data.namaLengkap,
        tempatLahir: data.tempatLahir,
        tanggalLahir: data.tanggalLahir,
        jenisKelamin: data.jenisKelamin,
        alamat: data.alamat,
        email: data.email,
        noHp: data.noHpWali, // Sync with parent contact for easy access
        nik: data.nik,
        nisn: data.nisn,
        noKk: data.noKk,
        anakKe: data.anakKe,
        jumlahSaudara: data.jumlahSaudara,
        asalSekolah: data.asalSekolah,
        hobi: data.hobi,
        prestasi: data.prestasi,
        status: "Terdaftar",
        confirmedAt: new Date(),
      });

      console.log("PPDB API: Inserting into 'ortuWakil'...");
      await tx.insert(ortuWakil).values({
        id: crypto.randomUUID(),
        pendaftarId: studentId,
        namaAyah: data.namaAyah,
        pekerjaanAyah: data.pekerjaanAyah,
        pendidikanAyah: data.pendidikanAyah,
        noHpAyah: data.noHpAyah,
        penghasilanAyah: data.penghasilanAyah,
        namaIbu: data.namaIbu,
        pekerjaanIbu: data.pekerjaanIbu,
        pendidikanIbu: data.pendidikanIbu,
        noHpIbu: data.noHpIbu,
        noHpWali: data.noHpWali,
        alamatOrtu: data.alamatOrtu,
      });

      console.log("PPDB API: Inserting into 'berkasDokumen'...");
      await tx.insert(berkasDokumen).values({
        id: crypto.randomUUID(),
        pendaftarId: studentId,
        kkUrl: urls.kk || "",
        aktaKelahiranUrl: urls.akta || "",
        ijazahUrl: urls.ijazah || "",
        pasFotoUrl: urls.foto || "",
        buktiPembayaranUrl: urls.bukti || "",
        buktiR2Key,
        buktiMimeType,
        buktiFileSize,
        namaPengirim: data.namaPengirim,
        tanggalTransfer: data.tanggalTransfer,
        ocrRawText: ocrResult.rawText || null,
        ocrNominal: ocrResult.nominal,
        ocrBank: ocrResult.bank,
        ocrPengirim: ocrResult.pengirim,
        ocrTanggal: ocrResult.tanggal,
        ocrStatus: ocrResult.ocrStatus,
        paymentStatus: "pending", // Always pending until admin manually approves
      });
    });

    console.log("PPDB API: Database inserts completed successfully.");

    // Send Confirmation Email (Async, don't block response)
    if (resend && data.email) {
      const confirmationStatus = data.paymentAutoVerified 
        ? '<div style="background-color: #dcfce7; color: #166534; padding: 10px; border-radius: 6px; font-weight: bold; text-align: center; margin-bottom: 20px;">PEMBAYARAN TERVERIFIKASI OTOMATIS</div>' 
        : "";

      resend.emails.send({
        from: "PPSB Bali Bina Insani <noreply@binainsani.com>",
        to: data.email,
        subject: `Konfirmasi Pendaftaran PPDB - ${data.namaLengkap}`,
        html: `
          <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
            <div style="background-color: #1A4D2E; color: white; padding: 30px; text-align: center;">
              <h1 style="margin: 0; font-size: 24px;">Pendaftaran Diterima</h1>
              <p style="margin: 10px 0 0; opacity: 0.8;">PPDB Pondok Pesantren Bali Bina Insani</p>
            </div>
            <div style="padding: 30px; color: #334155; line-height: 1.6;">
              ${confirmationStatus}
              <p>Yth. Orang Tua/Wali dari <strong>${data.namaLengkap}</strong>,</p>
              <p>Terima kasih telah melakukan pendaftaran online di Pondok Pesantren Bali Bina Insani. Data Anda telah kami terima dengan detail sebagai berikut:</p>
              <div style="background-color: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
                <p style="margin: 0;"><strong>Kode Pendaftaran:</strong> <span style="color: #1A4D2E; font-family: monospace;">${kodePendaftaran}</span></p>
                <p style="margin: 10px 0 0;"><strong>Jenjang:</strong> ${data.jenjang}</p>
                <p style="margin: 5px 0 0;"><strong>Status:</strong> ${data.paymentAutoVerified ? "Terkonfirmasi (Lunas)" : "Menunggu Konfirmasi Pembayaran"}</p>
                <p style="margin: 5px 0 0;"><strong>Tanggal Daftar:</strong> ${new Date().toLocaleDateString('id-ID')}</p>
              </div>
              <p>Silakan simpan kode pendaftaran di atas untuk keperluan verifikasi. Anda dapat mengunduh Surat Keterangan Pendaftaran melalui tautan di bawah ini:</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${req.nextUrl.origin}/pendaftaran/sukses?code=${kodePendaftaran}" style="background-color: #C9A84C; color: white; padding: 12px 30px; text-decoration: none; border-radius: 6px; font-weight: bold;">Download Surat Keterangan</a>
              </div>
              <p style="color: #ef4444; font-weight: bold; font-style: italic;">PENTING: Harap membawa dokumen fisik (KK, Akta, Ijazah) saat jadwal verifikasi lapangan.</p>
              <p>Jika ada pertanyaan, silakan hubungi Panitia PPDB melalui WhatsApp di nomor resmi kami.</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 30px 0;">
              <p style="font-size: 12px; color: #94a3b8; text-align: center;">Pondok Pesantren Bali Bina Insani - Tolerance Boarding School</p>
            </div>
          </div>
        `
      }).catch(err => console.error("Resend Email Error:", err));
    }

    return NextResponse.json({ 
      success: true, 
      kodePendaftaran,
      message: "Pendaftaran berhasil dikirim. Silakan tunggu verifikasi admin." 
    });

  } catch (error: unknown) {
    console.error("CRITICAL PPDB API Error:", error);
    
    // Return detailed error for troubleshooting
    const detailMessage = error instanceof Error ? error.message : "Unknown error";
    const stack = process.env.NODE_ENV === "development" && error instanceof Error ? error.stack : undefined;
    
    return NextResponse.json({ 
      error: "Gagal memproses pendaftaran", 
      details: detailMessage,
      stack: stack
    }, { status: 500 });
  }
}
