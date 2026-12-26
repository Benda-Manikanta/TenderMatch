export const MAX_PDF_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB limit
export const MAX_PDF_FILE_SIZE_MB = 20;

export type PdfValidationErrorCode =
  | "MISSING_FILE"
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE_TYPE"
  | "INVALID_PDF_SIGNATURE"
  | "CORRUPTED_PDF"
  | "PDF_READ_ERROR";

export interface PdfValidationResult {
  valid: boolean;
  code?: PdfValidationErrorCode;
  status?: number;
  error?: string;
}

const PDF_SIGNATURE_BYTES = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // "%PDF-"
const ALLOWED_PDF_MIME_TYPES = new Set([
  "application/pdf",
  "application/x-pdf",
  "application/acrobat",
  "applications/vnd.pdf",
  "text/pdf",
  "text/x-pdf",
]);

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.min(
    sizes.length - 1,
    Math.floor(Math.log(bytes) / Math.log(k))
  );
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

/**
 * Checks whether the byte buffer starts with a valid PDF header ("%PDF-<digit>"),
 * allowing an optional UTF-8 BOM and leading ASCII whitespace within the first 1024 bytes.
 */
export function hasPdfMagicSignature(bytes: Uint8Array): boolean {
  if (!bytes || bytes.byteLength < 6) {
    return false;
  }

  const scanLimit = Math.min(bytes.byteLength, 1024);
  let offset = 0;

  // Skip optional UTF-8 BOM (EF BB BF)
  if (
    scanLimit >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    offset = 3;
  }

  // Skip only ASCII whitespace before the PDF header
  while (offset < scanLimit) {
    const b = bytes[offset];
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
      offset++;
      continue;
    }
    break;
  }

  if (offset + PDF_SIGNATURE_BYTES.length + 1 > bytes.byteLength) {
    return false;
  }

  for (let i = 0; i < PDF_SIGNATURE_BYTES.length; i++) {
    if (bytes[offset + i] !== PDF_SIGNATURE_BYTES[i]) {
      return false;
    }
  }

  // Require a version digit after "%PDF-" (e.g., %PDF-1.4, %PDF-2.0)
  const versionDigit = bytes[offset + PDF_SIGNATURE_BYTES.length];
  return versionDigit >= 0x30 && versionDigit <= 0x39;
}

/**
 * Validates file size, filename extension, and MIME type metadata.
 */
export function validatePdfMetadata(meta: {
  name?: string;
  mimeType?: string;
  size: number;
}): PdfValidationResult {
  const { name = "", mimeType = "", size } = meta;

  if (!Number.isFinite(size) || size <= 0) {
    return {
      valid: false,
      code: "EMPTY_FILE",
      status: 400,
      error: "The selected file is empty (0 bytes). Please upload a valid PDF document.",
    };
  }

  if (size > MAX_PDF_FILE_SIZE_BYTES) {
    return {
      valid: false,
      code: "FILE_TOO_LARGE",
      status: 413,
      error: `File exceeds the ${MAX_PDF_FILE_SIZE_MB} MB size limit (received: ${formatFileSize(
        size
      )}).`,
    };
  }

  const trimmedName = name.trim().toLowerCase();
  const hasExtension = /\.[a-z0-9]{1,10}$/i.test(trimmedName);
  const isPdfExtension = trimmedName.endsWith(".pdf");

  if (hasExtension && !isPdfExtension) {
    return {
      valid: false,
      code: "UNSUPPORTED_FILE_TYPE",
      status: 415,
      error: "Unsupported file format. Please upload an official PDF (.pdf) document.",
    };
  }

  const normalizedMime = mimeType.split(";")[0].trim().toLowerCase();
  if (normalizedMime) {
    const isAllowedMime =
      ALLOWED_PDF_MIME_TYPES.has(normalizedMime) ||
      (normalizedMime === "application/octet-stream" && isPdfExtension);

    if (!isAllowedMime) {
      return {
        valid: false,
        code: "UNSUPPORTED_FILE_TYPE",
        status: 415,
        error: "Unsupported file format. Only official PDF documents are accepted.",
      };
    }
  }

  return { valid: true };
}

/**
 * Validates metadata and actual "%PDF-" byte signature of an in-memory PDF buffer.
 */
export function validatePdfBuffer(
  bytes: Uint8Array,
  meta?: { name?: string; mimeType?: string; reportedSize?: number }
): PdfValidationResult {
  if (!bytes || bytes.byteLength === 0) {
    return {
      valid: false,
      code: "EMPTY_FILE",
      status: 400,
      error: "The uploaded PDF file is empty (0 bytes).",
    };
  }

  const effectiveSize =
    typeof meta?.reportedSize === "number" && meta.reportedSize > bytes.byteLength
      ? meta.reportedSize
      : bytes.byteLength;

  const metaResult = validatePdfMetadata({
    name: meta?.name,
    mimeType: meta?.mimeType,
    size: effectiveSize,
  });
  if (!metaResult.valid) {
    return metaResult;
  }

  if (!hasPdfMagicSignature(bytes)) {
    return {
      valid: false,
      code: "INVALID_PDF_SIGNATURE",
      status: 400,
      error:
        "Invalid PDF file. The file header does not match a valid PDF signature (%PDF-) and may be renamed or corrupted.",
    };
  }

  return { valid: true };
}

/**
 * Client-side validator checking size, extension/MIME, and the first 1 KB for "%PDF-".
 */
export async function validatePdfFileClient(
  file: File
): Promise<PdfValidationResult> {
  const metaResult = validatePdfMetadata({
    name: file.name,
    mimeType: file.type,
    size: file.size,
  });
  if (!metaResult.valid) {
    return metaResult;
  }

  try {
    const headerBuffer = await file.slice(0, 1024).arrayBuffer();
    const headerBytes = new Uint8Array(headerBuffer);
    if (!hasPdfMagicSignature(headerBytes)) {
      return {
        valid: false,
        code: "INVALID_PDF_SIGNATURE",
        status: 400,
        error:
          "This file does not appear to be a valid PDF (%PDF- signature missing). Renamed or corrupted files cannot be analyzed.",
      };
    }
    return { valid: true };
  } catch {
    return {
      valid: false,
      code: "PDF_READ_ERROR",
      status: 400,
      error: "Unable to read the selected file. Please check file permissions and try again.",
    };
  }
}
