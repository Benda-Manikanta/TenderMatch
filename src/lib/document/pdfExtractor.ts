import { extractText } from "unpdf";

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

/**
 * Extracts structured text page-by-page from a PDF buffer using unpdf.
 * Preserves page boundaries and numbers for accurate clause citations.
 * Operates purely in server-side memory without saving files to disk.
 */
export async function extractPdfText(
  inputBuffer: Buffer | Uint8Array | ArrayBuffer
): Promise<ExtractedPdfDocument> {
  if (!inputBuffer) {
    throw new Error("No PDF buffer was provided for text extraction.");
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
    throw new Error("The uploaded PDF file is empty (0 bytes).");
  }

  try {
    const result = await extractText(uint8Array, { mergePages: false });
    const rawPages: string[] = Array.isArray(result.text) ? result.text : [result.text];

    const pages: ExtractedPdfPage[] = rawPages.map((pageText, idx) => {
      // Clean up excess formatting while preserving paragraphs and line structures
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
    const hasText = totalChars > 20; // Needs meaningful text

    if (!hasText) {
      throw new Error(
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
    if (
      err instanceof Error &&
      (err.message.includes("scanned or image-based") ||
        err.message.includes("empty"))
    ) {
      throw err;
    }
    const message = err instanceof Error ? err.message : "PDF extraction failed";
    console.error("[TenderMatch PDF Extractor] Extraction failure:", message);
    throw new Error(`Failed to parse PDF document: ${message}`);
  }
}
