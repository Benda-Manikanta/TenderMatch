import { TenderDocumentAnalysis } from "@/types";
import { DocumentAnalysisInput, DocumentAnalysisProvider } from "./types";
import { analyzeTenderDocument } from "@/lib/documentAnalysis";
import { extractPdfText } from "@/lib/document/pdfExtractor";
import { formatFileSize } from "@/lib/document/pdfValidator";

/**
 * Development & Prototype Mock Provider.
 * Validates real PDF readability when a document buffer is supplied so scanned/empty
 * PDFs are rejected accurately instead of returning misleading simulated templates.
 * Uses realistic Indian public-sector tender clause templates for valid readable PDFs.
 */
export class MockDocumentAnalysisProvider implements DocumentAnalysisProvider {
  readonly name = "MockDocumentAnalysisProvider";
  readonly version = "1.0.0-dev-mock";

  async analyzeDocument(input: DocumentAnalysisInput): Promise<TenderDocumentAnalysis> {
    const { tenderId, document, profile, onProgress } = input;

    if (document.buffer) {
      onProgress?.("extracting");
      const extracted = await extractPdfText(document.buffer);
      if (!extracted.hasText) {
        throw new Error(
          "This PDF appears to be scanned or image-based and does not contain enough machine-readable text for analysis."
        );
      }
    }

    onProgress?.("analyzing");

    // Simulate realistic async pipeline latency (250ms)
    await new Promise((resolve) => setTimeout(resolve, 250));

    // Execute structured mock extraction and profile comparison
    const analysis = analyzeTenderDocument(
      tenderId,
      document.name || "Tender_Document.pdf",
      profile
    );

    if (!analysis) {
      throw new Error(`Failed to generate analysis template for tender ID: ${tenderId}`);
    }

    if (document.size > 0) {
      analysis.documentSizeFormatted = `${formatFileSize(document.size)} PDF`;
    }

    analysis.provenance = {
      providerName: this.name,
      mode: "mock",
      isLiveAI: false,
      isDemoData: true,
    };

    return analysis;
  }
}
