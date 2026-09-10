/**
 * Structured schema defining the factual output extracted by the AI in Stage 1.
 */
export interface ExtractedFactItem {
  id: string;
  requirement: string;
  extractedValue: string;
  clause?: string;
  page?: number;
  snippet?: string;
  sourceReference: string;
  isAmbiguous?: boolean;
  hasConflict?: boolean;
  notes?: string;
}

export interface ExtractedRequiredDoc {
  id: string;
  documentName: string;
  mandatoryStatus: "Mandatory" | "Conditional" | "Recommended";
  reason: string;
  sourceReference: string;
}

export interface ExtractedTenderDates {
  publishedDate: string;
  preBidMeetingDate?: string;
  clarificationDeadline?: string;
  submissionDeadline: string;
  technicalOpeningDate?: string;
  financialOpeningDate?: string;
  sourceReference: string;
}

export interface ExtractedTenderFeesAndEMD {
  tenderFee: string;
  emdAmount: string;
  emdExemptionDetails: string;
  paymentModes: string;
  sourceReference: string;
}

export interface ExtractedRiskFlag {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  sourceReference: string;
}

export interface ExtractedTenderFacts {
  tenderTitle: string;
  issuingAuthority: string;
  tenderSummary: string;
  financialRequirements: ExtractedFactItem[];
  experienceRequirements: ExtractedFactItem[];
  technicalRequirements: ExtractedFactItem[];
  certificationRequirements: ExtractedFactItem[];
  legalRequirements: ExtractedFactItem[];
  requiredDocuments: ExtractedRequiredDoc[];
  importantDates: ExtractedTenderDates;
  feesAndEMD: ExtractedTenderFeesAndEMD;
  riskFlags: ExtractedRiskFlag[];
}

export const TENDER_ANALYSIS_SYSTEM_PROMPT = `You are a senior public-sector procurement analyst reviewing Indian government and public enterprise (PSU) tender specifications (NIT, RFP, ITB).

Your job is to read the provided tender document text and extract factual eligibility criteria, statutory prerequisites, mandatory certificates, and submission conditions.

CRITICAL INSTRUCTIONS:
1. ACCURACY & EVIDENCE:
   - Extract ONLY facts directly stated in the supplied text.
   - For every extracted requirement, cite the EXACT page number (from the "=== Page X ===" headings) and clause number if present (e.g. "Clause 3.2.1, Page 12").
   - If a clause or page cannot be identified with certainty, write "Document Review Required — Page/Clause not specified".
   - DO NOT fabricate, invent, or extrapolate page numbers, clauses, or numbers.

2. CONFLICTS & AMBIGUITY:
   - If two sections of the document state conflicting criteria, set hasConflict: true and cite both sections in notes.
   - If a requirement is ambiguous or conditional (e.g., "prior experience may be considered at purchaser's discretion"), set isAmbiguous: true and explain the condition.

3. DISCIPLINE & OBJECTIVITY:
   - Separate raw document extraction from business eligibility.
   - DO NOT make assumptions about whether a generic company qualifies.
   - Focus on concrete quantitative thresholds (turnover min crores, years of tenure, project values, exact ISO numbers, EMD amount).

4. STRICT JSON OUTPUT:
   Return ONLY a valid JSON object adhering to the schema below. No conversational preamble, no markdown formatting outside JSON.

JSON SCHEMA EXPECTED:
{
  "tenderTitle": string,
  "issuingAuthority": string,
  "tenderSummary": string (2-3 sentences summarizing scope and purpose),
  "financialRequirements": [
    {
      "id": "fin-1",
      "requirement": string,
      "extractedValue": string,
      "clause": string (optional),
      "page": number (optional),
      "snippet": string (optional short exact text),
      "sourceReference": string
    }
  ],
  "experienceRequirements": [
    {
      "id": "exp-1",
      "requirement": string,
      "extractedValue": string,
      "clause": string (optional),
      "page": number (optional),
      "snippet": string (optional),
      "sourceReference": string
    }
  ],
  "technicalRequirements": [
    {
      "id": "tech-1",
      "requirement": string,
      "extractedValue": string,
      "sourceReference": string
    }
  ],
  "certificationRequirements": [
    {
      "id": "cert-1",
      "requirement": string,
      "extractedValue": string,
      "sourceReference": string
    }
  ],
  "legalRequirements": [
    {
      "id": "leg-1",
      "requirement": string,
      "extractedValue": string,
      "sourceReference": string
    }
  ],
  "requiredDocuments": [
    {
      "id": "doc-1",
      "documentName": string,
      "mandatoryStatus": "Mandatory" | "Conditional" | "Recommended",
      "reason": string,
      "sourceReference": string
    }
  ],
  "importantDates": {
    "publishedDate": string,
    "preBidMeetingDate": string (optional),
    "clarificationDeadline": string (optional),
    "submissionDeadline": string,
    "technicalOpeningDate": string (optional),
    "sourceReference": string
  },
  "feesAndEMD": {
    "tenderFee": string,
    "emdAmount": string,
    "emdExemptionDetails": string,
    "paymentModes": string,
    "sourceReference": string
  },
  "riskFlags": [
    {
      "id": "risk-1",
      "severity": "high" | "medium" | "low",
      "title": string,
      "description": string,
      "sourceReference": string
    }
  ]
}`;

export function buildExtractionUserPrompt(
  tenderTitle: string,
  category: string,
  documentText: string
): string {
  return `Analyze the following tender document text for:
Tender Reference / Target: "${tenderTitle}" (Category: ${category})

DOCUMENT TEXT:
${documentText}

Extract all factual eligibility requirements, financial thresholds, required certificates, important dates, fees/EMD, and risk flags strictly following the system instructions.`;
}
