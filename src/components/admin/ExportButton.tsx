"use client";

import { useState } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildXlsxBuffer, type ExcelSheetData } from "@/lib/excel/xlsx-builder";

function formatHobiForExcel(raw: string | null | undefined): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.join(", ") : raw;
  } catch {
    return raw;
  }
}

function formatPrestasiForExcel(raw: string | null | undefined): string {
  if (!raw) return "";
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return raw;
    return parsed
      .map((item: { namaPrestasi?: string; tahun?: string }) => {
        const name = item?.namaPrestasi || "";
        const year = item?.tahun ? ` (${item.tahun})` : "";
        return `${name}${year}`.trim();
      })
      .filter(Boolean)
      .join("; ");
  } catch {
    return raw;
  }
}

function formatOcrLabel(status: string | null | undefined): string {
  if (status === "matched") return "Cocok (OCR)";
  if (status === "review") return "Perlu Cek Manual";
  if (status === "failed") return "Gagal Baca";
  return "Belum Dicek";
}

function formatPaymentLabel(status: string | null | undefined): string {
  if (status === "approved") return "Disetujui Admin";
  if (status === "rejected") return "Ditolak";
  return "Pending";
}

interface ExportOrtuRow {
  namaAyah?: string | null;
  pekerjaanAyah?: string | null;
  pendidikanAyah?: string | null;
  noHpAyah?: string | null;
  namaIbu?: string | null;
  pekerjaanIbu?: string | null;
  pendidikanIbu?: string | null;
  noHpIbu?: string | null;
  penghasilanAyah?: string | null;
  alamatOrtu?: string | null;
  noHpWali?: string | null;
}

interface ExportBerkasRow {
  namaPengirim?: string | null;
  ocrStatus?: string | null;
  ocrNominal?: string | null;
  paymentStatus?: string | null;
}

interface ExportPendaftarRow {
  kodePendaftaran?: string;
  namaLengkap?: string;
  jenjang?: string;
  jenisKelamin?: string;
  tempatLahir?: string;
  tanggalLahir?: string;
  asalSekolah?: string;
  nisn?: string;
  nik?: string | null;
  anakKe?: number | null;
  jumlahSaudara?: number | null;
  alamat?: string;
  noHp?: string | null;
  hobi?: string | null;
  prestasi?: string | null;
  status?: string;
  createdAt?: string | number | Date;
  ortu?: ExportOrtuRow | null;
  berkas?: ExportBerkasRow | null;
}

const EXCEL_HEADERS = [
  "No",
  "Kode Pendaftaran",
  "Tanggal Daftar",
  "Jenjang",
  "Status Pendaftaran",
  "Nama Lengkap",
  "Jenis Kelamin",
  "Tempat Lahir",
  "Tanggal Lahir",
  "NISN",
  "NIK",
  "Anak Ke-",
  "Jumlah Saudara",
  "Asal Sekolah",
  "Nama Lengkap Ayah",
  "Pekerjaan Ayah",
  "Pendidikan Terakhir Ayah",
  "No. HP Ayah",
  "Nama Lengkap Ibu",
  "Pekerjaan Ibu",
  "Pendidikan Terakhir Ibu",
  "No. HP Ibu",
  "Kontak WA Utama",
  "Alamat Orang Tua",
  "Penghasilan Orang Tua",
  "Hobi",
  "Prestasi (Nama & Tahun)",
  "Nama Rek. Pengirim",
  "Status OCR",
  "Nominal OCR",
  "Status Pembayaran",
];

