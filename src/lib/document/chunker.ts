import { ExtractedPdfDocument, ExtractedPdfPage } from "./pdfExtractor";

// Procurement and tender clause indicator keywords
const CRITICAL_KEYWORDS = [
  "eligibility criteria",
  "qualifying criteria",
  "minimum qualification",
  "annual turnover",
  "financial capacity",
  "experience criteria",
  "similar works",
  "work experience",
  "prior contracts",
  "technical specifications",
  "mandatory certification",
  "iso 9001",
  "iso 27001",
  "cmmi",
  "statutory",
  "incorporation",
  "gstin",
  "pan card",
  "earnest money deposit",
  "emd",
  "tender fee",
  "bid security",
  "msme exemption",
  "udyam",
  "pre-bid meeting",
  "submission deadline",
  "technical bid opening",
  "checklist of documents",
  "annexure",
  "liquidated damages",
  "penalty",
  "blacklisting",
  "joint venture",
  "consortium",
];

export interface ChunkedAnalysisContext {
  contextText: string;
  totalPages: number;
  includedPages: number[];
  isTruncated: boolean;
  totalChars: number;
}

/**
 * Rates a page's relevance to tender eligibility, technical criteria, and administrative rules.
 */
function calculatePageRelevanceScore(page: ExtractedPdfPage): number {
  let score = 0;
  const lower = page.text.toLowerCase();

  // Page 1 and 2 often contain NIT, Title, Scope and Dates
  if (page.pageNumber === 1) score += 15;
  if (page.pageNumber === 2) score += 10;

  for (const kw of CRITICAL_KEYWORDS) {
    if (lower.includes(kw)) {
      score += 4;
    }
  }

  return score;
}

/**
 * Builds an optimal, token-efficient text context for the AI prompt.
 * Prioritizes NIT, eligibility sections, technical appendices, and checklists
 * while strictly maintaining page numbers for authentic citations.
 */
export function buildTenderAnalysisContext(
  doc: ExtractedPdfDocument,
  maxTotalChars: number = 28000
): ChunkedAnalysisContext {
  const { pages, totalPages } = doc;

  if (pages.length === 0) {
    return {
      contextText: "",
      totalPages: 0,
      includedPages: [],
      isTruncated: false,
      totalChars: 0,
    };
  }

  // Calculate total characters across all pages
  const totalCharsAll = pages.reduce((acc, p) => acc + p.charCount, 0);

  // If the document is small enough, include all pages in sequential order
  if (totalCharsAll <= maxTotalChars) {
    const includedPages = pages.map((p) => p.pageNumber);
    const contextText = pages
      .map((p) => `=== Page ${p.pageNumber} ===\n${p.text}`)
      .join("\n\n");

    return {
      contextText,
      totalPages,
      includedPages,
      isTruncated: false,
      totalChars: totalCharsAll,
    };
  }

  // Document is large: prioritize pages by procurement relevance
  const scoredPages = pages.map((page) => ({
    page,
    score: calculatePageRelevanceScore(page),
  }));

  // Sort descending by score to pick the most relevant pages
  const candidatePages = [...scoredPages].sort((a, b) => b.score - a.score);

  const selectedPagesMap = new Map<number, ExtractedPdfPage>();
  let currentChars = 0;

  // Always ensure Page 1 is included without exceeding maxTotalChars
  const page1 = pages.find((p) => p.pageNumber === 1);
  let wasPageTruncated = false;
  if (page1) {
    if (page1.charCount > maxTotalChars) {
      const clippedText = page1.text.slice(0, maxTotalChars);
      selectedPagesMap.set(1, {
        ...page1,
        text: clippedText,
        charCount: clippedText.length,
      });
      currentChars += clippedText.length;
      wasPageTruncated = true;
    } else {
      selectedPagesMap.set(1, page1);
      currentChars += page1.charCount;
    }
  }

  for (const item of candidatePages) {
    if (selectedPagesMap.has(item.page.pageNumber)) continue;

    if (currentChars + item.page.charCount > maxTotalChars) {
      // If adding this page exceeds the limit, skip it
      continue;
    }

    selectedPagesMap.set(item.page.pageNumber, item.page);
    currentChars += item.page.charCount;
  }

  // Re-order selected pages in natural sequential order for consistent reading
  const orderedPages = Array.from(selectedPagesMap.values()).sort(
    (a, b) => a.pageNumber - b.pageNumber
  );

  const includedPages = orderedPages.map((p) => p.pageNumber);
  const contextText = orderedPages
    .map((p) => `=== Page ${p.pageNumber} ===\n${p.text}`)
    .join("\n\n");

  return {
    contextText,
    totalPages,
    includedPages,
    isTruncated: wasPageTruncated || includedPages.length < pages.length,
    totalChars: currentChars,
  };
}
