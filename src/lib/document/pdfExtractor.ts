import { extractText, getDocumentProxy } from "unpdf";
import { hasPdfMagicSignature } from "@/lib/document/pdfValidator";

export interface ExtractedPdfPage {
  pageNumber: number; // 1-indexed
  text: string;
  charCount: number;
}

export interface ExtractedPdfDocument {
  totalPages: number;
  pages: ExtractedPdfPage[];
  fullText: string;
  hasText: boolean;
}

export class PdfStructureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfStructureError";
  }
}

export class PdfEncryptedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfEncryptedError";
  }
}

export class PdfNoTextError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfNoTextError";
  }
}

function toUint8Array(
  inputBuffer: Buffer | Uint8Array | ArrayBuffer
): Uint8Array {
  if (!inputBuffer) {
    throw new PdfStructureError("No PDF buffer was provided.");
  }

  let uint8Array: Uint8Array;
  if (Buffer.isBuffer(inputBuffer)) {
    uint8Array = new Uint8Array(
      inputBuffer.buffer.slice(
        inputBuffer.byteOffset,
        inputBuffer.byteOffset + inputBuffer.byteLength
      )
    );
  } else if (inputBuffer instanceof Uint8Array) {
    uint8Array = new Uint8Array(
      inputBuffer.buffer.slice(
        inputBuffer.byteOffset,
        inputBuffer.byteOffset + inputBuffer.byteLength
      )
    );
  } else {
    uint8Array = new Uint8Array(inputBuffer);
  }

  if (uint8Array.byteLength === 0) {
    throw new PdfStructureError("The uploaded PDF file is empty (0 bytes).");
  }

  return uint8Array;
}

function classifyPdfParseError(err: unknown): Error {
  if (
    err instanceof PdfStructureError ||
    err instanceof PdfEncryptedError ||
    err instanceof PdfNoTextError
  ) {
    return err;
  }

  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : "PDF parsing failed";
  const lower = message.toLowerCase();

  if (
    name === "PasswordException" ||
    lower.includes("password") ||
    lower.includes("encrypted")
  ) {
    return new PdfEncryptedError(
      "This PDF is password-protected or encrypted. Please upload an unlocked PDF document."
    );
  }

  if (
    name === "InvalidPDFException" ||
    lower.includes("invalid pdf") ||
    lower.includes("pdf structure") ||
    lower.includes("corrupt") ||
    lower.includes("formaterror") ||
    lower.includes("unexpected end")
  ) {
    return new PdfStructureError(
      "The uploaded file appears to be corrupted or does not have a valid PDF structure."
    );
  }

  return new Error(`Failed to parse PDF document: ${message}`);
}

/**
 * Verifies that an uploaded PDF buffer has a valid "%PDF-" signature and
 * a readable, non-corrupted PDF document structure without requiring OCR.
 */
export async function verifyPdfStructure(
  inputBuffer: Buffer | Uint8Array | ArrayBuffer
): Promise<{ totalPages: number }> {
  const uint8Array = toUint8Array(inputBuffer);

  if (!hasPdfMagicSignature(uint8Array)) {
    throw new PdfStructureError(
      "Invalid PDF file. The file header does not match a valid PDF signature (%PDF-)."
    );
  }

  let docProxy: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    docProxy = await getDocumentProxy(uint8Array);
    const totalPages = docProxy.numPages || 0;
    if (totalPages < 1) {
      throw new PdfStructureError("The uploaded PDF contains zero readable pages.");
    }
    return { totalPages };
  } catch (err: unknown) {
    throw classifyPdfParseError(err);
  } finally {
    const maybeDestroyable = docProxy as {
      destroy?: () => Promise<void> | void;
    } | null;
    if (maybeDestroyable && typeof maybeDestroyable.destroy === "function") {
      try {
        await maybeDestroyable.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

/**
 * Extracts structured text page-by-page from a PDF buffer using unpdf.
 * Preserves page boundaries and numbers for accurate clause citations.
 * Operates purely in server-side memory without saving files to disk.
 */
export async function extractPdfText(
  inputBuffer: Buffer | Uint8Array | ArrayBuffer
): Promise<ExtractedPdfDocument> {
  const uint8Array = toUint8Array(inputBuffer);

  if (!hasPdfMagicSignature(uint8Array)) {
    throw new PdfStructureError(
      "Invalid PDF file. The file header does not match a valid PDF signature (%PDF-)."
    );
  }

  try {
    const result = await extractText(uint8Array, { mergePages: false });
    const rawPages: string[] = Array.isArray(result.text)
      ? result.text
      : [result.text];

    const pages: ExtractedPdfPage[] = rawPages.map((pageText, idx) => {
      const cleaned = (pageText || "")
        .replace(/\r\n/g, "\n")
        .replace(/[ \t]+/g, " ")
        .trim();

      return {
        pageNumber: idx + 1,
        text: cleaned,
        charCount: cleaned.length,
      };
    });

    const fullText = pages
      .map((p) => `=== Page ${p.pageNumber} ===\n${p.text}`)
      .join("\n\n");

    const totalChars = pages.reduce((acc, p) => acc + p.charCount, 0);
    const hasText = totalChars > 20;

    if (!hasText) {
      throw new PdfNoTextError(
        "This PDF appears to be scanned or image-based and does not contain enough machine-readable text for analysis."
      );
    }

    return {
      totalPages: result.totalPages || pages.length,
      pages,
      fullText,
      hasText: true,
    };
  } catch (err: unknown) {
    const classified = classifyPdfParseError(err);
    console.error("[TenderMatch PDF Extractor] Extraction failure:", classified.message);
    throw classified;
  }
}
