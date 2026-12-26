import { DocumentAnalysisProvider, ProviderInfo, ProviderStatusInfo } from "./types";
import { MockDocumentAnalysisProvider } from "./mockProvider";
import { OpenAIDocumentAnalysisProvider } from "./openaiProvider";

function hasConfiguredOpenAIKey(): boolean {
  const key = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
  return Boolean(key.trim());
}

/**
 * Returns a sanitized, client-safe snapshot of the active server AI provider mode.
 * Never exposes secret values or environment variable names.
 */
export function getActiveProviderStatus(): ProviderStatusInfo {
  const providerType = (process.env.DOCUMENT_ANALYSIS_PROVIDER || "mock")
    .toLowerCase()
    .trim();

  if (providerType === "openai") {
    if (hasConfiguredOpenAIKey()) {
      return {
        mode: "openai",
        status: "live_ready",
        providerName: "OpenAIDocumentAnalysisProvider",
        label: "Live AI Analysis (OpenAI)",
        description:
          "Uploaded PDF text is extracted and analyzed server-side via OpenAI.",
        canUseExplicitDemo: false,
      };
    }

    return {
      mode: "openai",
      status: "unconfigured",
      providerName: "OpenAIDocumentAnalysisProvider",
      label: "AI Configuration Unavailable",
      description:
        "Live AI analysis is selected on the server, but provider credentials are missing. Standard analysis requests will fail rather than silently returning demo results.",
      canUseExplicitDemo: true,
    };
  }

  return {
    mode: "mock",
    status: "demo",
    providerName: "MockDocumentAnalysisProvider",
    label: "Demo Analysis Mode (Mock Provider)",
    description:
      "Uploaded PDF readability is validated locally, and structured tender requirements are simulated from demonstration templates.",
    canUseExplicitDemo: true,
  };
}

/**
 * Factory function to retrieve the configured DocumentAnalysisProvider.
 * Inspects the server-only environment variable DOCUMENT_ANALYSIS_PROVIDER.
 * Defaults safely to "mock" if unconfigured or empty.
 *
 * When explicitDemoMode is true, permits running MockDocumentAnalysisProvider
 * ONLY if live OpenAI is either not selected or currently unconfigured.
 *
 * SECURITY: Never use NEXT_PUBLIC_* variables for provider configuration or API keys.
 */
export function getDocumentAnalysisProvider(options?: {
  explicitDemoMode?: boolean;
}): DocumentAnalysisProvider {
  const providerType = (process.env.DOCUMENT_ANALYSIS_PROVIDER || "mock")
    .toLowerCase()
    .trim();

  if (options?.explicitDemoMode) {
    if (providerType !== "openai" || !hasConfiguredOpenAIKey()) {
      return new MockDocumentAnalysisProvider();
    }
  }

  switch (providerType) {
    case "mock":
      return new MockDocumentAnalysisProvider();

    case "openai":
      return new OpenAIDocumentAnalysisProvider();

    default:
      console.warn(
        `[TenderMatch AI] Unrecognized provider setting "${providerType}". Falling back to MockDocumentAnalysisProvider.`
      );
      return new MockDocumentAnalysisProvider();
  }
}

/**
 * Returns safe metadata about the active provider for UI & storage provenance.
 */
export function getActiveProviderInfo(options?: {
  explicitDemoMode?: boolean;
}): ProviderInfo {
  const providerType = (process.env.DOCUMENT_ANALYSIS_PROVIDER || "mock")
    .toLowerCase()
    .trim();

  if (options?.explicitDemoMode && (providerType !== "openai" || !hasConfiguredOpenAIKey())) {
    return {
      name: "MockDocumentAnalysisProvider",
      mode: "mock",
      isLiveAI: false,
      version: "1.0.0-dev-mock",
    };
  }

  if (providerType === "openai") {
    return {
      name: "OpenAIDocumentAnalysisProvider",
      mode: "openai",
      isLiveAI: true,
      version: "1.0.0",
    };
  }

  return {
    name: "MockDocumentAnalysisProvider",
    mode: "mock",
    isLiveAI: false,
    version: "1.0.0-dev-mock",
  };
}
