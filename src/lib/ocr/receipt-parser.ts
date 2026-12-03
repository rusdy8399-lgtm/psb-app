export const DEFAULT_EXPECTED_ACCOUNT = "0573010001017300";
export const DEFAULT_EXPECTED_AMOUNT = "200000";

export type OcrStatus = "matched" | "review" | "failed" | "pending";

export interface ParsedReceiptResult {
  rawText: string;
  bank: string | null;
  nominal: string | null;
  tanggal: string | null;
  pengirim: string | null;
  isSuccessStatus: boolean;
  recipientMatched: boolean;
  amountMatched: boolean;
  hasTransferIndicator: boolean;
  isTransferReceipt: boolean;
  rejectionReason: string | null;
  ocrStatus: OcrStatus;
}

const BANK_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: "BRI / BRImo", regex: /\b(BRIMO|BANK\s+BRI|BANK\s+RAKYAT\s+INDONESIA|BRI)\b/i },
  { name: "BCA / myBCA", regex: /\b(MYBCA|BCA\s+MOBILE|BANK\s+BCA|BANK\s+CENTRAL\s+ASIA|BCA)\b/i },
  { name: "Mandiri / Livin'", regex: /\b(LIVIN|BANK\s+MANDIRI|MANDIRI)\b/i },
  { name: "BNI / wondr", regex: /\b(WONDR|BNI\s+MOBILE|BANK\s+BNI|BNI)\b/i },
  { name: "BSI", regex: /\b(BSI\s+MOBILE|BANK\s+SYARIAH\s+INDONESIA|BSI)\b/i },
  { name: "BPD Bali", regex: /\b(BPD\s+BALI|BANK\s+BPD\s+BALI)\b/i },
  { name: "BTN", regex: /\b(BTN\s+MOBILE|BANK\s+BTN|BTN)\b/i },
  { name: "CIMB Niaga", regex: /\b(OCTO\s+MOBILE|CIMB\s+NIAGA|CIMB)\b/i },
  { name: "Danamon", regex: /\b(BANK\s+DANAMON|DANAMON)\b/i },
  { name: "Permata", regex: /\b(PERMATA\s*MOBILE|BANK\s+PERMATA|PERMATA)\b/i },
  { name: "SeaBank", regex: /\bSEABANK\b/i },
  { name: "Bank Jago", regex: /\b(BANK\s+JAGO|JAGO)\b/i },
  { name: "DANA", regex: /\bDANA\b/i },
  { name: "OVO", regex: /\bOVO\b/i },
  { name: "GoPay", regex: /\bGOPAY\b/i },
  { name: "ShopeePay", regex: /\bSHOPEEPAY\b/i },
  { name: "LinkAja", regex: /\bLINKAJA\b/i },
  { name: "QRIS", regex: /\bQRIS\b/i },
];

const TRANSFER_INDICATOR_REGEX =
  /\b(TRANSFER|M-TRANSFER|BI-?FAST|TRANSAKSI|NOMINAL|JUMLAH\s+TRANSFER|TOTAL\s+TRANSAKSI|TOTAL\s+BAYAR|TOTAL\s+TRANSFER|REKENING\s+TUJUAN|TUJUAN\s+TRANSFER|NO\.?\s*REF|REFERENSI|RESI|STRUK|ATM|SUMBER\s+DANA|BIAYA\s+ADMIN|PENERIMA|BUKTI\s+TRANSFER|BUKTI\s+BAYAR|BUKTI\s+PEMBAYARAN|PEMBAYARAN\s+BERHASIL|STATUS\s+PEMBAYARAN|E-RECEIPT)\b/i;

const INDONESIAN_MONTHS =
  "Jan(?:uari)?|Feb(?:ruari)?|Mar(?:et)?|Apr(?:il)?|Mei|May|Jun(?:i)?|Jul(?:i)?|Agu(?:stus)?|Aug(?:ust)?|Sep(?:tember)?|Okt(?:ober)?|Oct(?:ober)?|Nov(?:ember)?|Des(?:ember)?|Dec(?:ember)?";

function parseAmountToken(rawAmount: string): number | null {
  let cleaned = rawAmount.trim();
  // Strip trailing decimal cents like ,00 or .00
  cleaned = cleaned.replace(/[,.]\d{2}$/, "");
  const digits = cleaned.replace(/\D/g, "");
  if (!digits) return null;
  const num = Number(digits);
  return Number.isFinite(num) && num >= 1000 ? num : null;
}

