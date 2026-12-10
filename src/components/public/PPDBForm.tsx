"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CreditCard, UploadCloud, CheckCircle2, AlertCircle,
  User, Users, FolderOpen, ShieldCheck, ChevronRight, ChevronLeft,
  Camera, Wallet, Check, Coins, BookOpen, ExternalLink, ArrowRight, Loader2,
  Trophy, Plus, Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { fastPrepareImage } from "@/lib/client-upload";
import {
  clearPPDBDraft,
  loadPPDBDraft,
  loadPPDBDraftFiles,
  type PPDBDraftPayload,
  type PrestasiItem,
  savePPDBDraft,
  savePPDBDraftFile,
} from "@/lib/client-draft";
import { getLembagaBySlug } from "@/lib/lembaga-data";

const PENDIDIKAN_OPTIONS = [
  "SD / Sederajat",
  "SMP / MTs / Sederajat",
  "SMA / SMK / MA / Sederajat",
  "D1 / D2 / D3",
  "S1 / D4",
  "S2",
  "S3",
  "Tidak Sekolah / Lainnya",
];

const PENGHASILAN_ORTU_OPTIONS = [
  { value: "< 1 Juta", label: "Kurang dari Rp 1.000.000" },
  { value: "1-2 Juta", label: "Rp 1.000.000 – Rp 2.000.000" },
  { value: "2-3 Juta", label: "Rp 2.000.000 – Rp 3.000.000" },
  { value: "3-5 Juta", label: "Rp 3.000.000 – Rp 5.000.000" },
  { value: "> 5 Juta", label: "Di atas Rp 5.000.000" },
];

const HOBI_OPTIONS = [
  "Membaca",
  "Menulis",
  "Berkebun",
  "Main Musik",
  "Beladiri",
  "Olahraga",
  "Lainnya",
];

const createDefaultPrestasi = (): PrestasiItem[] => [
  { namaPrestasi: "", tahun: "" },
  { namaPrestasi: "", tahun: "" },
];

const isValidPhone = (value: string) =>
  /^(\+62|62|0)8[1-9][0-9]{6,11}$/.test(value.replace(/[\s-]/g, ""));

const PPDB_RELOAD_FLAG_KEY = "psb_ppdb_reloading_v1";
const VALID_JENJANG = new Set(["PAUD", "MI", "MTs", "MA"]);

function hasMeaningfulDraftData(
  draft: PPDBDraftPayload,
  savedFiles: Record<string, File | null>
): boolean {
  const hasText = Object.entries(draft.formData).some(([key, val]) => {
    if (key === "jenjang" || key === "pernyataanCorrect") return false;
    return typeof val === "string" && val.trim() !== "";
  });
  if (hasText) return true;
  if (Array.isArray(draft.hobi) && draft.hobi.length > 0) return true;
  if (
    Array.isArray(draft.prestasi) &&
    draft.prestasi.some(
      (item) =>
        (typeof item?.namaPrestasi === "string" && item.namaPrestasi.trim() !== "") ||
        (typeof item?.tahun === "string" && item.tahun.trim() !== "")
    )
  ) {
    return true;
  }
  return Object.values(savedFiles).some((f) => f !== null);
}

interface PPDBFormProps {
  settings: {
    infoRekening?: string | null;
    biayaRegistrasi?: string | null;
    heroBadge?: string | null;
    paudLogoUrl?: string | null;
    miLogoUrl?: string | null;
    mtsLogoUrl?: string | null;
    maLogoUrl?: string | null;
  } | null;
  initialJenjang?: string;
}

