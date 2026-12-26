import { TenderDocumentAnalysis } from "@/types";
import { DocumentAnalysisInput, DocumentAnalysisProvider } from "./types";
import { analyzeTenderDocument } from "@/lib/documentAnalysis";
import { formatFileSize } from "@/lib/document/pdfValidator";

/**
 * Development & Prototype Mock Provider.
 * Simulates document analysis without requiring live OCR or paid AI APIs.
 * Uses realistic Indian public-sector tender clause templates and performs
 * deterministic criteria evaluation against the supplied company profile.
 */
export class MockDocumentAnalysisProvider implements DocumentAnalysisProvider {
  readonly name = "MockDocumentAnalysisProvider";
  readonly version = "1.0.0-dev-mock";

  async analyzeDocument(input: DocumentAnalysisInput): Promise<TenderDocumentAnalysis> {
    const { tenderId, document, profile, onProgress } = input;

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