function extractNominal(rawText: string, expectedDigits?: string | null): string | null {
  const candidates: Array<{ amount: number; priority: number }> = [];

  // 1. Amounts near transfer labels (highest priority)
  const labeledRegex =
    /(?:Total\s+Transaksi|Total\s+Bayar|Total\s+Transfer|Total|Nominal\s+Transfer|Nominal|Jumlah\s+Transfer|Jumlah|Nilai\s+Transfer|Nilai\s+Transaksi|Amount|Tagihan)\s*[:\-]?\s*(?:Rp\.?|IDR)?\s*([\d.,]+)/gi;
  for (const match of rawText.matchAll(labeledRegex)) {
    const val = parseAmountToken(match[1]);
    if (val !== null) {
      candidates.push({ amount: val, priority: 3 });
    }
  }

  // 2. Explicit Rp / IDR amounts
  const currencyRegex = /(?:Rp\.?|IDR)\s*([\d]{1,3}(?:[.,]\d{3})+(?:[,.]\d{2})?|\d{5,9})/gi;
  for (const match of rawText.matchAll(currencyRegex)) {
    const val = parseAmountToken(match[1]);
    if (val !== null) {
      candidates.push({ amount: val, priority: 2 });
    }
  }

  if (candidates.length === 0) return null;

  // Prefer exact match with expected registration fee if present
  const expectedNum = expectedDigits ? Number(expectedDigits) : 0;
  if (expectedNum >= 1000) {
    const exact = candidates.find((c) => c.amount === expectedNum);
    if (exact) return String(exact.amount);
  }

  // Filter out common small bank admin fees when larger transfer amounts exist
  const adminFees = new Set([2500, 6500, 7500]);
  const nonAdmin = candidates.filter((c) => !adminFees.has(c.amount) || c.amount >= 50000);
  const pool = nonAdmin.length > 0 ? nonAdmin : candidates;

  // Sort by priority desc, then amount desc
  pool.sort((a, b) => b.priority - a.priority || b.amount - a.amount);
  return String(pool[0].amount);
}

function extractDate(rawText: string): string | null {
  const textDateRegex = new RegExp(
    `\\b(\\d{1,2}\\s+(?:${INDONESIAN_MONTHS})\\s+20\\d{2})(?:\\s*,?\\s*\\d{1,2}[:.]\\d{2}(?:[:.]\\d{2})?)?`,
    "i"
  );
  const textMatch = rawText.match(textDateRegex);
  if (textMatch) return textMatch[1].trim();

  const numericDateRegex = /\b(\d{1,2}[\/-]\d{1,2}[\/-]20\d{2}|20\d{2}[\/-]\d{1,2}[\/-]\d{1,2})\b/;
  const numericMatch = rawText.match(numericDateRegex);
  if (numericMatch) return numericMatch[1].trim();

  return null;
}

function extractSender(rawText: string): string | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const inlineMatch = line.match(
      /^(?:Nama\s+Pengirim|Pengirim|Sumber\s+Dana|Sumber\s+Akun|Rekening\s+Asal|Asal\s+Dana|Dari\s+Rekening|Dari)\s*[:\-]\s*(.+)$/i
    );
    if (inlineMatch && inlineMatch[1]) {
      const candidate = inlineMatch[1].trim();
      if (candidate.length >= 3 && !/^\d+$/.test(candidate)) {
        return candidate.slice(0, 80);
      }
    }

    if (/^(?:Sumber\s+Dana|Sumber\s+Akun|Rekening\s+Asal|Asal\s+Dana|Pengirim|Dari)$/i.test(line) && lines[i + 1]) {
      const nextLine = lines[i + 1].trim();
      if (
        nextLine.length >= 3 &&
        !/^(?:Tujuan|Penerima|Nominal|Total|Tanggal|No\.?\s*Ref)/i.test(nextLine) &&
        !/^[\d\s*.-]+$/.test(nextLine)
      ) {
        return nextLine.slice(0, 80);
      }
    }
  }

  return null;
}

function detectBank(rawText: string): string | null {
  for (const entry of BANK_PATTERNS) {
    if (entry.regex.test(rawText)) {
      return entry.name;
    }
  }
  return null;
}