function mapRowsToExcel(items: ExportPendaftarRow[]): Array<Array<string | number | null | undefined>> {
  return items.map((p, index) => [
    index + 1,
    p.kodePendaftaran ?? "",
    p.createdAt ? new Date(p.createdAt).toLocaleDateString("id-ID") : "",
    p.jenjang ?? "",
    p.status ?? "",
    p.namaLengkap ?? "",
    p.jenisKelamin ?? "",
    p.tempatLahir ?? "",
    p.tanggalLahir ?? "",
    p.nisn ?? "",
    p.nik ?? "",
    typeof p.anakKe === "number" ? p.anakKe : "",
    typeof p.jumlahSaudara === "number" ? p.jumlahSaudara : "",
    p.asalSekolah ?? "",
    p.ortu?.namaAyah ?? "",
    p.ortu?.pekerjaanAyah ?? "",
    p.ortu?.pendidikanAyah ?? "",
    p.ortu?.noHpAyah ?? "",
    p.ortu?.namaIbu ?? "",
    p.ortu?.pekerjaanIbu ?? "",
    p.ortu?.pendidikanIbu ?? "",
    p.ortu?.noHpIbu ?? "",
    p.noHp ?? p.ortu?.noHpWali ?? "",
    p.ortu?.alamatOrtu || p.alamat || "",
    p.ortu?.penghasilanAyah ?? "",
    formatHobiForExcel(p.hobi),
    formatPrestasiForExcel(p.prestasi),
    p.berkas?.namaPengirim ?? "",
    formatOcrLabel(p.berkas?.ocrStatus),
    p.berkas?.ocrNominal ? `Rp ${Number(p.berkas.ocrNominal).toLocaleString("id-ID")}` : "",
    formatPaymentLabel(p.berkas?.paymentStatus),
  ]);
}

interface ExportButtonProps {
  jenjang?: string;
  query?: string;
  label?: string;
}

export function ExportButton({ jenjang = "", query = "", label }: ExportButtonProps) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams({ export: "true" });
      if (jenjang) params.set("jenjang", jenjang);
      if (query) params.set("q", query);

      const res = await fetch(`/api/admin/pendaftar?${params.toString()}`);
      if (!res.ok) {
        alert("Gagal mengambil data santri untuk diekspor.");
        return;
      }
      const data = await res.json();

      if (!Array.isArray(data) || data.length === 0) {
        alert("Tidak ada data santri untuk diunduh.");
        return;
      }

      const rows = data as ExportPendaftarRow[];
      const sheets: ExcelSheetData[] = [];

      if (jenjang) {
        sheets.push({
          name: `Data Santri ${jenjang}`,
          headers: EXCEL_HEADERS,
          rows: mapRowsToExcel(rows),
        });
      } else {
        sheets.push({
          name: "Semua Santri",
          headers: EXCEL_HEADERS,
          rows: mapRowsToExcel(rows),
        });

        const mtsMaRows = rows.filter((r) => r.jenjang === "MTs" || r.jenjang === "MA");
        if (mtsMaRows.length > 0) {
          sheets.push({
            name: "MTs & MA",
            headers: EXCEL_HEADERS,
            rows: mapRowsToExcel(mtsMaRows),
          });
        }

        const paudMiRows = rows.filter((r) => r.jenjang === "PAUD" || r.jenjang === "MI");
        if (paudMiRows.length > 0) {
          sheets.push({
            name: "PAUD & MI",
            headers: EXCEL_HEADERS,
            rows: mapRowsToExcel(paudMiRows),
          });
        }
      }

      const xlsxBytes = buildXlsxBuffer(sheets);
      const blob = new Blob([new Uint8Array(xlsxBytes)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const suffix = jenjang ? `${jenjang.toLowerCase()}-` : "";
      link.href = url;
      link.download = `data-santri-psb-${suffix}${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Gagal mengunduh file Excel. Silakan coba lagi.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      variant="outline"
      className="gap-2 rounded-xl border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/80 font-bold text-xs h-11 px-5 shadow-sm text-emerald-800"
      onClick={handleExport}
      disabled={isExporting}
    >
      {isExporting ? (
        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
      ) : (
        <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
      )}
      {isExporting ? "Menyiapkan Excel..." : label || "Download Excel (.xlsx)"}
    </Button>
  );
}
