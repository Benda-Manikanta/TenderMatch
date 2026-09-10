import { NextRequest, NextResponse } from "next/server";
import { runDocumentAnalysis, DocumentAnalysisValidationError } from "@/lib/ai/service";
import { getActiveProviderInfo } from "@/lib/ai/provider";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { CompanyProfile } from "@/types";

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB limit

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Content-Type must be multipart/form-data" },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const tenderId = formData.get("tenderId") as string | null;
    const profileJson = formData.get("companyProfile") as string | null;
    const metadataJson = formData.get("metadata") as string | null;

    // 1. Validate tenderId
    if (!tenderId || typeof tenderId !== "string" || !tenderId.trim()) {
      return NextResponse.json(
        { error: "Missing required parameter: tenderId" },
        { status: 400 }
      );
    }

    const tender = MOCK_TENDERS.find((t) => t.id === tenderId.trim());
    if (!tender) {
      return NextResponse.json(
        { error: `Tender record not found for ID: ${tenderId}` },
        { status: 404 }
      );
    }

    // 2. Validate PDF file
    if (!file || typeof file !== "object" || !("arrayBuffer" in file)) {
      return NextResponse.json(
        { error: "Missing required file: A PDF document must be uploaded" },
        { status: 400 }
      );
    }

    const fileName = file.name || "tender_document.pdf";
    const isPdf =
      file.type === "application/pdf" ||
      fileName.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      return NextResponse.json(
        { error: "Invalid file format. Only official PDF documents are accepted." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: `File exceeds the 20 MB size limit (received: ${(file.size / (1024 * 1024)).toFixed(2)} MB).` },
        { status: 413 }
      );
    }

    // 3. Validate company profile
    if (!profileJson || typeof profileJson !== "string") {
      return NextResponse.json(
        { error: "Missing required parameter: companyProfile JSON payload is required" },
        { status: 400 }
      );
    }

    let profile: CompanyProfile;
    try {
      profile = JSON.parse(profileJson);
      if (!profile || typeof profile !== "object") {
        throw new Error("Parsed profile must be an object");
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON format for companyProfile" },
        { status: 400 }
      );
    }

    // 4. Parse optional metadata
    let metadata: Record<string, unknown> = {};
    if (metadataJson && typeof metadataJson === "string") {
      try {
        metadata = JSON.parse(metadataJson);
      } catch {
        // non-fatal for optional metadata
      }
    }

    // In-memory buffer processing (ephemeral, not written to disk or database)
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 5. Execute document analysis through provider architecture
    const analysis = await runDocumentAnalysis({
      tenderId: tender.id,
      document: {
        name: fileName,
        size: file.size,
        mimeType: file.type || "application/pdf",
        buffer,
      },
      profile,
      metadata: {
        ...metadata,
        tenderTitle: tender.title,
        tenderCategory: tender.category,
        tenderValue: tender.estimatedValueFormatted,
      },
    });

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

    if (err instanceof DocumentAnalysisValidationError) {
      return NextResponse.json(
        {
          error: "Document analysis schema validation failed",
          details: err.validationErrors,
        },
        { status: 422 }
      );
    }

    const message = err instanceof Error ? err.message : "Internal server error during analysis";
    return NextResponse.json(
      { error: message, message },
      { status: 422 }
    );
  }
}
