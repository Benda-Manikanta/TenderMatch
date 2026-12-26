import { NextRequest, NextResponse } from "next/server";
import { runDocumentAnalysis, DocumentAnalysisValidationError } from "@/lib/ai/service";
import { getActiveProviderInfo } from "@/lib/ai/provider";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { CompanyProfile } from "@/types";
import {
  formatFileSize,
  MAX_PDF_FILE_SIZE_BYTES,
  validatePdfBuffer,
  validatePdfMetadata,
} from "@/lib/document/pdfValidator";
import {
  PdfEncryptedError,
  PdfNoTextError,
  PdfStructureError,
  verifyPdfStructure,
} from "@/lib/document/pdfExtractor";

interface SanitizedApiError {
  status: number;
  code: string;
  error: string;
}

/**
 * Maps internal runtime, PDF, and AI provider errors into safe, user-facing
 * HTTP responses without exposing secrets, env var names, or stack traces.
 */
function sanitizeAnalysisError(err: unknown): SanitizedApiError {
  if (err instanceof PdfStructureError) {
    return {
      status: 400,
      code: "CORRUPTED_PDF",
      error: err.message,
    };
  }

  if (err instanceof PdfEncryptedError) {
    return {
      status: 422,
      code: "PDF_ENCRYPTED",
      error: err.message,
    };
  }

  if (err instanceof PdfNoTextError) {
    return {
      status: 422,
      code: "PDF_TEXT_EXTRACTION_FAILED",
      error: err.message,
    };
  }

  if (err instanceof DocumentAnalysisValidationError) {
    return {
      status: 502,
      code: "AI_OUTPUT_INVALID",
      error:
        "The document analysis service returned an incomplete structure. Please try again.",
    };
  }

  const rawMsg = err instanceof Error ? err.message : "";
  const lower = rawMsg.toLowerCase();

  if (
    lower.includes("ai_api_key") ||
    lower.includes("openai_api_key") ||
    lower.includes("authentication failed") ||
    lower.includes("not configured for this environment")
  ) {
    return {
      status: 503,
      code: "AI_SERVICE_UNAVAILABLE",
      error:
        "Live AI document analysis is temporarily unavailable due to server configuration. Please try again later.",
    };
  }

  if (lower.includes("rate limit") || lower.includes("quota exceeded")) {
    return {
      status: 429,
      code: "AI_RATE_LIMITED",
      error:
        "The document analysis service is temporarily busy. Please try again in a moment.",
    };
  }

  if (lower.includes("timed out")) {
    return {
      status: 504,
      code: "AI_TIMEOUT",
      error:
        "Document analysis timed out before completing. Please try again or upload a smaller PDF.",
    };
  }

  if (
    lower.includes("ai provider") ||
    lower.includes("ai extraction") ||
    lower.includes("unexpected token") ||
    lower.includes("json")
  ) {
    return {
      status: 502,
      code: "AI_PROCESSING_FAILED",
      error:
        "Document analysis could not be completed by the AI processor. Please try again.",
    };
  }

  if (lower.includes("scanned or image-based") || lower.includes("failed to parse pdf")) {
    return {
      status: 422,
      code: "PDF_EXTRACTION_FAILED",
      error:
        "Unable to extract readable text from this PDF. Ensure the document is not corrupted or image-only.",
    };
  }

  return {
    status: 500,
    code: "INTERNAL_ERROR",
    error: "An unexpected error occurred while analyzing the PDF. Please try again.",
  };
}

