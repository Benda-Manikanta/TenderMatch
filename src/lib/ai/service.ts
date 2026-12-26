import { TenderDocumentAnalysis } from "@/types";
import { DocumentAnalysisInput } from "./types";
import { getDocumentAnalysisProvider } from "./provider";
import { validateDocumentAnalysis } from "./validation";

export class DocumentAnalysisValidationError extends Error {
  public validationErrors: string[];

  constructor(message: string, errors: string[] = []) {
    super(message);
    this.name = "DocumentAnalysisValidationError";
    this.validationErrors = errors;
  }
}

/**
 * High-level orchestration service for tender document analysis.
 * 1. Resolves the configured analysis provider (or explicit demo opt-in when unconfigured).
 * 2. Executes document extraction and requirement comparison.
 * 3. Enforces strict schema validation against the returned output.
 */
export async function runDocumentAnalysis(
  input: DocumentAnalysisInput,
  options?: { explicitDemoMode?: boolean }
): Promise<TenderDocumentAnalysis> {
  const provider = getDocumentAnalysisProvider({
    explicitDemoMode: options?.explicitDemoMode,
  });

  // Execute provider analysis
  const rawAnalysis = await provider.analyzeDocument(input);

  // Enforce schema validation layer
  const validation = validateDocumentAnalysis(rawAnalysis);
  if (!validation.valid || !validation.data) {
    console.error("[TenderMatch AI] Validation failed:", validation.errors);
    throw new DocumentAnalysisValidationError(
      "The document analysis provider returned output that failed schema validation.",
      validation.errors || []
    );
  }

  return validation.data;
}
