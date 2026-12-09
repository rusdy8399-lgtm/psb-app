"use client";

import React from "react";
import {
  ArrowLeft, FileText, User, Users, MapPin,
  Phone, Mail, Fingerprint, Calendar, Wallet, Download, ExternalLink,
  AlertCircle, FolderOpen, Trash2, CreditCard, Trophy
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { generateCertificate } from "@/lib/pdf/CertificateGenerator";

interface PendaftarDetailProps {
  pendaftar: {
    id: string;
    namaLengkap: string;
    kodePendaftaran: string;
    jenjang: string;
    tempatLahir: string;
    tanggalLahir: string;
    jenisKelamin: string;
    alamat: string;
    noHp?: string | null;
    email?: string | null;
    asalSekolah: string;
    nik?: string | null;
    nisn: string;
    noKk: string;
    anakKe?: number | null;
    jumlahSaudara?: number | null;
    hobi?: string | null;
    prestasi?: string | null;
    status: string;
    createdAt: Date | string;
  } | null | undefined;
  ortu: {
    namaAyah: string;
    pekerjaanAyah: string;
    pendidikanAyah?: string | null;
    noHpAyah?: string | null;
    penghasilanAyah: string;
    namaIbu: string;
    pekerjaanIbu?: string | null;
    pendidikanIbu?: string | null;
    noHpIbu?: string | null;
    noHpWali: string;
    alamatOrtu?: string | null;
  } | null | undefined;
  berkas: {
    kkUrl?: string | null;
    aktaUrl?: string | null;
    aktaKelahiranUrl?: string | null;
    ijazahUrl?: string | null;
    pasFotoUrl?: string | null;
    buktiBayarUrl?: string | null;
    buktiPembayaranUrl?: string | null;
    buktiR2Key?: string | null;
    buktiMimeType?: string | null;
    buktiFileSize?: number | null;
    namaPengirim?: string | null;
    tanggalTransfer?: string | null;
    ocrRawText?: string | null;
    ocrNominal?: string | null;
    ocrBank?: string | null;
    ocrPengirim?: string | null;
    ocrTanggal?: string | null;
    ocrStatus?: string | null;
    paymentStatus?: string | null;
  } | null | undefined;
  settings?: {
    heroBadge?: string | null;
  } | null;
}

export function PendaftarDetailClient({ pendaftar, ortu, berkas, settings }: PendaftarDetailProps) {
  const router = useRouter();

  if (!pendaftar) {
    return (
      <div className="p-20 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-slate-300 mx-auto" />
        <p className="text-slate-500 font-bold">Data pendaftar tidak ditemukan.</p>
      </div>
    );
  }

  const isApproved =
    berkas?.paymentStatus === "approved" || pendaftar.status === "Terkonfirmasi";
  const isMtsOrMa = pendaftar.jenjang === "MTs" || pendaftar.jenjang === "MA";
  const waDigits = (ortu?.noHpWali || pendaftar.noHp || "").replace(/\D/g, "");
  const waHref = waDigits
    ? `https://wa.me/${waDigits.startsWith("0") ? `62${waDigits.slice(1)}` : waDigits}`
    : null;

  const parsedHobi: string[] = (() => {
    if (!pendaftar.hobi) return [];
    try {
      const parsed = JSON.parse(pendaftar.hobi);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch {
      return [];
    }
  })();

  const parsedPrestasi: Array<{ namaPrestasi: string; tahun: string }> = (() => {
    if (!pendaftar.prestasi) return [];
    try {
      const parsed = JSON.parse(pendaftar.prestasi);
      return Array.isArray(parsed)
        ? parsed.filter(
            (x): x is { namaPrestasi: string; tahun: string } =>
              Boolean(x && typeof x === "object")
          )
        : [];
    } catch {
      return [];
    }
  })();

  const handleDownloadCertificate = async () => {
    toast.success("Mengunduh surat keterangan...");
    try {
      await generateCertificate({
        id: pendaftar.id,
        namaLengkap: pendaftar.namaLengkap,
        kodePendaftaran: pendaftar.kodePendaftaran,
        jenjang: pendaftar.jenjang,
        tempatLahir: pendaftar.tempatLahir,
        tanggalLahir: pendaftar.tanggalLahir,
        nisn: pendaftar.nisn,
        nik: pendaftar.nik ?? undefined,
        asalSekolah: pendaftar.asalSekolah,
        pasFotoUrl: berkas?.pasFotoUrl ?? undefined,
        tanggalDaftar: new Date(pendaftar.createdAt).toLocaleDateString('id-ID'),
        tahunAjaran: settings?.heroBadge ?? undefined,
      });
    } catch {
      toast.error("Gagal membuat PDF");
    }
  };

  const handleSendEmail = async () => {
    toast.promise(
      (async () => {
        const response = await fetch(`/api/admin/pendaftar/${pendaftar.id}/send-email`, { method: "POST" });
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.message || "Gagal mengirim email");
        }
        return response;
      })(),
      {
        loading: 'Mengirim email...',
        success: 'Email berhasil dikirim ke pendaftar!',
        error: (err: unknown) => (err instanceof Error ? err.message : undefined) || 'Gagal mengirim email. Pastikan API Key sudah terpasang.',
      }
    );
  };

  const handleDelete = async () => {
    if (!window.confirm("Apakah Anda yakin ingin menghapus pendaftaran ini secara permanen? Seluruh berkas pendaftaran juga akan dihapus.")) {
      return;
    }

    toast.promise(
      (async () => {
        const response = await fetch(`/api/admin/pendaftar/${pendaftar.id}`, { method: "DELETE" });
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || "Gagal menghapus pendaftaran");
        }
        return response;
      })(),
      {
        loading: 'Menghapus pendaftaran...',
        success: () => {
          router.push("/dashboard/pendaftar");
          return 'Pendaftaran berhasil dihapus!';
        },
        error: (err: unknown) => (err instanceof Error ? err.message : undefined) || 'Gagal menghapus data.',
      }
    );
  };

  const handleApprovePayment = async () => {
    toast.promise(
      (async () => {
        const response = await fetch(`/api/admin/pendaftar/${pendaftar.id}/verify`, {
          method: "POST",
        });
        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || "Gagal menyetujui pembayaran");
        }
        return response;
      })(),
      {
        loading: "Menyetujui pembayaran...",
        success: () => {
          router.refresh();
          return "Pembayaran berhasil disetujui!";
        },
        error: (err: unknown) =>
          (err instanceof Error ? err.message : undefined) || "Gagal menyetujui pembayaran.",
      }
    );
  };

  // --- UI Render Helpers ---
  
  const renderDataField = (label: string, value: string | number | null | undefined, Icon?: React.ElementType) => (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">{label}</span>
      <div className="flex items-center gap-2">
        {Icon && <Icon className="w-3.5 h-3.5 text-gray-300" />}
        <span className="text-sm font-semibold text-gray-900 leading-tight">
          {value || "-"}
        </span>
      </div>
    </div>
  );

  const renderFileRow = (label: string, url: string | null | undefined) => (
    <div className="flex items-center justify-between p-3.5 bg-gray-50/50 rounded-lg border border-gray-100 group transition-all hover:bg-white hover:shadow-sm">
      <div className="flex items-center gap-3">
        <div className={`p-1.5 rounded-md ${url ? 'bg-indigo-50 text-indigo-500' : 'bg-gray-100 text-gray-300'}`}>
          <FileText className="w-4 h-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-gray-700">{label}</span>
          <span className="text-[10px] text-gray-400 italic">
            {url ? "Berkas Digital" : "Belum diunggah"}
          </span>
        </div>
      </div>
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-indigo-500 hover:bg-indigo-50">
            <ExternalLink className="w-3.5 h-3.5" />
          </Button>
        </a>
      )}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20 p-2 md:p-4 animate-in fade-in duration-500">
      
      {/* 1. Header SaaS-Style */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
        <div className="flex items-center gap-5">
          <Link href="/dashboard/pendaftar">
            <Button variant="ghost" size="icon" className="rounded-full bg-gray-50 hover:bg-gray-100 text-gray-500 transition-all">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
              <div className="space-y-0.5">
            <div className="flex items-center gap-3">
              <h1 className="text-base font-bold text-gray-900 tracking-tight">Detail Pendaftar</h1>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                    isApproved
                      ? "bg-emerald-100/80 text-emerald-700 border-emerald-200"
                      : "bg-amber-100/80 text-amber-700 border-amber-200"
                  }`}
                >
                  {isApproved ? "Terkonfirmasi / Disetujui" : pendaftar.status || "Terdaftar"}
                </span>
              </div>
            </div>
            <p className="text-xs font-medium text-gray-400">
              ID Registrasi: <span className="text-indigo-500 font-mono font-bold tracking-tight">{pendaftar.kodePendaftaran}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={handleDownloadCertificate}
            variant="outline"
            className="h-10 px-4 rounded-xl border-gray-200 text-gray-600 font-semibold text-xs gap-2 hover:bg-gray-50"
          >
            <Download className="w-4 h-4" /> Cetak Surat
          </Button>
          <Button
            onClick={handleSendEmail}
            variant="outline"
            className="h-10 px-4 rounded-xl border-gray-200 text-gray-600 font-semibold text-xs gap-2 hover:bg-gray-50"
          >
            <Mail className="w-4 h-4" /> Kirim Email
          </Button>
        </div>
      </div>

      {/* 2. Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Core Data (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Section A: Data Diri */}
          <Card className="rounded-2xl border-gray-100 shadow-sm overflow-hidden bg-white">
            <div className="px-6 py-4 border-b border-gray-50 bg-gray-50/30">
              <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2 uppercase tracking-wide">
                <User className="w-4 h-4 text-indigo-500" /> {isMtsOrMa ? "1. Data Diri Santri" : "Data Diri Santri"}
              </h2>
            </div>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                {renderDataField("Nama Lengkap", pendaftar.namaLengkap.toUpperCase())}
                {renderDataField("Pilihan Jenjang", pendaftar.jenjang)}
                {renderDataField("Jenis Kelamin", pendaftar.jenisKelamin)}
                {renderDataField("Tempat Lahir", pendaftar.tempatLahir)}
                {renderDataField("Tanggal Lahir", pendaftar.tanggalLahir, Calendar)}
                {renderDataField("NISN", pendaftar.nisn, Fingerprint)}
                {renderDataField("NIK", pendaftar.nik)}
                {(isMtsOrMa || (pendaftar.anakKe !== null && pendaftar.anakKe !== undefined)) &&
                  renderDataField(
                    "Anak Ke-",
                    pendaftar.anakKe !== null && pendaftar.anakKe !== undefined
                      ? String(pendaftar.anakKe)
                      : "-"
                  )}
                {(isMtsOrMa || (pendaftar.jumlahSaudara !== null && pendaftar.jumlahSaudara !== undefined)) &&
                  renderDataField(
                    "Jumlah Saudara",
                    pendaftar.jumlahSaudara !== null && pendaftar.jumlahSaudara !== undefined
                      ? String(pendaftar.jumlahSaudara)
                      : "-"
                  )}
                {renderDataField("Asal Sekolah", pendaftar.asalSekolah)}
                {pendaftar.alamat && (
                  <div className="md:col-span-2 mt-2 pt-4 border-t border-gray-50">
                    {renderDataField("Alamat Lengkap", pendaftar.alamat, MapPin)}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Section B: Data Wali */}
          <Card className="rounded-2xl border-gray-100 shadow-sm overflow-hidden bg-white">
             <div className="px-6 py-4 border-b border-gray-50 bg-gray-50/30">
              <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2 uppercase tracking-wide">
                <Users className="w-4 h-4 text-indigo-500" /> {isMtsOrMa ? "2. Data Wali" : "Data Orang Tua / Wali"}
              </h2>
            </div>
            <CardContent className="p-6">
              {ortu ? (
                <div className="space-y-6">
                  <div className="rounded-xl border border-gray-100 bg-gray-50/40 p-4 space-y-4">
                    <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">A. Data Ayah</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                      {renderDataField("Nama Lengkap Ayah", ortu.namaAyah)}
                      {renderDataField("Pekerjaan Ayah", ortu.pekerjaanAyah)}
                      {(isMtsOrMa || ortu.pendidikanAyah) &&
                        renderDataField("Pendidikan Terakhir Ayah", ortu.pendidikanAyah || "-")}
                      {(isMtsOrMa || ortu.noHpAyah) &&
                        renderDataField("No. Handphone Ayah", ortu.noHpAyah || "-", Phone)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-100 bg-gray-50/40 p-4 space-y-4">
                    <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">B. Data Ibu</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                      {renderDataField("Nama Lengkap Ibu", ortu.namaIbu)}
                      {renderDataField("Pekerjaan Ibu", ortu.pekerjaanIbu || "-")}
                      {(isMtsOrMa || ortu.pendidikanIbu) &&
                        renderDataField("Pendidikan Terakhir Ibu", ortu.pendidikanIbu || "-")}
                      {(isMtsOrMa || ortu.noHpIbu) &&
                        renderDataField("No. Handphone Ibu", ortu.noHpIbu || "-", Phone)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-gray-100 bg-gray-50/40 p-4 space-y-4">
                    <p className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">C. Data Keluarga</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                      <div className="md:col-span-2">
                        {renderDataField("Alamat Orang Tua", ortu.alamatOrtu, MapPin)}
                      </div>
                      {renderDataField("Penghasilan Orang Tua", ortu.penghasilanAyah, Wallet)}
                      <div className="flex items-end justify-between gap-3">
                        {renderDataField("Kontak WA Utama", ortu.noHpWali, Phone)}
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition-colors shrink-0"
                          >
                            Chat WA <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-400 text-xs">
                  Informasi orang tua belum dilengkapi.
                </div>
              )}
            </CardContent>
          </Card>

          {(parsedHobi.length > 0 || parsedPrestasi.length > 0 || isMtsOrMa) && (
            <Card className="rounded-2xl border-gray-100 shadow-sm overflow-hidden bg-white">
              <div className="px-6 py-4 border-b border-gray-50 bg-gray-50/30">
                <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2 uppercase tracking-wide">
                  <Trophy className="w-4 h-4 text-indigo-500" /> {isMtsOrMa ? "3. Minat dan Kebiasaan" : "Minat, Hobi & Prestasi"}
                </h2>
              </div>
              <CardContent className="p-6 space-y-6">
                <div>
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">A. Hobi</p>
                  {parsedHobi.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {parsedHobi.map((h, i) => (
                        <span key={i} className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {h}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">Tidak ada hobi dipilih.</p>
                  )}
                </div>

                <div className="pt-4 border-t border-gray-50">
                  <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">B. Prestasi yang Pernah Diraih</p>
                  {parsedPrestasi.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-gray-100">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 text-[11px] uppercase tracking-wider text-gray-400">
                          <tr>
                            <th className="px-4 py-2.5 text-left font-bold w-12">No</th>
                            <th className="px-4 py-2.5 text-left font-bold">Nama Prestasi</th>
                            <th className="px-4 py-2.5 text-right font-bold w-24">Tahun</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                          {parsedPrestasi.map((item, idx) => (
                            <tr key={idx}>
                              <td className="px-4 py-2.5 text-gray-400 font-semibold">{idx + 1}</td>
                              <td className="px-4 py-2.5 font-medium text-gray-800">{item.namaPrestasi || "-"}</td>
                              <td className="px-4 py-2.5 text-right text-xs font-bold text-indigo-600">{item.tahun || "-"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400 italic">Belum ada data prestasi.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column: Support Data (4 cols) */}
        <div className="lg:col-span-4 space-y-6">
          
          {/* Section C: Administrasi */}
          <Card className="rounded-2xl border-gray-100 shadow-sm overflow-hidden bg-white">
            <div className="px-6 py-4 border-b border-gray-50 bg-gray-50/30">
              <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2 uppercase tracking-wide">
                <FolderOpen className="w-4 h-4 text-indigo-500" /> Berkas Digital
              </h2>
            </div>
            <CardContent className="p-5 space-y-3">
              {berkas ? (
                <>
                  {renderFileRow("Kartu Keluarga (KK)", berkas.kkUrl)}
                  {renderFileRow("Akta Kelahiran", berkas.aktaKelahiranUrl ?? berkas.aktaUrl)}
                  {renderFileRow("Ijazah/SKL Terakhir", berkas.ijazahUrl)}
                  {renderFileRow("Pas Foto 3x4", berkas.pasFotoUrl)}
                </>
              ) : (
                <div className="text-center py-6 text-gray-400 text-xs italic">Belum ada dokumen diproses.</div>
              )}
            </CardContent>
          </Card>

          {/* Section D: Pembayaran */}
          <Card className="rounded-2xl border-gray-100 shadow-sm overflow-hidden bg-white">
            <div className="px-6 py-4 border-b border-gray-50 bg-gray-50/30">
              <h2 className="text-sm font-bold text-gray-800 flex items-center gap-2 uppercase tracking-wide">
                <CreditCard className="w-4 h-4 text-indigo-500" /> Konfirmasi Pembayaran
              </h2>
            </div>
            <CardContent className="p-5 space-y-5">
              {berkas ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                    <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                      Status Pembayaran
                    </span>
                    {berkas.paymentStatus === "approved" ? (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Disetujui Admin
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        Pending (Menunggu Persetujuan)
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {renderDataField("Pengirim (Input Form)", berkas.namaPengirim)}
                  </div>

                  {/* Hasil Pembacaan OCR */}
                  <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                        Hasil Pembacaan OCR (Cloud Vision)
                      </span>
                      {berkas.ocrStatus === "matched" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                          Cocok (OCR)
                        </span>
                      ) : berkas.ocrStatus === "review" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                          Perlu Cek Manual
                        </span>
                      ) : berkas.ocrStatus === "failed" ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                          Gagal Baca
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                          Belum Diproses
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase">Bank / E-Wallet</p>
                        <p className="font-semibold text-gray-800">{berkas.ocrBank || "-"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase">Nominal Terbaca</p>
                        <p className="font-semibold text-gray-800">
                          {berkas.ocrNominal
                            ? `Rp ${Number(berkas.ocrNominal).toLocaleString("id-ID")}`
                            : "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase">Tanggal Terbaca</p>
                        <p className="font-semibold text-gray-800">{berkas.ocrTanggal || "-"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-400 uppercase">Pengirim Terbaca</p>
                        <p className="font-semibold text-gray-800">{berkas.ocrPengirim || "-"}</p>
                      </div>
                    </div>

                    {berkas.ocrStatus === "review" && (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 leading-relaxed">
                        Sebagian teks struk buram atau nominal/rekening tujuan tidak cocok penuh. Periksa gambar bukti transfer secara manual sebelum menyetujui pembayaran.
                      </p>
                    )}

                    {berkas.buktiR2Key && (
                      <div className="pt-2 border-t border-indigo-100/80 text-[10px] text-slate-500 flex flex-wrap justify-between gap-2">
                        <span className="truncate max-w-60 font-mono" title={berkas.buktiR2Key}>
                          R2 Key: {berkas.buktiR2Key}
                        </span>
                        {berkas.buktiFileSize ? (
                          <span>{Math.round(berkas.buktiFileSize / 1024)} KB</span>
                        ) : null}
                      </div>
                    )}

                    {berkas.ocrRawText && (
                      <details className="pt-1">
                        <summary className="text-[11px] font-semibold text-indigo-700 cursor-pointer hover:underline">
                          Lihat Teks Mentah OCR
                        </summary>
                        <pre className="mt-2 p-2.5 rounded-lg bg-white border border-indigo-100 text-[10px] text-slate-600 whitespace-pre-wrap max-h-40 overflow-y-auto font-mono">
                          {berkas.ocrRawText}
                        </pre>
                      </details>
                    )}
                  </div>

                  {berkas.paymentStatus !== "approved" && (
                    <Button
                      type="button"
                      onClick={handleApprovePayment}
                      className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs"
                    >
                      Setujui Pembayaran
                    </Button>
                  )}
                  <div className="relative group rounded-xl overflow-hidden border border-gray-100 aspect-video bg-gray-50 flex items-center justify-center">
                    {(berkas.buktiPembayaranUrl ?? berkas.buktiBayarUrl) ? (
                      <div className="w-full h-full relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img 
                          src={(berkas.buktiPembayaranUrl ?? berkas.buktiBayarUrl) || ""} 
                          alt="Bukti Transfer" 
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                            const parent = (e.target as HTMLElement).parentElement;
                            if (parent) {
                              const fallback = document.createElement('div');
                              fallback.className = 'flex flex-col items-center justify-center h-full text-gray-300 gap-2';
                              fallback.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-image-off w-8 h-8"><line x1="2" y1="2" x2="22" y2="22"/><path d="M10.41 10.41a2 2 0 1 1-2.82-2.82"/><line x1="10" y1="14" x2="10.01" y2="14"/><path d="M13.5 13.5 15 15"/><path d="M16 11.23a2 2 0 0 1-2.23 2.23"/><path d="M21 21H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13"/><path d="M21 16V5a2 2 0 0 0-2-2"/></svg><span class="text-[10px] font-bold uppercase">File tidak ditemukan</span>';
                              parent.appendChild(fallback);
                            }
                          }}
                        />
                        <a href={(berkas.buktiPembayaranUrl ?? berkas.buktiBayarUrl) || "#"} target="_blank" rel="noopener noreferrer" className="absolute inset-0 bg-gray-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]">
                          <Button variant="secondary" size="sm" className="font-bold text-xs gap-2">
                             Preview <ExternalLink className="w-3.5 h-3.5" />
                          </Button>
                        </a>
                      </div>
                    ) : (
                      <AlertCircle className="w-8 h-8 text-gray-200" />
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center py-6 text-gray-400 text-xs italic">Menunggu bukti transfer...</div>
              )}
            </CardContent>
          </Card>

          {/* Section E: Actions */}
          <div className="space-y-4">
            <Button
              onClick={handleDelete}
              variant="destructive"
              className="w-full font-bold h-12 rounded-xl transition-all flex items-center gap-2 justify-center shadow-sm"
            >
              <Trash2 className="w-5 h-5" /> Hapus Data Pendaftar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
