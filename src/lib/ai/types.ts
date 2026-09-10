import { CompanyProfile, TenderDocumentAnalysis } from "@/types";

/**
 * Input structure passed to any DocumentAnalysisProvider implementation.
 * Encapsulates the uploaded document representation, target tender metadata,
 * and the company profile for comparative eligibility evaluation.
 */
export interface DocumentAnalysisInput {
  tenderId: string;
  document: {
    name: string;
    size: number;
    mimeType: string;
    buffer?: Buffer | ArrayBuffer;
  };
  profile: CompanyProfile;
  metadata?: {
    tenderTitle?: string;
    category?: string;
    tenderValue?: string;
    [key: string]: unknown;
  };
}

/**
 * Common interface that all document analysis providers (Mock, OpenAI, etc.) must implement.
 */
export interface DocumentAnalysisProvider {
  readonly name: string;
  readonly version: string;
  analyzeDocument(input: DocumentAnalysisInput): Promise<TenderDocumentAnalysis>;
}

/**
 * Metadata about the active provider returned to client calls for transparency.
 */
export interface ProviderInfo {
  name: string;
  mode: "mock" | "openai" | "custom";
  isLiveAI: boolean;
  version?: string;
}

/**
 * Structured validation result from the schema validation layer.
 */
export interface AnalysisValidationResult {
  valid: boolean;
  data?: TenderDocumentAnalysis;
  errors?: string[];
}