function parseOptionalProfile(
  rawProfile: FormDataEntryValue | null
): { ok: true; profile: CompanyProfile | null } | { ok: false; error: string } {
  if (rawProfile === null) {
    return { ok: true, profile: null };
  }

  if (typeof rawProfile !== "string") {
    return { ok: false, error: "Invalid companyProfile field format." };
  }

  const trimmed = rawProfile.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return { ok: true, profile: null };
  }

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (parsed === null) {
      return { ok: true, profile: null };
    }
    if (typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        error: "Invalid companyProfile payload: expected a JSON object.",
      };
    }
    return { ok: true, profile: parsed as CompanyProfile };
  } catch {
    return { ok: false, error: "Invalid JSON format for companyProfile." };
  }
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Content-Type must be multipart/form-data", code: "BAD_REQUEST" },
        { status: 400 }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        {
          error: "Invalid or malformed upload payload. Please select a valid PDF and try again.",
          code: "MALFORMED_FORM_DATA",
        },
        { status: 400 }
      );
    }

    const fileEntry = formData.get("file");
    const tenderIdEntry = formData.get("tenderId");
    const profileEntry = formData.get("companyProfile");
    const metadataEntry = formData.get("metadata");

    // 1. Validate tenderId
    if (typeof tenderIdEntry !== "string" || !tenderIdEntry.trim()) {
      return NextResponse.json(
        { error: "Missing required parameter: tenderId", code: "MISSING_TENDER_ID" },
        { status: 400 }
      );
    }

    const tender = MOCK_TENDERS.find((t) => t.id === tenderIdEntry.trim());
    if (!tender) {
      return NextResponse.json(
        { error: "The requested tender record could not be found.", code: "TENDER_NOT_FOUND" },
        { status: 404 }
      );
    }

    // 2. Validate file presence and metadata before reading full bytes
    if (
      !fileEntry ||
      typeof fileEntry !== "object" ||
      !("arrayBuffer" in fileEntry)
    ) {
      return NextResponse.json(
        {
          error: "Missing required file: A PDF document must be uploaded.",
          code: "MISSING_FILE",
        },
        { status: 400 }
      );
    }

    const file = fileEntry as File;
    const fileName = file.name || "tender_document.pdf";

    const metaValidation = validatePdfMetadata({
      name: fileName,
      mimeType: file.type,
      size: file.size,
    });
    if (!metaValidation.valid) {
      return NextResponse.json(
        { error: metaValidation.error, code: metaValidation.code },
        { status: metaValidation.status || 400 }
      );
    }

    // 3. Validate optional company profile (guest mode allowed with null profile)
    const profileResult = parseOptionalProfile(profileEntry);
    if (!profileResult.ok) {
      return NextResponse.json(
        { error: profileResult.error, code: "INVALID_COMPANY_PROFILE" },
        { status: 400 }
      );
    }

    // 4. Parse optional metadata
    let metadata: Record<string, unknown> = {};
    if (typeof metadataEntry === "string" && metadataEntry.trim()) {
      try {
        const parsedMeta: unknown = JSON.parse(metadataEntry);
        if (parsedMeta && typeof parsedMeta === "object" && !Array.isArray(parsedMeta)) {
          metadata = parsedMeta as Record<string, unknown>;
        }
      } catch {
        // non-fatal for optional metadata
      }
    }

    // 5. Read in-memory buffer and verify exact byte size, "%PDF-" signature, and PDF structure
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (bytes.byteLength > MAX_PDF_FILE_SIZE_BYTES) {
      return NextResponse.json(
        {
          error: `File exceeds the 20 MB size limit (received: ${formatFileSize(
            bytes.byteLength
          )}).`,
          code: "FILE_TOO_LARGE",
        },
        { status: 413 }
      );
    }

    const bufferValidation = validatePdfBuffer(bytes, {
      name: fileName,
      mimeType: file.type,
      reportedSize: file.size,
    });
    if (!bufferValidation.valid) {
      return NextResponse.json(
        { error: bufferValidation.error, code: bufferValidation.code },
        { status: bufferValidation.status || 400 }
      );
    }

    try {
      await verifyPdfStructure(bytes);
    } catch (pdfErr: unknown) {
      console.error("[TenderMatch API] PDF structure check failed:", pdfErr);
      const safe = sanitizeAnalysisError(pdfErr);
      return NextResponse.json(
        { error: safe.error, code: safe.code },
        { status: safe.status }
      );
    }

    const buffer = Buffer.from(arrayBuffer);
    const analysisInput = {
      tenderId: tender.id,
      document: {
        name: fileName,
        size: bytes.byteLength,
        mimeType: file.type || "application/pdf",
        buffer,
      },
      profile: profileResult.profile,
      metadata: {
        ...metadata,
        tenderTitle: tender.title,
        tenderCategory: tender.category,
        tenderValue: tender.estimatedValueFormatted,
      },
    };

    // 6. Optional NDJSON progress stream for genuine client processing states
    const acceptHeader = request.headers.get("accept") || "";
    if (acceptHeader.includes("application/x-ndjson")) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let closed = false;
          const emit = (payload: Record<string, unknown>) => {
            if (closed || request.signal.aborted) return;
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
            } catch {
              closed = true;
            }
          };

          try {
            emit({ stage: "extracting" });
            const analysis = await runDocumentAnalysis({
              ...analysisInput,
              onProgress: (stage) => {
                if (stage === "analyzing") {
                  emit({ stage: "analyzing" });
                }
              },
            });
            const providerInfo = getActiveProviderInfo();
            emit({
              stage: "completed",
              success: true,
              analysis,
              providerInfo,
            });
          } catch (err: unknown) {
            console.error("[TenderMatch API] Streaming error in /api/analyze-tender:", err);
            const safe = sanitizeAnalysisError(err);
            emit({
              stage: "failed",
              status: safe.status,
              code: safe.code,
              error: safe.error,
            });
          } finally {
            if (!closed) {
              closed = true;
              try {
                controller.close();
              } catch {
                // Ignore if already closed/aborted
              }
            }
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    // 7. Standard JSON execution
    const analysis = await runDocumentAnalysis(analysisInput);
    const providerInfo = getActiveProviderInfo();

    return NextResponse.json(
      {
        success: true,
        analysis,
        providerInfo,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    console.error("[TenderMatch API] Error in /api/analyze-tender:", err);
    const safe = sanitizeAnalysisError(err);
    return NextResponse.json(
      { error: safe.error, code: safe.code },
      { status: safe.status }
    );
  }
}
