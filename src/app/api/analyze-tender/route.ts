import { NextRequest, NextResponse } from "next/server";
import { runDocumentAnalysis, DocumentAnalysisValidationError } from "@/lib/ai/service";
import { getActiveProviderInfo, getActiveProviderStatus } from "@/lib/ai/provider";
import {
  OpenAICancelledError,
  OpenAIConfigError,
  OpenAIRateLimitError,
  OpenAITimeoutError,
  OpenAIUpstreamError,
} from "@/lib/ai/openaiProvider";
import { MOCK_TENDERS } from "@/data/mockTenders";
import {
  formatFileSize,
  MAX_PDF_FILE_SIZE_BYTES,
  validatePdfBuffer,
  validatePdfMetadata,
} from "@/lib/document/pdfValidator";
import {
  PdfEncryptedError,
  PdfLimitError,
  PdfNoTextError,
  PdfStructureError,
  verifyPdfStructure,
} from "@/lib/document/pdfExtractor";
import {
  MAX_MULTIPART_CONTENT_LENGTH_BYTES,
  sanitizeFileName,
  sanitizeLogError,
  validateAndSanitizeCompanyProfile,
  validateClientMetadata,
  validateTenderIdInput,
} from "@/lib/security/sanitize";
import {
  acquireInFlightAnalysisLock,
  buildDocumentFingerprint,
  consumeAnalysisRateLimit,
  getClientIdentifier,
  refundAnalysisRateLimit,
  releaseInFlightAnalysisLock,
} from "@/lib/security/rateLimiter";

interface SanitizedApiError {
  status: number;
  code: string;
  error: string;
}

const SECURE_JSON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