export function PPDBForm({ settings, initialJenjang = "" }: PPDBFormProps) {
  const router = useRouter();
  const [step, setStep] = useState(initialJenjang ? 1 : 0); // 0: Select Jenjang, 1: A, 2: B, 3: C, 4: D
  const [resumableDraft, setResumableDraft] = useState<{
    step: number;
    jenjang: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [receiptCheck, setReceiptCheck] = useState<{
    status: "idle" | "checking" | "matched" | "review" | "rejected" | "pending" | "rate_limited";
    message: string | null;
    bank?: string | null;
    nominal?: string | null;
  }>({ status: "idle", message: null });

  // Form State
  const [formData, setFormData] = useState({
    jenjang: initialJenjang,
    namaLengkap: "",
    tempatLahir: "",
    tanggalLahir: "",
    jenisKelamin: "",
    email: "",
    alamat: "",
    nik: "",
    nisn: "",
    noKk: "",
    anakKe: "",
    jumlahSaudara: "",
    asalSekolah: "",

    namaAyah: "",
    pekerjaanAyah: "",
    pendidikanAyah: "",
    noHpAyah: "",
    penghasilanAyah: "",
    namaIbu: "",
    pekerjaanIbu: "",
    pendidikanIbu: "",
    noHpIbu: "",
    noHpWali: "",
    alamatOrtu: "",

    hobiLainnya: "",
    namaPengirim: "",
    pernyataanCorrect: false,
  });

  const [selectedHobi, setSelectedHobi] = useState<string[]>([]);
  const [prestasiList, setPrestasiList] = useState<PrestasiItem[]>(createDefaultPrestasi);

  const isMtsOrMa = formData.jenjang === "MTs" || formData.jenjang === "MA";
  const docStep = isMtsOrMa ? 4 : 3;
  const payStep = isMtsOrMa ? 5 : 4;
  const totalSteps = isMtsOrMa ? 5 : 4;

  // File State
  const [files, setFiles] = useState<{ [key: string]: File | null }>({
    fileKK: null,
    fileAkta: null,
    fileIjazah: null,
    fileFoto: null,
    fileBukti: null,
  });

  const isDraftHydratedRef = useRef(false);
  const stepRef = useRef(step);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // Mark page unload so actual browser refresh while filling the form resumes the same step,
  // whereas fresh navigation via "DAFTAR PSB" always opens Step 0 (Pilih Jenjang).
  useEffect(() => {
    const markReloading = () => {
      if (stepRef.current <= 0) return;
      try {
        window.sessionStorage.setItem(PPDB_RELOAD_FLAG_KEY, "1");
      } catch {
        // Ignore sessionStorage errors
      }
    };
    window.addEventListener("beforeunload", markReloading);
    window.addEventListener("pagehide", markReloading);
    return () => {
      window.removeEventListener("beforeunload", markReloading);
      window.removeEventListener("pagehide", markReloading);
    };
  }, []);

  // Restore draft inputs; resume active step only on reload or URL ?jenjang=...
  useEffect(() => {
    let cancelled = false;

    async function restoreDraft() {
      const [savedDraft, savedFiles] = await Promise.all([
        Promise.resolve().then(() => loadPPDBDraft()),
        loadPPDBDraftFiles(),
      ]);

      if (cancelled) return;

      let isPageReload = false;
      try {
        const navEntry = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        const wasReloadingForm = window.sessionStorage.getItem(PPDB_RELOAD_FLAG_KEY) === "1";
        window.sessionStorage.removeItem(PPDB_RELOAD_FLAG_KEY);
        isPageReload = navEntry?.type === "reload" && wasReloadingForm;
      } catch {
        isPageReload = false;
      }

      const hasAnySavedFile = Object.values(savedFiles).some((f) => f !== null);

      if (savedDraft) {
        const savedJenjang =
          typeof savedDraft.formData.jenjang === "string" &&
          VALID_JENJANG.has(savedDraft.formData.jenjang)
            ? savedDraft.formData.jenjang
            : "";
        const mergedJenjang = initialJenjang || (isPageReload ? savedJenjang : "");
        const meaningful = hasMeaningfulDraftData(savedDraft, savedFiles);

        if (!initialJenjang && !isPageReload && !meaningful) {
          void clearPPDBDraft();
          isDraftHydratedRef.current = true;
          return;
        }

        setFormData((prev) => ({
          ...prev,
          jenjang: mergedJenjang,
          namaLengkap:
            typeof savedDraft.formData.namaLengkap === "string"
              ? savedDraft.formData.namaLengkap
              : prev.namaLengkap,
          tempatLahir:
            typeof savedDraft.formData.tempatLahir === "string"
              ? savedDraft.formData.tempatLahir
              : prev.tempatLahir,
          tanggalLahir:
            typeof savedDraft.formData.tanggalLahir === "string"
              ? savedDraft.formData.tanggalLahir
              : prev.tanggalLahir,
          jenisKelamin:
            typeof savedDraft.formData.jenisKelamin === "string"
              ? savedDraft.formData.jenisKelamin
              : prev.jenisKelamin,
          email:
            typeof savedDraft.formData.email === "string"
              ? savedDraft.formData.email
              : prev.email,
          alamat:
            typeof savedDraft.formData.alamat === "string"
              ? savedDraft.formData.alamat
              : prev.alamat,
          nik:
            typeof savedDraft.formData.nik === "string"
              ? savedDraft.formData.nik
              : prev.nik,
          nisn:
            typeof savedDraft.formData.nisn === "string"
              ? savedDraft.formData.nisn
              : prev.nisn,
          noKk:
            typeof savedDraft.formData.noKk === "string"
              ? savedDraft.formData.noKk
              : prev.noKk,
          asalSekolah:
            typeof savedDraft.formData.asalSekolah === "string"
              ? savedDraft.formData.asalSekolah
              : prev.asalSekolah,
          anakKe:
            typeof savedDraft.formData.anakKe === "string"
              ? savedDraft.formData.anakKe
              : prev.anakKe,
          jumlahSaudara:
            typeof savedDraft.formData.jumlahSaudara === "string"
              ? savedDraft.formData.jumlahSaudara
              : prev.jumlahSaudara,
          namaAyah:
            typeof savedDraft.formData.namaAyah === "string"
              ? savedDraft.formData.namaAyah
              : prev.namaAyah,
          pekerjaanAyah:
            typeof savedDraft.formData.pekerjaanAyah === "string"
              ? savedDraft.formData.pekerjaanAyah
              : prev.pekerjaanAyah,
          pendidikanAyah:
            typeof savedDraft.formData.pendidikanAyah === "string"
              ? savedDraft.formData.pendidikanAyah
              : prev.pendidikanAyah,
          noHpAyah:
            typeof savedDraft.formData.noHpAyah === "string"
              ? savedDraft.formData.noHpAyah
              : prev.noHpAyah,
          penghasilanAyah:
            typeof savedDraft.formData.penghasilanAyah === "string"
              ? savedDraft.formData.penghasilanAyah
              : prev.penghasilanAyah,
          namaIbu:
            typeof savedDraft.formData.namaIbu === "string"
              ? savedDraft.formData.namaIbu
              : prev.namaIbu,
          pekerjaanIbu:
            typeof savedDraft.formData.pekerjaanIbu === "string"
              ? savedDraft.formData.pekerjaanIbu
              : prev.pekerjaanIbu,
          pendidikanIbu:
            typeof savedDraft.formData.pendidikanIbu === "string"
              ? savedDraft.formData.pendidikanIbu
              : prev.pendidikanIbu,
          noHpIbu:
            typeof savedDraft.formData.noHpIbu === "string"
              ? savedDraft.formData.noHpIbu
              : prev.noHpIbu,
          noHpWali:
            typeof savedDraft.formData.noHpWali === "string"
              ? savedDraft.formData.noHpWali
              : prev.noHpWali,
          alamatOrtu:
            typeof savedDraft.formData.alamatOrtu === "string"
              ? savedDraft.formData.alamatOrtu
              : prev.alamatOrtu,
          hobiLainnya:
            typeof savedDraft.formData.hobiLainnya === "string"
              ? savedDraft.formData.hobiLainnya
              : prev.hobiLainnya,
          namaPengirim:
            typeof savedDraft.formData.namaPengirim === "string"
              ? savedDraft.formData.namaPengirim
              : prev.namaPengirim,
          pernyataanCorrect:
            typeof savedDraft.formData.pernyataanCorrect === "boolean"
              ? savedDraft.formData.pernyataanCorrect
              : prev.pernyataanCorrect,
        }));

        if (Array.isArray(savedDraft.hobi)) {
          setSelectedHobi(savedDraft.hobi.filter((h): h is string => typeof h === "string"));
        }

        if (Array.isArray(savedDraft.prestasi) && savedDraft.prestasi.length > 0) {
          setPrestasiList(
            savedDraft.prestasi.map((item) => ({
              namaPrestasi: typeof item?.namaPrestasi === "string" ? item.namaPrestasi : "",
              tahun: typeof item?.tahun === "string" ? item.tahun : "",
            }))
          );
        }

        if (initialJenjang) {
          const maxStep = initialJenjang === "MTs" || initialJenjang === "MA" ? 5 : 4;
          const nextStep = isPageReload
            ? Math.max(1, Math.min(maxStep, Math.trunc(savedDraft.step)))
            : 1;
          setStep(nextStep);
        } else if (isPageReload) {
          const mergedIsMtsOrMa = mergedJenjang === "MTs" || mergedJenjang === "MA";
          const maxStep = mergedIsMtsOrMa ? 5 : 4;
          let nextStep = Math.max(0, Math.min(maxStep, Math.trunc(savedDraft.step)));
          if (nextStep > 0 && !mergedJenjang) {
            nextStep = 0;
          }
          setStep(nextStep);
        } else {
          // Fresh visit or click "DAFTAR PSB": always show Pilih Jenjang (Step 0)
          setStep(0);
          if (meaningful && savedJenjang && savedDraft.step > 0) {
            const maxStep = savedJenjang === "MTs" || savedJenjang === "MA" ? 5 : 4;
            setResumableDraft({
              step: Math.max(1, Math.min(maxStep, Math.trunc(savedDraft.step))),
              jenjang: savedJenjang,
            });
          }
        }
      }

      if (hasAnySavedFile) {
        setFiles((prev) => ({ ...prev, ...savedFiles }));
      }

      if (
        savedFiles.fileBukti &&
        savedDraft?.receiptCheck &&
        (savedDraft.receiptCheck.status === "matched" ||
          savedDraft.receiptCheck.status === "review" ||
          savedDraft.receiptCheck.status === "pending")
      ) {
        setReceiptCheck(savedDraft.receiptCheck);
      }

      isDraftHydratedRef.current = true;
    }

    void restoreDraft();
    return () => {
      cancelled = true;
    };
  }, [initialJenjang]);

  // Persist current step, formData, and settled receipt check whenever edited
  useEffect(() => {
    if (!isDraftHydratedRef.current) return;
    if (step === 0 && !formData.jenjang && resumableDraft) return;
    const settledReceiptCheck =
      receiptCheck.status === "matched" ||
        receiptCheck.status === "review" ||
        receiptCheck.status === "pending"
        ? {
          status: receiptCheck.status,
          message: receiptCheck.message,
          bank: receiptCheck.bank,
          nominal: receiptCheck.nominal,
        }
        : { status: "idle" as const, message: null };

    savePPDBDraft({
      step,
      formData,
      hobi: selectedHobi,
      prestasi: prestasiList,
      receiptCheck: settledReceiptCheck,
    });
  }, [step, formData, selectedHobi, prestasiList, receiptCheck, resumableDraft]);

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const toggleHobi = (hobi: string, checked: boolean) => {
    setSelectedHobi((prev) => {
      if (checked) {
        return prev.includes(hobi) ? prev : [...prev, hobi];
      }
      return prev.filter((item) => item !== hobi);
    });
  };

  const updatePrestasi = (index: number, field: keyof PrestasiItem, value: string) => {
    setPrestasiList((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const addPrestasiRow = () => {
    setPrestasiList((prev) => [...prev, { namaPrestasi: "", tahun: "" }]);
  };

  const removePrestasiRow = (index: number) => {
    setPrestasiList((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)));
  };

  const handleFileChange = async (field: string, file: File | null) => {
    if (!file) {
      setFiles(prev => ({ ...prev, [field]: null }));
      void savePPDBDraftFile(field, null);
      if (field === "fileBukti") {
        setReceiptCheck({ status: "idle", message: null });
      }
      return;
    }

    const maxBytes = 5 * 1024 * 1024;
    if (field === "fileBukti") {
      const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
      if (!allowedTypes.includes(file.type.toLowerCase())) {
        toast.error("Format bukti transfer harus berupa gambar JPG, PNG, atau WEBP.");
        return;
      }
      if (file.size > maxBytes) {
        toast.error("Ukuran file bukti transfer maksimal 5 MB.");
        return;
      }
    }

    let preparedFile: File = file;
    try {
      const processed = await fastPrepareImage(file, 1600, 0.82);
      if (processed.size > maxBytes) {
        toast.error("Ukuran file setelah kompresi melebihi 5 MB.");
        return;
      }
      preparedFile = processed;
    } catch {
      if (file.size > maxBytes) {
        toast.error("Ukuran file maksimal 5 MB.");
        return;
      }
    }

    if (field !== "fileBukti") {
      setFiles(prev => ({ ...prev, [field]: preparedFile }));
      void savePPDBDraftFile(field, preparedFile);
      return;
    }

    setFormError(null);
    setReceiptCheck({
      status: "checking",
      message: "Memeriksa teks bukti transfer dengan OCR...",
    });

    try {
      const checkData = new FormData();
      checkData.append("fileBukti", preparedFile);
      const res = await fetch("/api/ppdb/check-receipt", {
        method: "POST",
        body: checkData,
      });
      const data = (await res.json()) as {
        valid?: boolean;
        status?: "matched" | "review" | "rejected" | "pending" | "rate_limited";
        message?: string;
        bank?: string | null;
        nominal?: string | null;
      };

      if (res.status === 429 || data.status === "rate_limited") {
        const msg =
          data.message ||
          "Terlalu banyak percobaan pengecekan bukti transfer. Silakan tunggu beberapa menit lalu coba lagi.";
        setFiles(prev => ({ ...prev, fileBukti: null }));
        void savePPDBDraftFile("fileBukti", null);
        setReceiptCheck({ status: "rate_limited", message: msg });
        toast.error(msg);
        return;
      }

      if (!data.valid || data.status === "rejected") {
        const msg = data.message || "Gambar bukan bukti transfer yang valid.";
        setFiles(prev => ({ ...prev, fileBukti: null }));
        void savePPDBDraftFile("fileBukti", null);
        setReceiptCheck({ status: "rejected", message: msg });
        toast.error(msg);
        return;
      }

      const resolvedStatus = data.status || "review";
      setFiles(prev => ({ ...prev, fileBukti: preparedFile }));
      void savePPDBDraftFile("fileBukti", preparedFile);
      setReceiptCheck({
        status: resolvedStatus,
        message: data.message || null,
        bank: data.bank,
        nominal: data.nominal,
      });
      if (resolvedStatus === "matched") {
        toast.success(data.message || "Bukti transfer cocok (OCR).");
      } else {
        toast.info(data.message || "Bukti transfer diterima untuk dicek admin.");
      }
    } catch {
      setFiles(prev => ({ ...prev, fileBukti: preparedFile }));
      void savePPDBDraftFile("fileBukti", preparedFile);
      setReceiptCheck({
        status: "pending",
        message:
          "Tidak dapat memeriksa otomatis saat ini. Bukti tetap dapat dikirim untuk diperiksa saat submit.",
      });
    }
  };

  const validateStep = () => {
    if (step === 0 && !formData.jenjang) return "Pilih jenjang pendidikan";

    if (isMtsOrMa) {
      if (step === 1) {
        if (!formData.namaLengkap.trim()) return "Nama Lengkap wajib diisi";
        if (!formData.jenisKelamin) return "Pilih jenis kelamin";
        if (!formData.tempatLahir.trim() || !formData.tanggalLahir) return "Tempat & Tanggal Lahir wajib diisi";
        if (!formData.nisn.trim()) return "NISN wajib diisi";
        if (!formData.nik.trim()) return "NIK wajib diisi";
        if (formData.anakKe === "" || Number(formData.anakKe) < 1) return "Anak Ke- wajib diisi (minimal 1)";
        if (formData.jumlahSaudara === "" || Number(formData.jumlahSaudara) < 0) return "Jumlah Saudara wajib diisi";
        if (!formData.asalSekolah.trim()) return "Asal Sekolah wajib diisi";
      }
      if (step === 2) {
        if (!formData.namaAyah.trim()) return "Nama Lengkap Ayah wajib diisi";
        if (!formData.pekerjaanAyah.trim()) return "Pekerjaan Ayah wajib diisi";
        if (!formData.pendidikanAyah) return "Pendidikan Terakhir Ayah wajib dipilih";
        if (!formData.namaIbu.trim()) return "Nama Lengkap Ibu wajib diisi";
        if (!formData.pekerjaanIbu.trim()) return "Pekerjaan Ibu wajib diisi";
        if (!formData.pendidikanIbu) return "Pendidikan Terakhir Ibu wajib dipilih";

        const hpAyah = formData.noHpAyah.trim();
        const hpIbu = formData.noHpIbu.trim();
        const hasValidAyah = Boolean(hpAyah && hpAyah !== "-" && isValidPhone(hpAyah));
        const hasValidIbu = Boolean(hpIbu && hpIbu !== "-" && isValidPhone(hpIbu));
        if (hpAyah && hpAyah !== "-" && !isValidPhone(hpAyah)) {
          return "Format No. Handphone Ayah tidak valid (contoh: 08xxxxxxxxxx)";
        }
        if (hpIbu && hpIbu !== "-" && !isValidPhone(hpIbu)) {
          return "Format No. Handphone Ibu tidak valid (contoh: 08xxxxxxxxxx)";
        }
        if (!hasValidAyah && !hasValidIbu) {
          return "Minimal salah satu No. Handphone Ayah atau Ibu wajib diisi aktif";
        }
        if (!formData.alamatOrtu.trim()) return "Alamat Orang Tua wajib diisi";
        if (!formData.penghasilanAyah) return "Penghasilan Orang Tua wajib dipilih";
      }
      if (step === 3) {
        if (selectedHobi.includes("Lainnya") && !formData.hobiLainnya.trim()) {
          return "Silakan tuliskan hobi lainnya";
        }
        for (const item of prestasiList) {
          if (item.tahun.trim() && !item.namaPrestasi.trim()) {
            return "Lengkapi Nama Prestasi jika mengisi Tahun";
          }
        }
      }
      if (step === payStep) {
        if (!formData.namaPengirim.trim()) return "Nama Pengirim wajib diisi";
        if (!files.fileBukti) return "Unggah Bukti Transfer";
      }
      return null;
    }

    if (step === 1) {
      if (!formData.namaLengkap) return "Nama Lengkap wajib diisi";
      if (!formData.tempatLahir || !formData.tanggalLahir) return "Tempat & Tanggal Lahir wajib diisi";
      if (!formData.jenisKelamin) return "Pilih jenis kelamin";
      if (!formData.alamat) return "Alamat wajib diisi";
    }
    if (step === 2) {
      if (!formData.namaAyah) return "Nama Ayah wajib diisi";
      if (!formData.pekerjaanAyah) return "Pekerjaan Ayah wajib diisi";
      if (!formData.penghasilanAyah) return "Penghasilan Ayah wajib diisi";
      if (!formData.namaIbu) return "Nama Ibu wajib diisi";
      if (!formData.noHpWali) return "Nomor HP/WA Wali wajib diisi";
      if (!isValidPhone(formData.noHpWali)) return "Format nomor WhatsApp tidak valid";
    }
    if (step === docStep) {
      // Document files are optional
    }
    if (step === payStep) {
      if (!formData.namaPengirim) return "Nama Pengirim wajib diisi";
      if (!files.fileBukti) return "Unggah Bukti Transfer";
    }
    return null;
  };

  const nextStep = () => {
    const error = validateStep();
    if (error) {
      toast.error(error);
      return;
    }
    setStep(prev => prev + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const prevStep = () => {
    setStep(prev => prev - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setFormData({
      jenjang: "",
      namaLengkap: "",
      tempatLahir: "",
      tanggalLahir: "",
      jenisKelamin: "",
      email: "",
      alamat: "",
      nik: "",
      nisn: "",
      noKk: "",
      anakKe: "",
      jumlahSaudara: "",
      asalSekolah: "",
      namaAyah: "",
      pekerjaanAyah: "",
      pendidikanAyah: "",
      noHpAyah: "",
      penghasilanAyah: "",
      namaIbu: "",
      pekerjaanIbu: "",
      pendidikanIbu: "",
      noHpIbu: "",
      noHpWali: "",
      alamatOrtu: "",
      hobiLainnya: "",
      namaPengirim: "",
      pernyataanCorrect: false,
    });
    setSelectedHobi([]);
    setPrestasiList(createDefaultPrestasi());
    setFiles({
      fileKK: null,
      fileAkta: null,
      fileIjazah: null,
      fileFoto: null,
      fileBukti: null,
    });
    setReceiptCheck({ status: "idle", message: null });
    setResumableDraft(null);
    setFormError(null);
    setStep(0);
    void clearPPDBDraft();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    toast.info("Formulir telah dikosongkan");
  };

  const handleSubmit = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    if (!formData.namaPengirim.trim()) {
      toast.error("Nama Rekening Pengirim wajib diisi.");
      return;
    }

    if (!files.fileBukti) {
      toast.error("Bukti transfer wajib diunggah sebelum menyelesaikan pendaftaran.");
      return;
    }

    if (!formData.pernyataanCorrect) {
      toast.error("Anda harus menyetujui pernyataan kebenaran data.");
      return;
    }

    setIsSubmitting(true);
    const submissionData = new FormData();

    // Append all text fields
    Object.entries(formData).forEach(([key, value]) => {
      submissionData.append(key, value.toString());
    });

    if (isMtsOrMa) {
      const resolvedAddress = formData.alamat.trim() || formData.alamatOrtu.trim();
      const hpAyah = formData.noHpAyah.trim();
      const hpIbu = formData.noHpIbu.trim();
      const resolvedWa =
        hpAyah && hpAyah !== "-" && isValidPhone(hpAyah) ? hpAyah : hpIbu;

      submissionData.set("alamat", resolvedAddress);
      submissionData.set("alamatOrtu", formData.alamatOrtu.trim() || resolvedAddress);
      submissionData.set("noHpWali", resolvedWa);

      const finalHobi = selectedHobi.map((h) => {
        if (h === "Lainnya") {
          const custom = formData.hobiLainnya.trim();
          return custom ? `Lainnya: ${custom}` : "Lainnya";
        }
        return h;
      });
      const finalPrestasi = prestasiList
        .map((p) => ({
          namaPrestasi: p.namaPrestasi.trim(),
          tahun: p.tahun.trim(),
        }))
        .filter((p) => p.namaPrestasi !== "" || p.tahun !== "");

      submissionData.append("hobiJson", JSON.stringify(finalHobi));
      submissionData.append("prestasiJson", JSON.stringify(finalPrestasi));
    }

    // Append all files
    Object.entries(files).forEach(([key, file]) => {
      if (file) submissionData.append(key, file);
    });

    // Append verification flag
    submissionData.append("paymentAutoVerified", "false");

    try {
      const response = await fetch("/api/ppdb", {
        method: "POST",
        body: submissionData,
      });

      if (response.ok) {
        const data = await response.json();
        await clearPPDBDraft();
        toast.success("Pendaftaran Berhasil Terkirim!");
        router.push(`/pendaftaran/sukses?code=${data.kodePendaftaran}`);
      } else {
        const errData = (await response.json()) as { error?: string; details?: string };
        console.error("ERROR API DETAIL:", errData);
        const errorMessage = errData.error || "Gagal mengirim pendaftaran.";
        const errorDetail = errData.details ? `: ${errData.details}` : "";
        const finalError = `${errorMessage}${errorDetail}`;
        setFormError(finalError);
        toast.error(finalError);
      }
    } catch {
      setFormError("Terjadi kesalahan koneksi. Silakan coba lagi.");
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const biaya = settings?.biayaRegistrasi || "200.000";
  const rekening = settings?.infoRekening || "BRI: 0573010001017300 a.n. PSB Bali Bina Insani";

  const renderStepIcon = (num: number, Icon: React.ElementType, label: string) => {
    const isActive = step === num;
    const isCompleted = step > num;
    return (
      <div key={num} className={`flex flex-col items-center gap-1.5 ${isActive || isCompleted ? 'text-primary' : 'text-slate-300'}`}>
        <div className={`w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all duration-500 ${isActive ? 'bg-primary text-white border-primary shadow-md ring-4 ring-primary/5' :
          isCompleted ? 'bg-primary/5 border-primary text-primary' : 'bg-slate-50 border-slate-200'
          }`}>
          {isCompleted ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-4 h-4" />}
        </div>
        <span className={`hidden md:block text-[9px] font-bold uppercase tracking-wider ${isActive ? 'opacity-100' : 'opacity-60'}`}>{label}</span>
      </div>
    );
  };

  const selectedLembaga = formData.jenjang
    ? getLembagaBySlug(formData.jenjang.toLowerCase())
    : undefined;

  const levelCards = [
    {
      value: "PAUD",
      label: "PAUD",
      sub: "BALI BINA INSANI",
      hint: "Usia Min. 3 Thn",
      logoUrl: settings?.paudLogoUrl,
      cardBg: "bg-linear-to-b from-[#F59E0B] to-[#EA580C]",
      btnText: "text-[#C2410C]",
    },
    {
      value: "MI",
      label: "MI",
      sub: "BALI BINA INSANI",
      hint: "Setara SD",
      logoUrl: settings?.miLogoUrl || "/logo-mi.jpg",
      cardBg: "bg-linear-to-b from-[#15803D] to-[#065F46]",
      btnText: "text-[#065F46]",
    },
    {
      value: "MTs",
      label: "MTs",
      sub: "BALI BINA INSANI",
      hint: "Setara SMP",
      logoUrl: settings?.mtsLogoUrl,
      cardBg: "bg-linear-to-b from-[#0EA5E9] to-[#0369A1]",
      btnText: "text-[#0369A1]",
    },
    {
      value: "MA",
      label: "MA",
      sub: "BALI BINA INSANI",
      hint: "Setara SMA",
      logoUrl: settings?.maLogoUrl,
      cardBg: "bg-linear-to-b from-[#1E40AF] to-[#1E1B4B]",
      btnText: "text-[#1E3A8A]",
    },
  ];

  const activeLogo = selectedLembaga
    ? levelCards.find((c) => c.value === formData.jenjang)?.logoUrl
    : null;

  return (
    <div className="font-heading">
      {/* Full-bleed Hero Header with Custom Photo Background */}
      <section
        className={`relative overflow-hidden ${step === 0
          ? "min-h-[calc(100vh-60px)] flex items-center py-10 md:py-14"
          : "pt-10 pb-16 md:pb-20"
          }`}
      >
        <Image
          src="/bg-pendaftaran-hero.jpg"
          alt="Pondok Pesantren Bali Bina Insani"
          fill
          priority
          className="object-cover object-bottom"
          sizes="100vw"
        />

        <div className="container mx-auto px-4 max-w-5xl relative z-20">
          {/* Header Typography */}
          <div className="text-center mb-8 md:mb-10">
            <span className="inline-block rounded-full bg-linear-to-r from-[#fef3c7] via-[#fde68a] to-[#fcd34d] text-[#1e3a5f] font-extrabold text-[11px] sm:text-xs uppercase tracking-wider px-5 py-1.5 shadow-md">
              {settings?.heroBadge || "PENERIMAAN SANTRI BARU 2027/2028"}
            </span>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white mt-4 tracking-tight leading-tight drop-shadow-sm">
              Formulir Pendaftaran <span className="text-amber-400">Online</span>
            </h1>
            <p className="text-white/90 mt-3 text-xs sm:text-sm md:text-base max-w-xl mx-auto leading-relaxed font-normal">
              Silakan lengkapi data calon santri sesuai dengan dokumen resmi untuk mempermudah proses verifikasi.
            </p>
          </div>

          {/* Frosted Glass Jenjang Selector inside Hero when step === 0 */}
          {step === 0 && (
            <div className="relative rounded-3xl bg-white/75 backdrop-blur-md p-5 sm:p-8 pt-10 shadow-2xl border border-white/90 animate-in fade-in zoom-in-95 duration-500">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 z-20">
                <div className="px-6 sm:px-8 py-1.5 rounded-full bg-linear-to-r from-[#2563EB] via-[#1D4ED8] to-[#1E40AF] border-2 border-white/90 shadow-md whitespace-nowrap">
                  <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-wider text-white">
                    Pilih Jenjang Pendaftaran
                  </h2>
                </div>
              </div>

              <p className="text-center text-xs sm:text-sm text-slate-600 mb-6 font-medium">
                Pilih salah satu jenjang di bawah ini untuk melihat rincian biaya &amp; melanjutkan pendaftaran.
              </p>

              {resumableDraft && (
                <div className="mb-7 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <p className="text-xs text-emerald-900 font-medium">
                    Anda memiliki draf pendaftaran sebelumnya (Jenjang{" "}
                    <span className="font-bold">{resumableDraft.jenjang}</span> • Langkah{" "}
                    <span className="font-bold">{resumableDraft.step}</span>).
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        const target = resumableDraft;
                        setFormData((prev) => ({ ...prev, jenjang: target.jenjang }));
                        setStep(target.step);
                        setResumableDraft(null);
                      }}
                      className="h-8 px-3.5 rounded-lg bg-[#1A4D2E] hover:bg-[#133d24] text-white text-xs font-bold"
                    >
                      Lanjutkan Draf
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={resetForm}
                      className="h-8 px-3 rounded-lg border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100/60 text-xs font-semibold"
                    >
                      Mulai Baru
                    </Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-10 sm:gap-5 pt-2">
                {levelCards.map((opt) => {
                  const isSelected = formData.jenjang === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setResumableDraft(null);
                        handleInputChange("jenjang", opt.value);
                      }}
                      className={`group relative ${opt.cardBg} rounded-2xl border-2 transition-all duration-300 pt-11 pb-4 px-2.5 text-center flex flex-col items-center justify-between cursor-pointer ${isSelected
                        ? "border-amber-300 ring-4 ring-amber-400/50 -translate-y-1.5 shadow-2xl scale-[1.02]"
                        : "border-white/90 shadow-lg hover:-translate-y-1 hover:shadow-xl"
                        }`}
                    >
                      {/* Floating Logo */}
                      <div className="absolute -top-7 left-1/2 -translate-x-1/2 w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center">
                        {opt.logoUrl ? (
                          <div className="w-full h-full rounded-full bg-white p-1 shadow-md border-2 border-white relative overflow-hidden">
                            <Image
                              src={opt.logoUrl}
                              alt={`Logo ${opt.label}`}
                              fill
                              className="object-contain p-1"
                              sizes="64px"
                            />
                          </div>
                        ) : (
                          <div className="w-14 h-14 rounded-full bg-white shadow-md border-2 border-white flex flex-col items-center justify-center">
                            <span className="text-xs font-black text-[#1A4D2E] leading-none">
                              {opt.label}
                            </span>
                            <span className="text-[7px] font-bold text-slate-400 uppercase mt-0.5">
                              {opt.hint}
                            </span>
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="block text-xl sm:text-2xl font-black text-white tracking-tight drop-shadow-xs">
                          {opt.label}
                        </span>
                        <span className="block text-[9px] sm:text-[10px] font-extrabold text-white/95 uppercase tracking-wide mt-0.5">
                          {opt.sub}
                        </span>
                      </div>

                      <span
                        className={`mt-3 inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-3 py-1 rounded-full shadow-xs transition-transform group-hover:scale-105 ${isSelected
                          ? "bg-amber-300 text-slate-900"
                          : `bg-white ${opt.btnText}`
                          }`}
                      >
                        <span>{isSelected ? "Terpilih ✓" : "Daftar Sekarang"}</span>
                        {!isSelected && <ArrowRight className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="container mx-auto px-4 max-w-4xl -mt-6 relative z-20">
        {/* Progress Tracker */}
        {step > 0 && (
          <div className="mb-8 bg-white rounded-2xl p-5 shadow-sm border border-slate-100 flex items-center justify-between relative max-w-2xl mx-auto">
            <div className="absolute top-9 left-8 right-8 h-0.5 bg-slate-100" />
            <div
              className="absolute top-9 left-8 h-0.5 bg-primary transition-all duration-1000"
              style={{ width: `calc(${((step - 1) / (totalSteps - 1)) * 100}% - 16px)` }}
            />

            {isMtsOrMa ? (
              <>
                {renderStepIcon(1, User, "Data Santri")}
                {renderStepIcon(2, Users, "Data Wali")}
                {renderStepIcon(3, Trophy, "Minat")}
                {renderStepIcon(4, FolderOpen, "Dokumen")}
                {renderStepIcon(5, ShieldCheck, "Pembayaran")}
              </>
            ) : (
              <>
                {renderStepIcon(1, User, "Santri")}
                {renderStepIcon(2, Users, "Orang Tua")}
                {renderStepIcon(3, FolderOpen, "Dokumen")}
                {renderStepIcon(4, ShieldCheck, "Selesai")}
              </>
            )}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="space-y-6">

          {/* STEP 0: DYNAMIC INFO & BIAYA PREVIEW */}
          {step === 0 && selectedLembaga && (
            <div className="pt-2">
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_8px_24px_rgba(0,0,0,0.06)] overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-300">
                <div className="p-5 sm:p-7 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50">
                  <div>
                    <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#1A4D2E] bg-[#1A4D2E]/10 px-2.5 py-1 rounded-full">
                      {selectedLembaga.badge}
                    </span>
                    <h3 className="text-xl font-bold text-slate-800 mt-2">
                      {selectedLembaga.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed max-w-2xl">
                      {selectedLembaga.defaultDeskripsi}
                    </p>
                  </div>
                  <Link
                    href={`/lembaga/${selectedLembaga.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A4D2E] hover:underline shrink-0"
                  >
                    <span>Halaman Lengkap Lembaga</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="p-5 sm:p-7 grid lg:grid-cols-12 gap-6 items-start">
                  {/* Biaya Table */}
                  <div className="lg:col-span-7 rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <div className="bg-linear-to-r from-amber-500 to-orange-500 px-5 py-3.5 flex items-center gap-3 text-white">
                      {activeLogo ? (
                        <div className="w-9 h-9 rounded-full bg-white p-1 relative overflow-hidden shrink-0">
                          <Image
                            src={activeLogo}
                            alt={`Logo ${selectedLembaga.code}`}
                            fill
                            className="object-contain p-1"
                            sizes="36px"
                          />
                        </div>
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                          <Coins className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <h4 className="text-sm font-extrabold uppercase tracking-wide">
                          Biaya Pendaftaran Santri Baru
                        </h4>
                        <p className="text-[11px] text-white/90">Jenjang {selectedLembaga.title}</p>
                      </div>
                    </div>

                    <div className="bg-[#0B5D46] text-white text-xs sm:text-sm">
                      <div className="grid grid-cols-12 border-b border-white/25 bg-[#084937] font-bold uppercase text-[11px] tracking-wider">
                        <div className="col-span-6 px-4 py-2.5 text-white/90">Komponen Biaya</div>
                        <div className="col-span-6 px-4 py-2.5 text-amber-300 border-l border-white/25">
                          {selectedLembaga.biaya.headerLabel}
                        </div>
                      </div>

                      {selectedLembaga.biaya.items.map((item, idx) => (
                        <div key={idx} className="border-b border-white/20 last:border-none">
                          <div className="grid grid-cols-12">
                            <div className="col-span-6 px-4 py-3 font-semibold">{item.label}</div>
                            <div className="col-span-6 px-4 py-3 border-l border-white/25 font-bold">
                              {item.nominal}
                            </div>
                          </div>
                          {item.includes && item.includes.length > 0 && (
                            <div className="border-t border-white/20 py-1.5">
                              {item.includes.map((inc, i) => (
                                <div key={i} className="grid grid-cols-12">
                                  <div className="col-span-6 px-4 py-1 text-xs text-white/95">
                                    {inc}
                                  </div>
                                  <div className="col-span-6 px-4 py-1 border-l border-white/25 flex items-center text-amber-300">
                                    <Check className="w-3.5 h-3.5 stroke-3" />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {selectedLembaga.biaya.catatan && (
                      <div className="px-4 py-2.5 bg-amber-50 border-t border-amber-100 text-[11px] text-amber-800 font-medium">
                        * {selectedLembaga.biaya.catatan}
                      </div>
                    )}
                  </div>

                  {/* Program Highlights + CTA to Form */}
                  <div className="lg:col-span-5 space-y-4 flex flex-col justify-between h-full">
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-[#1A4D2E]" />
                        Program Unggulan {selectedLembaga.code}
                      </h4>
                      <div className="space-y-2">
                        {selectedLembaga.programUnggulan.map((prog, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-100"
                          >
                            <p className="text-xs font-bold text-slate-800">{prog.title}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                              {prog.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2">
                      <Button
                        type="button"
                        onClick={nextStep}
                        className="bg-[#166534] hover:bg-[#133d24] w-full h-13 px-6 text-white rounded-xl font-bold text-sm sm:text-base group shadow-md transition-all duration-200"
                      >
                        Lanjut Isi Formulir {selectedLembaga.code}{" "}
                        <ChevronRight className="w-5 h-5 ml-1.5 group-hover:translate-x-1 transition-transform" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: PART A - DATA SANTRI */}
          {step === 1 && (
            <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-100 shadow-lg shadow-primary/5 animate-in slide-in-from-right-8 duration-500">
              <h2 className="text-base font-bold text-primary mb-6 flex items-center gap-2.5 border-b border-primary/5 pb-3.5">
                <span className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center"><User className="w-3.5 h-3.5" /></span>
                {isMtsOrMa ? "1. Data Diri Santri" : "Bagian A: Data Calon Santri"}
              </h2>

              {isMtsOrMa ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                  <div className="md:col-span-2 space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Lengkap <span className="text-destructive">*</span></Label>
                    <Input
                      type="text"
                      value={formData.namaLengkap}
                      onChange={e => handleInputChange("namaLengkap", e.target.value)}
                      placeholder="Contoh: Akhmad Maulana"
                      required
                      className="h-10 rounded-lg focus:ring-primary shadow-sm text-sm font-normal"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Jenis Kelamin <span className="text-destructive">*</span></Label>
                    <div className="grid grid-cols-2 gap-3">
                      {["Laki-laki", "Perempuan"].map((gender) => {
                        const checked = formData.jenisKelamin === gender;
                        return (
                          <label
                            key={gender}
                            className={`flex items-center gap-2.5 h-10 px-3.5 rounded-lg border cursor-pointer transition-all text-sm ${checked
                                ? "border-primary bg-primary/5 text-primary font-semibold"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                              }`}
                          >
                            <input
                              type="radio"
                              name="jenisKelamin"
                              value={gender}
                              checked={checked}
                              onChange={() => handleInputChange("jenisKelamin", gender)}
                              className="h-4 w-4 accent-[#1A4D2E] cursor-pointer"
                            />
                            <span>{gender}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Tempat Lahir <span className="text-destructive">*</span></Label>
                    <Input
                      type="text"
                      value={formData.tempatLahir}
                      onChange={e => handleInputChange("tempatLahir", e.target.value)}
                      placeholder="Contoh: Tabanan"
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Tanggal Lahir <span className="text-destructive">*</span></Label>
                    <Input
                      type="date"
                      value={formData.tanggalLahir}
                      onChange={e => handleInputChange("tanggalLahir", e.target.value)}
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">NISN <span className="text-destructive">*</span></Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={formData.nisn}
                      onChange={e => handleInputChange("nisn", e.target.value)}
                      placeholder="Contoh: 0012345678"
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">NIK <span className="text-destructive">*</span></Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      value={formData.nik}
                      onChange={e => handleInputChange("nik", e.target.value)}
                      placeholder="16 digit NIK sesuai KK"
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Anak Ke- <span className="text-destructive">*</span></Label>
                    <Input
                      type="number"
                      min={1}
                      value={formData.anakKe}
                      onChange={e => handleInputChange("anakKe", e.target.value)}
                      placeholder="Contoh: 1"
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Jumlah Saudara <span className="text-destructive">*</span></Label>
                    <Input
                      type="number"
                      min={0}
                      value={formData.jumlahSaudara}
                      onChange={e => handleInputChange("jumlahSaudara", e.target.value)}
                      placeholder="Contoh: 2"
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Asal Sekolah <span className="text-destructive">*</span></Label>
                    <Input
                      type="text"
                      value={formData.asalSekolah}
                      onChange={e => handleInputChange("asalSekolah", e.target.value)}
                      placeholder="Nama sekolah asal sebelumnya"
                      required
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Lengkap <span className="text-destructive">*</span></Label>
                    <Input value={formData.namaLengkap} onChange={e => handleInputChange("namaLengkap", e.target.value)} placeholder="Contoh: Akhmad Maulana" required className="h-10 rounded-lg focus:ring-primary shadow-sm text-sm font-normal" />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Tempat Lahir <span className="text-destructive">*</span></Label>
                      <Input value={formData.tempatLahir} onChange={e => handleInputChange("tempatLahir", e.target.value)} required className="h-10 rounded-lg text-sm font-normal" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Tgl Lahir <span className="text-destructive">*</span></Label>
                      <Input type="date" value={formData.tanggalLahir} onChange={e => handleInputChange("tanggalLahir", e.target.value)} required className="h-10 rounded-lg text-sm font-normal" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Jenis Kelamin <span className="text-destructive">*</span></Label>
                    <Select required onValueChange={(v) => handleInputChange("jenisKelamin", v || "")} value={formData.jenisKelamin}>
                      <SelectTrigger className="h-10 rounded-lg text-sm font-normal">
                        <SelectValue placeholder="Pilih L/P" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Laki-laki">Laki-laki</SelectItem>
                        <SelectItem value="Perempuan">Perempuan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                      NISN <span className="text-slate-300">(Opsional)</span>
                    </Label>
                    <Input
                      type="text"
                      value={formData.nisn}
                      onChange={e => handleInputChange("nisn", e.target.value)}
                      placeholder="10 digit NISN"
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">NIK <span className="text-slate-300">(Opsional)</span></Label>
                    <Input type="text" value={formData.nik} onChange={e => handleInputChange("nik", e.target.value)} placeholder="Sesuai KK" className="h-10 rounded-lg text-sm font-normal" />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                      Asal Sekolah <span className="text-slate-300">(Opsional)</span>
                    </Label>
                    <Input
                      value={formData.asalSekolah}
                      onChange={e => handleInputChange("asalSekolah", e.target.value)}
                      placeholder="Nama Sekolah Sebelumnya"
                      className="h-10 rounded-lg text-sm font-normal"
                    />
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Alamat Lengkap <span className="text-destructive">*</span></Label>
                    <textarea
                      required
                      value={formData.alamat}
                      onChange={e => handleInputChange("alamat", e.target.value)}
                      className="flex min-h-17.5 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring font-normal"
                      placeholder="Gunakan Alamat di Kartu Keluarga (Jalan, RT/RW, Desa, Kec, Kab)"
                    ></textarea>
                  </div>
                </div>
              )}

              <div className="mt-8 flex justify-between items-center pt-5 border-t border-slate-50">
                <button type="button" onClick={prevStep} className="text-slate-400 hover:text-primary transition-colors flex items-center gap-1.5 font-semibold uppercase text-[10px]">
                  <ChevronLeft className="w-3.5 h-3.5" /> Kembali
                </button>
                <Button type="button" onClick={nextStep} className="bg-primary px-7 h-10 rounded-lg font-bold text-[13px]">
                  Selanjutnya <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: PART B - ORANG TUA/WALI */}
          {step === 2 && (
            <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-100 shadow-lg shadow-primary/5 animate-in slide-in-from-right-8 duration-500">
              <h2 className="text-base font-bold text-primary mb-6 flex items-center gap-2.5 border-b border-primary/5 pb-3.5">
                <span className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center"><Users className="w-3.5 h-3.5" /></span>
                {isMtsOrMa ? "2. Data Wali" : "Bagian B: Data Orang Tua / Wali"}
              </h2>

              {isMtsOrMa ? (
                <div className="space-y-6">
                  {/* A. Data Ayah */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 p-5 md:p-6 rounded-xl border border-slate-100/80 bg-slate-50/40">
                    <h4 className="md:col-span-2 font-bold text-[11px] text-primary uppercase tracking-wider">
                      A. Data Ayah
                    </h4>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Lengkap Ayah <span className="text-destructive">*</span></Label>
                      <Input
                        type="text"
                        value={formData.namaAyah}
                        onChange={e => handleInputChange("namaAyah", e.target.value)}
                        placeholder="Nama lengkap sesuai KTP/KK"
                        required
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pekerjaan Ayah <span className="text-destructive">*</span></Label>
                      <Input
                        type="text"
                        value={formData.pekerjaanAyah}
                        onChange={e => handleInputChange("pekerjaanAyah", e.target.value)}
                        placeholder="Contoh: Wiraswasta / Petani / PNS"
                        required
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pendidikan Terakhir Ayah <span className="text-destructive">*</span></Label>
                      <Select required onValueChange={(v) => handleInputChange("pendidikanAyah", v || "")} value={formData.pendidikanAyah}>
                        <SelectTrigger className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal">
                          <SelectValue placeholder="Pilih Pendidikan Terakhir" />
                        </SelectTrigger>
                        <SelectContent>
                          {PENDIDIKAN_OPTIONS.map((opt) => (
                            <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">No. Handphone Ayah</Label>
                      <Input
                        type="tel"
                        value={formData.noHpAyah}
                        onChange={e => handleInputChange("noHpAyah", e.target.value)}
                        placeholder="08xxxxxxxxxx"
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                  </div>

                  {/* B. Data Ibu */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 p-5 md:p-6 rounded-xl border border-slate-100/80 bg-slate-50/40">
                    <h4 className="md:col-span-2 font-bold text-[11px] text-primary uppercase tracking-wider">
                      B. Data Ibu
                    </h4>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Lengkap Ibu <span className="text-destructive">*</span></Label>
                      <Input
                        type="text"
                        value={formData.namaIbu}
                        onChange={e => handleInputChange("namaIbu", e.target.value)}
                        placeholder="Nama lengkap sesuai KTP/KK"
                        required
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pekerjaan Ibu <span className="text-destructive">*</span></Label>
                      <Input
                        type="text"
                        value={formData.pekerjaanIbu}
                        onChange={e => handleInputChange("pekerjaanIbu", e.target.value)}
                        placeholder="Contoh: Ibu Rumah Tangga / Guru"
                        required
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pendidikan Terakhir Ibu <span className="text-destructive">*</span></Label>
                      <Select required onValueChange={(v) => handleInputChange("pendidikanIbu", v || "")} value={formData.pendidikanIbu}>
                        <SelectTrigger className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal">
                          <SelectValue placeholder="Pilih Pendidikan Terakhir" />
                        </SelectTrigger>
                        <SelectContent>
                          {PENDIDIKAN_OPTIONS.map((opt) => (
                            <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">No. Handphone Ibu</Label>
                      <Input
                        type="tel"
                        value={formData.noHpIbu}
                        onChange={e => handleInputChange("noHpIbu", e.target.value)}
                        placeholder="08xxxxxxxxxx"
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                  </div>

                  {/* C. Data Keluarga */}
                  <div className="grid grid-cols-1 gap-4 p-5 md:p-6 rounded-xl border border-slate-100/80 bg-slate-50/40">
                    <h4 className="font-bold text-[11px] text-primary uppercase tracking-wider">
                      C. Data Keluarga
                    </h4>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Alamat Orang Tua <span className="text-destructive">*</span></Label>
                      <Textarea
                        required
                        value={formData.alamatOrtu}
                        onChange={e => handleInputChange("alamatOrtu", e.target.value)}
                        placeholder="Tuliskan alamat lengkap orang tua / wali (Jalan, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten/Kota)"
                        className="min-h-20 bg-white text-sm font-normal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Penghasilan Orang Tua <span className="text-destructive">*</span></Label>
                      <Select required onValueChange={(v) => handleInputChange("penghasilanAyah", v || "")} value={formData.penghasilanAyah}>
                        <SelectTrigger className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal">
                          <SelectValue placeholder="Pilih Penghasilan Orang Tua Per Bulan" />
                        </SelectTrigger>
                        <SelectContent>
                          {PENGHASILAN_ORTU_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Data Ayah */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 p-5 md:p-6 rounded-xl border border-slate-100/60 bg-slate-50/30">
                    <h4 className="md:col-span-2 font-bold text-[10px] text-primary/50 uppercase tracking-widest flex items-center gap-1.5 mb-0.5">
                      Data Ayah Kandung
                    </h4>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Ayah <span className="text-destructive">*</span></Label>
                      <Input value={formData.namaAyah} onChange={e => handleInputChange("namaAyah", e.target.value)} required className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pekerjaan Ayah <span className="text-destructive">*</span></Label>
                      <Input value={formData.pekerjaanAyah} onChange={e => handleInputChange("pekerjaanAyah", e.target.value)} required className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal" />
                    </div>
                    <div className="md:col-span-2 space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Penghasilan Per Bulan <span className="text-destructive">*</span></Label>
                      <Select required onValueChange={(v) => handleInputChange("penghasilanAyah", v || "")} value={formData.penghasilanAyah}>
                        <SelectTrigger className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal">
                          <SelectValue placeholder="Pilih Penghasilan" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="2-3 Juta">Rp 2 Juta – Rp 3 Juta</SelectItem>
                          <SelectItem value="3-4 Juta">Rp 3 Juta – Rp 4 Juta</SelectItem>
                          <SelectItem value="4-5 Juta">Rp 4 Juta – Rp 5 Juta</SelectItem>
                          <SelectItem value="> 5 Juta">Di atas Rp 5 Juta</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* Data Ibu */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 p-5 md:p-6 rounded-xl border border-slate-100/60 bg-slate-50/30">
                    <h4 className="md:col-span-2 font-bold text-[10px] text-primary/50 uppercase tracking-widest flex items-center gap-1.5 mb-0.5">
                      Data Ibu Kandung
                    </h4>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Ibu <span className="text-destructive">*</span></Label>
                      <Input value={formData.namaIbu} onChange={e => handleInputChange("namaIbu", e.target.value)} required className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pekerjaan Ibu <span className="text-slate-300">(Opsional)</span></Label>
                      <Input value={formData.pekerjaanIbu} onChange={e => handleInputChange("pekerjaanIbu", e.target.value)} className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal" />
                    </div>
                  </div>

                  <div className="space-y-3 pt-2">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nomor HP/WhatsApp Wali (Aktif) <span className="text-destructive">*</span></Label>
                    <Input
                      value={formData.noHpWali}
                      onChange={e => handleInputChange("noHpWali", e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      required
                      className="h-10 rounded-lg bg-white border-slate-200 focus:bg-white transition-all text-sm font-normal"
                    />
                  </div>
                </div>
              )}

              <div className="mt-8 flex justify-between items-center pt-5 border-t border-slate-50">
                <button type="button" onClick={prevStep} className="text-slate-400 hover:text-primary transition-colors flex items-center gap-1.5 font-semibold uppercase text-[10px]">
                  <ChevronLeft className="w-3.5 h-3.5" /> Kembali
                </button>
                <Button type="button" onClick={nextStep} className="bg-primary px-7 h-10 rounded-lg font-bold text-[13px]">
                  Selanjutnya <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3 FOR MTs & MA: MINAT DAN KEBIASAAN */}
          {isMtsOrMa && step === 3 && (
            <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-100 shadow-lg shadow-primary/5 animate-in slide-in-from-right-8 duration-500">
              <h2 className="text-base font-bold text-primary mb-6 flex items-center gap-2.5 border-b border-primary/5 pb-3.5">
                <span className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center"><Trophy className="w-3.5 h-3.5" /></span>
                3. Minat dan Kebiasaan
              </h2>

              <div className="space-y-8">
                {/* A. Hobi */}
                <div className="p-5 md:p-6 rounded-xl border border-slate-100/80 bg-slate-50/40 space-y-4">
                  <div>
                    <h4 className="font-bold text-[11px] text-primary uppercase tracking-wider">
                      A. Hobi
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Dapat memilih lebih dari satu hobi yang diminati calon santri.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {HOBI_OPTIONS.map((hobi) => {
                      const isChecked = selectedHobi.includes(hobi);
                      return (
                        <label
                          key={hobi}
                          className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg border cursor-pointer transition-all text-sm ${isChecked
                              ? "border-primary bg-primary/5 text-primary font-semibold"
                              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                            }`}
                        >
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={(checked) => toggleHobi(hobi, !!checked)}
                            className="w-4 h-4 rounded border-primary text-primary"
                          />
                          <span>{hobi}</span>
                        </label>
                      );
                    })}
                  </div>

                  {selectedHobi.includes("Lainnya") && (
                    <div className="pt-2 space-y-1.5">
                      <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                        Hobi Lainnya <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="text"
                        value={formData.hobiLainnya}
                        onChange={e => handleInputChange("hobiLainnya", e.target.value)}
                        placeholder="Tuliskan hobi lainnya (mis. Memanah, Kaligrafi)"
                        className="h-10 rounded-lg border-slate-200 bg-white shadow-sm text-sm font-normal"
                      />
                    </div>
                  )}
                </div>

                {/* B. Prestasi yang Pernah Diraih */}
                <div className="p-5 md:p-6 rounded-xl border border-slate-100/80 bg-slate-50/40 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-[11px] text-primary uppercase tracking-wider">
                        B. Prestasi yang Pernah Diraih
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Kosongkan jika belum ada, atau klik + Tambah Prestasi untuk menambah baris.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {prestasiList.map((item, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3.5 rounded-xl border border-slate-200/80 bg-white items-end"
                      >
                        <div className="sm:col-span-7 space-y-1.5">
                          <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                            Nama Prestasi #{idx + 1}
                          </Label>
                          <Input
                            type="text"
                            value={item.namaPrestasi}
                            onChange={e => updatePrestasi(idx, "namaPrestasi", e.target.value)}
                            placeholder="Contoh: Juara 1 MTQ / Lomba Sains"
                            className="h-10 rounded-lg text-sm font-normal"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1.5">
                          <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                            Tahun
                          </Label>
                          <Input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={item.tahun}
                            onChange={e => updatePrestasi(idx, "tahun", e.target.value)}
                            placeholder="Contoh: 2025"
                            className="h-10 rounded-lg text-sm font-normal"
                          />
                        </div>
                        <div className="sm:col-span-1 flex justify-end">
                          {prestasiList.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removePrestasiRow(idx)}
                              aria-label={`Hapus prestasi ${idx + 1}`}
                              className="h-10 w-10 p-0 text-slate-400 hover:text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={addPrestasiRow}
                      className="gap-1.5 border-dashed border-primary/40 text-primary hover:bg-primary/5 font-bold text-xs h-10 rounded-lg"
                    >
                      <Plus className="w-4 h-4" /> Tambah Prestasi
                    </Button>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-between items-center pt-5 border-t border-slate-50">
                <button type="button" onClick={prevStep} className="text-slate-400 hover:text-primary transition-colors flex items-center gap-1.5 font-semibold uppercase text-[10px]">
                  <ChevronLeft className="w-3.5 h-3.5" /> Kembali
                </button>
                <Button type="button" onClick={nextStep} className="bg-primary px-7 h-10 rounded-lg font-bold text-[13px]">
                  Selanjutnya <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* BERKAS ADMINISTRASI */}
          {step === docStep && (
            <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-100 shadow-lg shadow-primary/5 animate-in slide-in-from-right-8 duration-500">
              <h2 className="text-base font-bold text-primary mb-6 flex items-center gap-2.5 border-b border-primary/5 pb-3.5">
                <span className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center"><FolderOpen className="w-3.5 h-3.5" /></span>
                {isMtsOrMa ? "4. Berkas Administrasi" : "Bagian C: Berkas Administrasi"}
              </h2>

              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                  {/* KK Upload */}
                  <div className="space-y-2">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Scan Kartu Keluarga (Opsional)</Label>
                    <div className={`relative border border-dashed rounded-lg p-3.5 transition-all ${files.fileKK ? 'border-primary bg-primary/5' : 'border-slate-200'}`}>
                      <input type="file" onChange={e => handleFileChange("fileKK", e.target.files?.[0] || null)} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*,.pdf" />
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded flex items-center justify-center ${files.fileKK ? 'bg-primary text-white' : 'bg-slate-50 text-slate-300'}`}>
                          {files.fileKK ? <CheckCircle2 className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
                        </div>
                        <div className="flex-1 overflow-hidden">
                          <p className={`font-semibold text-[11px] truncate ${files.fileKK ? 'text-primary' : 'text-slate-500'}`}>{files.fileKK ? files.fileKK.name : "Pilih File"}</p>
                          <p className="text-[9px] text-slate-500 uppercase">JPG/PNG/PDF</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Akta Upload */}
                  <div className="space-y-2">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Scan Akta Kelahiran (Opsional)</Label>
                    <div className={`relative border border-dashed rounded-lg p-3.5 transition-all ${files.fileAkta ? 'border-primary bg-primary/5' : 'border-slate-200'}`}>
                      <input type="file" onChange={e => handleFileChange("fileAkta", e.target.files?.[0] || null)} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*,.pdf" />
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded flex items-center justify-center ${files.fileAkta ? 'bg-primary text-white' : 'bg-slate-50 text-slate-300'}`}>
                          {files.fileAkta ? <CheckCircle2 className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
                        </div>
                        <div className="flex-1 overflow-hidden">
                          <p className={`font-semibold text-[11px] truncate ${files.fileAkta ? 'text-primary' : 'text-slate-500'}`}>{files.fileAkta ? files.fileAkta.name : "Pilih File"}</p>
                          <p className="text-[9px] text-slate-500 uppercase">JPG/PNG/PDF</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Ijazah Upload */}
                  <div className="space-y-2">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider"> Ijazah/SKL (Opsional)</Label>
                    <div className={`relative border border-dashed rounded-lg p-3.5 transition-all ${files.fileIjazah ? 'border-primary bg-primary/5' : 'border-slate-200'}`}>
                      <input type="file" onChange={e => handleFileChange("fileIjazah", e.target.files?.[0] || null)} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*,.pdf" />
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded flex items-center justify-center ${files.fileIjazah ? 'bg-primary text-white' : 'bg-slate-50 text-slate-300'}`}>
                          {files.fileIjazah ? <CheckCircle2 className="w-4 h-4" /> : <UploadCloud className="w-4 h-4" />}
                        </div>
                        <div className="flex-1 overflow-hidden">
                          <p className={`font-semibold text-[11px] truncate ${files.fileIjazah ? 'text-primary' : 'text-slate-500'}`}>{files.fileIjazah ? files.fileIjazah.name : "Pilih File"}</p>
                          <p className="text-[9px] text-slate-500 uppercase">JPG/PNG/PDF</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Foto Upload */}
                  <div className="space-y-2">
                    <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Pas Foto 3x4 (Opsional)</Label>
                    <div className={`relative border border-dashed rounded-lg p-3.5 transition-all ${files.fileFoto ? 'border-primary bg-primary/5' : 'border-slate-200'}`}>
                      <input type="file" onChange={e => handleFileChange("fileFoto", e.target.files?.[0] || null)} className="absolute inset-0 opacity-0 cursor-pointer z-10" accept="image/*" />
                      <div className="flex items-center gap-3">
                        <div className={`w-8 h-8 rounded flex items-center justify-center ${files.fileFoto ? 'bg-primary text-white' : 'bg-slate-50 text-slate-300'}`}>
                          {files.fileFoto ? <CheckCircle2 className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                        </div>
                        <div className="flex-1 overflow-hidden">
                          <p className={`font-semibold text-[11px] truncate ${files.fileFoto ? 'text-primary' : 'text-slate-500'}`}>{files.fileFoto ? files.fileFoto.name : "Unggah Foto"}</p>
                          <p className="text-[9px] text-slate-500 uppercase">JPG atau PNG</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex justify-between items-center pt-5 border-t border-slate-50">
                <button type="button" onClick={prevStep} className="text-slate-400 hover:text-primary transition-colors flex items-center gap-1.5 font-semibold uppercase text-[10px]">
                  <ChevronLeft className="w-3.5 h-3.5" /> Kembali
                </button>
                <Button type="button" onClick={nextStep} className="bg-primary px-7 h-10 rounded-lg font-bold text-[13px]">
                  Selanjutnya <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}

          {/* DETAIL PEMBAYARAN */}
          {step === payStep && (
            <div className="bg-white p-6 md:p-8 rounded-2xl border border-slate-100 shadow-lg shadow-primary/5 animate-in slide-in-from-right-8 duration-500">
              <h2 className="text-base font-bold text-primary mb-6 flex items-center gap-2.5 border-b border-primary/5 pb-3.5">
                <span className="w-7 h-7 rounded-lg bg-primary/5 flex items-center justify-center"><Wallet className="w-3.5 h-3.5" /></span>
                {isMtsOrMa ? "5. Detail Pembayaran" : "Bagian D: Detail Pembayaran"}
              </h2>

              <div className="bg-slate-50 p-5 rounded-xl border border-slate-100 mb-6 overflow-hidden relative">
                <div className="absolute top-0 right-0 p-5 opacity-[0.03]">
                  <CreditCard className="w-20 h-20" />
                </div>
                <div className="flex items-center gap-1.5 text-gold font-bold text-[9px] uppercase tracking-widest mb-2">
                  <AlertCircle className="w-3 h-3" /> Rekening Pembayaran PSB
                </div>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3">
                  <div className="space-y-1">
                    <p className="text-sm md:text-base font-bold text-primary tracking-tight whitespace-pre-line">
                      {rekening}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-400">
                      Silakan transfer sesuai nominal yang ditentukan.
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 px-3.5 py-2 rounded-xl text-primary font-black text-sm shadow-sm whitespace-nowrap">
                    Rp {(Number(biaya.toString().replace(/\D/g, "")) || 200000).toLocaleString("id-ID")}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Nama Rek. Pengirim <span className="text-destructive">*</span></Label>
                  <Input value={formData.namaPengirim} onChange={e => handleInputChange("namaPengirim", e.target.value)} placeholder="Nama yang tertera di bukti" required className="h-10 rounded-lg text-sm font-normal" />
                </div>

                <div className="space-y-3">
                  <Label className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Bukti Transfer (Screenshot/Foto) <span className="text-destructive">*</span></Label>
                  <div className={`relative border border-dashed rounded-xl p-6 transition-all flex flex-col items-center justify-center text-center ${receiptCheck.status === "rejected" || receiptCheck.status === "rate_limited"
                      ? "border-destructive bg-destructive/5"
                      : files.fileBukti
                        ? "border-primary bg-primary/5"
                        : "border-slate-100"
                    }`}>
                    <input
                      type="file"
                      onChange={e => {
                        const selected = e.target.files?.[0] || null;
                        e.target.value = "";
                        handleFileChange("fileBukti", selected);
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer z-10"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                    />

                    {receiptCheck.status === "checking" ? (
                      <>
                        <Loader2 className="w-7 h-7 text-primary animate-spin mb-1.5" />
                        <p className="font-semibold text-primary text-[11px]">Memeriksa Bukti Transfer...</p>
                        <p className="text-[9px] text-slate-400 mt-0.5">Membaca teks struk dengan OCR</p>
                      </>
                    ) : files.fileBukti ? (
                      <>
                        <CheckCircle2 className="w-7 h-7 text-primary mb-1.5" />
                        <p className="font-semibold text-primary text-[11px] truncate max-w-45">{files.fileBukti.name}</p>
                        <button type="button" className="text-[9px] text-slate-400 underline mt-0.5">Ganti File</button>
                      </>
                    ) : (
                      <>
                        <div className="w-10 h-10 bg-slate-50 text-slate-200 rounded-full flex items-center justify-center mb-2.5">
                          <UploadCloud className="w-5 h-5" />
                        </div>
                        <p className="font-semibold text-slate-500 text-[11px]">Unggah Bukti Transfer</p>
                        <p className="text-[8.5px] text-slate-500 mt-0.5 uppercase tracking-wide">MAX 5MB (JPG/PNG/WEBP)</p>
                      </>
                    )}
                  </div>

                  {receiptCheck.status === "checking" && (
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 text-xs flex items-center gap-2.5">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0 text-primary" />
                      <span>{receiptCheck.message}</span>
                    </div>
                  )}

                  {receiptCheck.status === "matched" && (
                    <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        Cocok (OCR)
                      </p>
                      <p className="leading-relaxed">{receiptCheck.message}</p>
                      {(receiptCheck.bank || receiptCheck.nominal) && (
                        <p className="text-[11px] font-semibold text-emerald-700 pt-0.5">
                          {receiptCheck.bank ? `Bank: ${receiptCheck.bank}` : ""}
                          {receiptCheck.bank && receiptCheck.nominal ? " • " : ""}
                          {receiptCheck.nominal
                            ? `Nominal: Rp ${Number(receiptCheck.nominal).toLocaleString("id-ID")}`
                            : ""}
                        </p>
                      )}
                    </div>
                  )}

                  {receiptCheck.status === "review" && (
                    <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        Perlu Cek Manual (Tetap Bisa Daftar)
                      </p>
                      <p className="leading-relaxed">{receiptCheck.message}</p>
                    </div>
                  )}

                  {receiptCheck.status === "rejected" && (
                    <div className="p-3.5 rounded-xl border border-destructive/30 bg-destructive/10 text-destructive text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        Bukti Transfer Ditolak
                      </p>
                      <p className="leading-relaxed">{receiptCheck.message}</p>
                    </div>
                  )}

                  {receiptCheck.status === "rate_limited" && (
                    <div className="p-3.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        Batas Pengecekan Tercapai
                      </p>
                      <p className="leading-relaxed">{receiptCheck.message}</p>
                    </div>
                  )}

                  {receiptCheck.status === "pending" && receiptCheck.message && (
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-slate-400" />
                      <span>{receiptCheck.message}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-slate-50/50 p-5 rounded-xl border border-slate-100 text-left mb-6 mt-8">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="pernyataan"
                    checked={formData.pernyataanCorrect}
                    onCheckedChange={(checked) => handleInputChange("pernyataanCorrect", !!checked)}
                    className="mt-0.5 w-5 h-5 rounded border-primary text-primary"
                  />
                  <Label htmlFor="pernyataan" className="block text-[12px] text-slate-600 leading-relaxed cursor-pointer font-normal">
                    Saya menyatakan bahwa seluruh data yang diisi adalah <strong className="font-semibold text-slate-800">benar dan valid</strong>
                  </Label>
                </div>
              </div>

              {formError && (
                <div className="mb-6 p-4 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive text-sm font-semibold animate-in zoom-in-95">
                  {formError}
                </div>
              )}

              <div className="flex flex-col md:flex-row justify-between items-center gap-4 pt-5 border-t border-slate-50">
                <div className="flex items-center gap-4 w-full md:w-auto justify-center md:justify-start">
                  <button type="button" onClick={prevStep} className="text-slate-400 hover:text-primary transition-colors flex items-center gap-1.5 font-semibold uppercase text-[10px]">
                    <ChevronLeft className="w-3.5 h-3.5" /> Kembali
                  </button>
                  <span className="text-slate-300">|</span>
                  <button type="button" onClick={resetForm} className="text-destructive/80 hover:text-destructive transition-colors font-semibold uppercase text-[10px]">
                    Kosongkan
                  </button>
                </div>
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={
                    isSubmitting ||
                    receiptCheck.status === "checking" ||
                    receiptCheck.status === "rejected" ||
                    receiptCheck.status === "rate_limited" ||
                    !formData.pernyataanCorrect ||
                    !formData.namaPengirim.trim() ||
                    !files.fileBukti
                  }
                  className="w-full md:w-auto px-10 bg-primary hover:bg-[#133d24] text-white font-bold h-12 rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                >
                  {receiptCheck.status === "checking"
                    ? "Memeriksa Bukti..."
                    : isSubmitting
                      ? "Mengirim..."
                      : <>Daftar Sekarang <CheckCircle2 className="w-4 h-4 ml-1" /></>}
                </Button>
              </div>
            </div>
          )}

        </form>
      </div>
    </div>
  );
}
