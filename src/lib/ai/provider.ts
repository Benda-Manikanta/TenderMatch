import { DocumentAnalysisProvider, ProviderInfo } from "./types";
import { MockDocumentAnalysisProvider } from "./mockProvider";
import { OpenAIDocumentAnalysisProvider } from "./openaiProvider";

/**
 * Factory function to retrieve the configured DocumentAnalysisProvider.
 * Inspects the server-only environment variable DOCUMENT_ANALYSIS_PROVIDER.
 * Defaults safely to "mock" if unconfigured or empty.
 *
 * SECURITY: Never use NEXT_PUBLIC_* variables for provider configuration or API keys.
 */
export function getDocumentAnalysisProvider(): DocumentAnalysisProvider {
  // Server-side environment variable
  const providerType = (process.env.DOCUMENT_ANALYSIS_PROVIDER || "mock").toLowerCase().trim();

  switch (providerType) {
    case "mock":
      return new MockDocumentAnalysisProvider();

    case "openai":
      return new OpenAIDocumentAnalysisProvider();

    default:
      console.warn(
        `[TenderMatch AI] Unrecognized DOCUMENT_ANALYSIS_PROVIDER "${providerType}". Falling back to MockDocumentAnalysisProvider.`
      );
      return new MockDocumentAnalysisProvider();
  }
}

/**
 * Returns safe metadata about the active provider for development indicators.
 */
export function getActiveProviderInfo(): ProviderInfo {
  const providerType = (process.env.DOCUMENT_ANALYSIS_PROVIDER || "mock").toLowerCase().trim();

  if (providerType === "openai") {
    return {
      name: "OpenAIDocumentAnalysisProvider",
      mode: "openai",
      isLiveAI: true,
      version: "preview",
    };
  }

  return {
    name: "MockDocumentAnalysisProvider",
    mode: "mock",
    isLiveAI: false,
    version: "1.0.0-dev-mock",
  };
}