function jsonError(
  error: string,
  code: string,
  status: number,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(
    { error, code },
    {
      status,
      headers: {
        ...SECURE_JSON_HEADERS,
        ...extraHeaders,
      },
    }
  );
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

  if (err instanceof PdfLimitError) {
    return {
      status: 422,
      code: "PDF_LIMIT_EXCEEDED",
      error: err.message,
    };
  }

  if (err instanceof OpenAICancelledError) {
    return {
      status: 499,
      code: "REQUEST_CANCELLED",
      error: "Document analysis request was cancelled before completion.",
    };
  }

  if (err instanceof OpenAIConfigError) {
    return {
      status: 503,
      code: "AI_SERVICE_UNAVAILABLE",
      error:
        "Live AI document analysis is temporarily unavailable due to server configuration. Configure live credentials or switch to explicit demo mode.",
    };
  }

  if (err instanceof OpenAIRateLimitError) {
    return {
      status: 429,
      code: "AI_RATE_LIMITED",
      error:
        "The document analysis service is temporarily busy. Please try again in a moment.",
    };
  }

  if (err instanceof OpenAITimeoutError) {
    return {
      status: 504,
      code: "AI_TIMEOUT",
      error:
        "Document analysis timed out before completing. Please try again or upload a smaller PDF.",
    };
  }

  if (
    err instanceof OpenAIUpstreamError ||
    err instanceof DocumentAnalysisValidationError
  ) {
    return {
      status: 502,
      code:
        err instanceof DocumentAnalysisValidationError
          ? "AI_OUTPUT_INVALID"
          : "AI_PROCESSING_FAILED",
      error:
        "Document analysis could not be completed by the AI processor. Please try again.",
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
        "Live AI document analysis is temporarily unavailable due to server configuration. Configure live credentials or switch to explicit demo mode.",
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
      code: "PDF_TEXT_EXTRACTION_FAILED",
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

export async function POST(request: NextRequest) {
  let activeLockKey: string | null = null;
  let lockTransferredToStream = false;
  let rateClientKey: string | null = null;
  let recordedRateTimestamp: number | undefined;
  let activeRateHeaders: Record<string, string> | undefined;

  try {
    // 1. Validate Content-Type and upper request Content-Length before buffering body
    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("multipart/form-data")) {
      return jsonError("Content-Type must be multipart/form-data", "BAD_REQUEST", 400);
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLen = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLen) && declaredLen > MAX_MULTIPART_CONTENT_LENGTH_BYTES) {
        return jsonError(
          "Upload request exceeds the maximum allowed payload size.",
          "PAYLOAD_TOO_LARGE",
          413
        );
      }
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonError(
        "Invalid or malformed upload payload. Please select a valid PDF and try again.",
        "MALFORMED_FORM_DATA",
        400
      );
    }

    const fileEntry = formData.get("file");
    const tenderIdEntry = formData.get("tenderId");
    const profileEntry = formData.get("companyProfile");
    const metadataEntry = formData.get("metadata");
    const demoModeEntry = formData.get("demoMode");
    const explicitDemoRequested =
      typeof demoModeEntry === "string" && demoModeEntry.trim().toLowerCase() === "true";

    // 2. Validate tenderId against format and catalog
    const tenderIdCheck = validateTenderIdInput(tenderIdEntry);
    if (!tenderIdCheck.ok) {
      return jsonError(tenderIdCheck.error, tenderIdCheck.code, 400);
    }

    const tender = MOCK_TENDERS.find((t) => t.id === tenderIdCheck.tenderId);
    if (!tender) {
      return jsonError(
        "The requested tender record could not be found.",
        "TENDER_NOT_FOUND",
        404
      );
    }

    // 3. Validate file presence and metadata before reading full bytes
    if (
      !fileEntry ||
      typeof fileEntry !== "object" ||
      !("arrayBuffer" in fileEntry)
    ) {
      return jsonError(
        "Missing required file: A PDF document must be uploaded.",
        "MISSING_FILE",
        400
      );
    }

    const file = fileEntry as File;
    const fileName = sanitizeFileName(file.name);

    const metaValidation = validatePdfMetadata({
      name: fileName,
      mimeType: file.type,
      size: file.size,
    });
    if (!metaValidation.valid) {
      return jsonError(
        metaValidation.error || "Invalid PDF file metadata.",
        metaValidation.code || "INVALID_PDF",
        metaValidation.status || 400
      );
    }

    // 4. Validate and sanitize optional company profile (preserves guest mode)
    const profileResult = validateAndSanitizeCompanyProfile(profileEntry);
    if (!profileResult.ok) {
      return jsonError(
        profileResult.error,
        profileResult.code,
        profileResult.status
      );
    }

    // 5. Validate client metadata without trusting tender overrides
    const metadataResult = validateClientMetadata(metadataEntry);
    if (!metadataResult.ok) {
      return jsonError(
        metadataResult.error,
        metadataResult.code,
        metadataResult.status
      );
    }

    // 6. Read in-memory buffer and verify exact byte size & "%PDF-" magic signature
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    if (bytes.byteLength > MAX_PDF_FILE_SIZE_BYTES) {
      return jsonError(
        `File exceeds the 20 MB size limit (received: ${formatFileSize(
          bytes.byteLength
        )}).`,
        "FILE_TOO_LARGE",
        413
      );
    }

    const bufferValidation = validatePdfBuffer(bytes, {
      name: fileName,
      mimeType: file.type,
      reportedSize: file.size,
    });
    if (!bufferValidation.valid) {
      return jsonError(
        bufferValidation.error || "Invalid PDF signature.",
        bufferValidation.code || "INVALID_PDF_SIGNATURE",
        bufferValidation.status || 400
      );
    }

    // 7. Duplicate in-flight lock BEFORE structure/AI work
    const clientKey = getClientIdentifier(request);
    const lockKey = buildDocumentFingerprint(clientKey, tender.id, bytes);

    if (!acquireInFlightAnalysisLock(lockKey)) {
      return jsonError(
        "An analysis request for this document is already in progress. Please wait for it to finish.",
        "DUPLICATE_IN_FLIGHT_REQUEST",
        429,
        { "Retry-After": "5" }
      );
    }
    activeLockKey = lockKey;

    // 8. Verify PDF structure, encryption, and safe page limits before charging rate-limit quota
    try {
      await verifyPdfStructure(bytes);
    } catch (pdfErr: unknown) {
      console.error(
        "[TenderMatch API] PDF structure check failed:",
        sanitizeLogError(pdfErr)
      );
      const safe = sanitizeAnalysisError(pdfErr);
      return jsonError(safe.error, safe.code, safe.status);
    }

    // 9. Preflight AI configuration check BEFORE deducting user's rate-limit quota
    const providerStatus = getActiveProviderStatus();
    const allowExplicitDemo =
      explicitDemoRequested && providerStatus.canUseExplicitDemo;

    if (providerStatus.status === "unconfigured" && !allowExplicitDemo) {
      const configErr = new OpenAIConfigError(
        "Live AI provider credentials are not configured."
      );
      console.error(
        "[TenderMatch API] Error in /api/analyze-tender:",
        sanitizeLogError(configErr)
      );
      const safe = sanitizeAnalysisError(configErr);
      return jsonError(safe.error, safe.code, safe.status);
    }

    // 10. Consume rate-limit token only for valid, configured analysis requests
    const rateDecision = consumeAnalysisRateLimit(clientKey);
    rateClientKey = clientKey;
    recordedRateTimestamp = rateDecision.recordedAtMs;
    activeRateHeaders = {
      "X-RateLimit-Limit": String(rateDecision.limit),
      "X-RateLimit-Remaining": String(rateDecision.remaining),
      "X-RateLimit-Reset": String(Math.ceil(rateDecision.resetAtMs / 1000)),
    };

    if (!rateDecision.allowed) {
      return jsonError(
        "Too many document analysis requests. Please wait before submitting another PDF.",
        "RATE_LIMIT_EXCEEDED",
        429,
        {
          ...activeRateHeaders,
          "Retry-After": String(rateDecision.retryAfterSeconds),
        }
      );
    }

    const buffer = Buffer.from(arrayBuffer);
    const buildAnalysisInput = (abortSignal: AbortSignal) => ({
      tenderId: tender.id,
      document: {
        name: fileName,
        size: bytes.byteLength,
        mimeType: file.type || "application/pdf",
        buffer,
      },
      profile: profileResult.profile,
      metadata: {
        ...metadataResult.metadata,
        tenderTitle: tender.title,
        tenderCategory: tender.category,
        tenderLocation: tender.location,
        tenderValue: tender.estimatedValueFormatted,
      },
      abortSignal,
    });

    // 11. Optional NDJSON progress stream for genuine client processing states
    const acceptHeader = request.headers.get("accept") || "";
    if (acceptHeader.includes("application/x-ndjson")) {
      const encoder = new TextEncoder();
      const lockToRelease = activeLockKey;
      const recordedTsForStream = recordedRateTimestamp;
      const streamAbortController = new AbortController();
      const onRequestAbort = () => streamAbortController.abort();
      if (request.signal.aborted) {
        streamAbortController.abort();
      } else {
        request.signal.addEventListener("abort", onRequestAbort, { once: true });
      }
      lockTransferredToStream = true;

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let closed = false;
          const emit = (payload: Record<string, unknown>) => {
            if (closed || streamAbortController.signal.aborted) return;
            try {
              controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
            } catch {
              closed = true;
            }
          };

          try {
            emit({ stage: "extracting" });
            const analysis = await runDocumentAnalysis(
              {
                ...buildAnalysisInput(streamAbortController.signal),
                onProgress: (stage) => {
                  if (stage === "analyzing") {
                    emit({ stage: "analyzing" });
                  }
                },
              },
              { explicitDemoMode: allowExplicitDemo }
            );
            const providerInfo = getActiveProviderInfo({
              explicitDemoMode: allowExplicitDemo,
            });
            emit({
              stage: "completed",
              success: true,
              analysis,
              providerInfo,
            });
          } catch (err: unknown) {
            if (err instanceof OpenAIConfigError) {
              refundAnalysisRateLimit(clientKey, recordedTsForStream);
            }
            console.error(
              "[TenderMatch API] Streaming error in /api/analyze-tender:",
              sanitizeLogError(err)
            );
            const safe = sanitizeAnalysisError(err);
            emit({
              stage: "failed",
              status: safe.status,
              code: safe.code,
              error: safe.error,
            });
          } finally {
            request.signal.removeEventListener("abort", onRequestAbort);
            if (lockToRelease) {
              releaseInFlightAnalysisLock(lockToRelease);
            }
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
        cancel() {
          streamAbortController.abort();
          request.signal.removeEventListener("abort", onRequestAbort);
          if (lockToRelease) {
            releaseInFlightAnalysisLock(lockToRelease);
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-store, no-transform",
          "X-Content-Type-Options": "nosniff",
          ...activeRateHeaders,
        },
      });
    }

    // 12. Standard JSON execution
    const analysis = await runDocumentAnalysis(buildAnalysisInput(request.signal), {
      explicitDemoMode: allowExplicitDemo,
    });
    const providerInfo = getActiveProviderInfo({
      explicitDemoMode: allowExplicitDemo,
    });

    return NextResponse.json(
      {
        success: true,
        analysis,
        providerInfo,
      },
      {
        status: 200,
        headers: {
          ...SECURE_JSON_HEADERS,
          ...activeRateHeaders,
        },
      }
    );
  } catch (err: unknown) {
    if (err instanceof OpenAIConfigError && rateClientKey) {
      refundAnalysisRateLimit(rateClientKey, recordedRateTimestamp);
    }
    console.error(
      "[TenderMatch API] Error in /api/analyze-tender:",
      sanitizeLogError(err)
    );
    const safe = sanitizeAnalysisError(err);
    return jsonError(safe.error, safe.code, safe.status, activeRateHeaders);
  } finally {
    if (activeLockKey && !lockTransferredToStream) {
      releaseInFlightAnalysisLock(activeLockKey);
    }
  }
}