function checkRecipientMatch(rawText: string, expectedAccount?: string | null): boolean {
  if (/BALI\s*BINA\s*INSANI|BINA\s*INSANI|PSB\s*BALI/i.test(rawText)) {
    return true;
  }

  const accountMatch = expectedAccount?.match(/(?:\d[\s.-]?){8,20}/);
  const fullDigits = accountMatch
    ? accountMatch[0].replace(/\D/g, "")
    : DEFAULT_EXPECTED_ACCOUNT;
  const last4 = fullDigits.slice(-4) || "7300";

  const compactText = rawText.replace(/[\s.-]/g, "");
  if (compactText.includes(fullDigits)) {
    return true;
  }

  const maskedOrSuffixedRegex = new RegExp(
    `(?:[*xX•·._-]{2,}|[\\d\\s.-]{4,}|(?:no\\.?\\s*)?rek(?:ening)?\\.?\\s*[:\\-]?\\s*|tujuan\\s*[:\\-]?\\s*)\\s*${last4}(?!\\d)`,
    "i"
  );
  if (maskedOrSuffixedRegex.test(rawText)) {
    return true;
  }

  return false;
}

export function parseTransferReceipt(
  rawText: string,
  options?: {
    expectedAccount?: string | null;
    expectedAmount?: string | null;
  }
): ParsedReceiptResult {
  const normalizedText = rawText.trim();
  if (!normalizedText || normalizedText.length < 10) {
    return {
      rawText: normalizedText,
      bank: null,
      nominal: null,
      tanggal: null,
      pengirim: null,
      isSuccessStatus: false,
      recipientMatched: false,
      amountMatched: false,
      hasTransferIndicator: false,
      isTransferReceipt: false,
      rejectionReason:
        "Gambar kosong atau teks transaksi tidak terbaca. Harap unggah screenshot m-banking atau foto struk ATM yang jelas.",
      ocrStatus: "failed",
    };
  }

  const expectedDigits = (options?.expectedAmount || DEFAULT_EXPECTED_AMOUNT).replace(/\D/g, "");

  const bank = detectBank(normalizedText);
  const nominal = extractNominal(normalizedText, expectedDigits);
  const tanggal = extractDate(normalizedText);
  const pengirim = extractSender(normalizedText);
  const hasTransferIndicator = TRANSFER_INDICATOR_REGEX.test(normalizedText);
  const hasFailureOrPendingStatus =
    /\b(GAGAL|FAILED|DIBATALKAN|CANCELLED|CANCELED|EXPIRED|KADALUARSA|PENDING|MENUNGGU|BELUM\s+DIBAYAR|DITOLAK|REJECTED)\b/i.test(
      normalizedText
    );
  const hasSuccessKeyword =
    /\b(BERHASIL|SUKSES|SUCCESS|SUCCESSFUL|TERKIRIM|TRANSAKSI\s+BERHASIL|TRANSFER\s+BERHASIL|PEMBAYARAN\s+BERHASIL|SELESAI|COMPLETED|LUNAS|PAID)\b/i.test(
      normalizedText
    );
  const hasValidReceiptStatement =
    /\b(RESI\s+INI\s+MERUPAKAN\s+BUKTI|BUKTI\s+TRANSAKSI\s+YANG\s+SAH|BUKTI\s+PEMBAYARAN\s+YANG\s+SAH|STRUK\s+INI\s+MERUPAKAN\s+BUKTI|VALID\s+PROOF\s+OF\s+(?:TRANSACTION|PAYMENT))\b/i.test(
      normalizedText
    );
  const isSuccessStatus =
    !hasFailureOrPendingStatus && (hasSuccessKeyword || hasValidReceiptStatement);
  const recipientMatched = checkRecipientMatch(normalizedText, options?.expectedAccount);
  const amountMatched = Boolean(
    expectedDigits && nominal && Number(nominal) === Number(expectedDigits)
  );

  const signalCount = [
    bank !== null,
    hasTransferIndicator,
    isSuccessStatus,
    nominal !== null,
    recipientMatched,
  ].filter(Boolean).length;

  const isTransferReceipt =
    (bank !== null || hasTransferIndicator) && signalCount >= 2;

  if (!isTransferReceipt) {
    return {
      rawText: normalizedText,
      bank,
      nominal,
      tanggal,
      pengirim,
      isSuccessStatus,
      recipientMatched,
      amountMatched,
      hasTransferIndicator,
      isTransferReceipt: false,
      rejectionReason:
        "Gambar yang diunggah bukan bukti transfer yang valid. Harap unggah screenshot m-banking (BRImo, Livin', BCA, BSI, dll.) atau foto struk ATM.",
      ocrStatus: "failed",
    };
  }

  const ocrStatus: OcrStatus =
    recipientMatched && amountMatched && isSuccessStatus ? "matched" : "review";

  return {
    rawText: normalizedText,
    bank,
    nominal,
    tanggal,
    pengirim,
    isSuccessStatus,
    recipientMatched,
    amountMatched,
    hasTransferIndicator,
    isTransferReceipt: true,
    rejectionReason: null,
    ocrStatus,
  };
}

