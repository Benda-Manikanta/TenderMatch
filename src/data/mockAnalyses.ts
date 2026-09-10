import {
  ExtractedRequirement,
  RequiredDocumentItem,
  RiskFlagItem,
  TenderDates,
  TenderFeesAndEMD,
} from "@/types";

export interface MockTenderAnalysisTemplate {
  tenderId: string;
  tenderSummary: string;
  financialRequirements: Array<Omit<ExtractedRequirement, "status" | "companyValue" | "explanation">>;
  experienceRequirements: Array<Omit<ExtractedRequirement, "status" | "companyValue" | "explanation">>;
  technicalRequirements: Array<Omit<ExtractedRequirement, "status" | "companyValue" | "explanation">>;
  certificationRequirements: Array<Omit<ExtractedRequirement, "status" | "companyValue" | "explanation">>;
  legalRegistrationRequirements: Array<Omit<ExtractedRequirement, "status" | "companyValue" | "explanation">>;
  requiredDocuments: RequiredDocumentItem[];
  importantDates: TenderDates;
  feesAndEMD: TenderFeesAndEMD;
  riskFlags: RiskFlagItem[];
}

export const MOCK_ANALYSIS_TEMPLATES: Record<string, MockTenderAnalysisTemplate> = {
  "tender-001": {
    tenderId: "tender-001",
    tenderSummary:
      "Request for Proposal (RFP) for end-to-end cloud migration of mission-critical citizen portals to MeghRaj 2.0 National Cloud, refactoring monolithic applications into containerized microservices, and providing 24x7 managed SRE and cybersecurity operations for 36 months.",
    financialRequirements: [
      {
        id: "fin-001",
        category: "financial",
        requirement: "Average annual financial turnover of at least ₹2.50 Crore during the last three audited financial years.",
        extractedValue: "₹2.50 Crore Minimum Average",
        sourceReference: "Section 3 — Eligibility Criteria, Clause 3.2.1",
      },
      {
        id: "fin-002",
        category: "financial",
        requirement: "Positive net worth in each of the last three audited financial years certified by a practicing Chartered Accountant with UDIN.",
        extractedValue: "Positive Net Worth across 3 FYs",
        sourceReference: "Section 3 — Eligibility Criteria, Clause 3.2.3",
      },
    ],
    experienceRequirements: [
      {
        id: "exp-001",
        category: "experience",
        requirement: "Minimum 3 years of continuous commercial operations in enterprise cloud migration and DevOps operations.",
        extractedValue: "3 Years Operational Tenure",
        sourceReference: "Section 4 — Technical Eligibility, Clause 4.1",
      },
      {
        id: "exp-002",
        category: "experience",
        requirement: "Bidder must have completed at least one similar cloud migration or managed services project for a Central/State Govt or PSU of value not less than ₹2.00 Crore.",
        extractedValue: "1 Similar Govt/PSU Project (≥ ₹2.00 Cr)",
        sourceReference: "Section 4 — Technical Eligibility, Clause 4.3(a)",
      },
    ],
    technicalRequirements: [
      {
        id: "tech-001",
        category: "technical",
        requirement: "Core engineering team must include minimum 4 certified Kubernetes administrators (CKA) and 2 certified Cloud Solutions Architects.",
        extractedValue: "4x CKA and 2x Cloud Architects",
        sourceReference: "Schedule of Requirements — Technical Appendix B, Page 22",
      },
      {
        id: "tech-002",
        category: "technical",
        requirement: "Ability to guarantee 99.95% application uptime and 15-minute response SLA for Severity-1 outages.",
        extractedValue: "99.95% Uptime / 15m P1 SLA",
        sourceReference: "Section 6 — Service Level Agreement (SLA), Clause 6.4",
      },
    ],
    certificationRequirements: [
      {
        id: "cert-001",
        category: "certification",
        requirement: "Valid ISO 9001:2015 (Quality Management) certification as of the bid submission due date.",
        extractedValue: "ISO 9001:2015 Mandatory",
        sourceReference: "Section 3 — Eligibility Criteria, Clause 3.4.1",
      },
      {
        id: "cert-002",
        category: "certification",
        requirement: "Valid ISO 27001 (Information Security Management) certification.",
        extractedValue: "ISO 27001 Mandatory",
        sourceReference: "Section 3 — Eligibility Criteria, Clause 3.4.2",
      },
    ],
    legalRegistrationRequirements: [
      {
        id: "leg-001",
        category: "legal",
        requirement: "Bidder must be a company registered under Indian Companies Act or registered Partnership/LLP.",
        extractedValue: "Incorporation in India",
        sourceReference: "Section 2 — Instructions to Bidders (ITB), Clause 2.1",
      },
      {
        id: "leg-002",
        category: "legal",
        requirement: "Active GST registration certificate with up-to-date filing returns (GSTR-3B).",
        extractedValue: "Active GSTIN Compliance",
        sourceReference: "Section 2 — ITB, Clause 2.4",
      },
      {
        id: "leg-003",
        category: "legal",
        requirement: "Non-blacklisting affidavit on non-judicial stamp paper of ₹100 duly notarized.",
        extractedValue: "Notarized Non-Debarment Affidavit",
        sourceReference: "Section 2 — ITB, Annexure III",
      },
    ],
    requiredDocuments: [
      {
        id: "doc-01",
        documentName: "Certificate of Incorporation & Memorandum of Association",
        mandatoryStatus: "Mandatory",
        reason: "Verifies corporate legal identity and authorized commercial scope.",
        sourceReference: "Section 2 — ITB, Clause 2.1",
      },
      {
        id: "doc-02",
        documentName: "Audited Financial Statements (Balance Sheet & P&L) for last 3 FYs",
        mandatoryStatus: "Mandatory",
        reason: "Validates minimum turnover cut-off and net worth.",
        sourceReference: "Section 3 — Eligibility Criteria, Clause 3.2",
      },
      {
        id: "doc-03",
        documentName: "Chartered Accountant Turnover Certificate with UDIN",
        mandatoryStatus: "Mandatory",
        reason: "Mandatory format for financial bid qualification.",
        sourceReference: "Section 3 — Annexure IV",
      },
      {
        id: "doc-04",
        documentName: "Client Work Completion Certificates & Purchase Orders",
        mandatoryStatus: "Mandatory",
        reason: "Proof of executing similar cloud migration projects.",
        sourceReference: "Section 4 — Technical Eligibility, Clause 4.3",
      },
      {
        id: "doc-05",
        documentName: "Valid ISO 9001:2015 & ISO 27001 Certificates",
        mandatoryStatus: "Mandatory",
        reason: "Quality and cybersecurity compliance verification.",
        sourceReference: "Section 3 — Clause 3.4",
      },
      {
        id: "doc-06",
        documentName: "Udyam MSME Certificate (for EMD waiver)",
        mandatoryStatus: "Conditional",
        reason: "Required only if claiming exemption from ₹2,10,000 EMD.",
        sourceReference: "Section 2 — ITB, Clause 2.8.2",
      },
      {
        id: "doc-07",
        documentName: "Power of Attorney (PoA) for Digital Signature Signatory",
        mandatoryStatus: "Mandatory",
        reason: "Legal authorization for submission on CPPP eProcure.",
        sourceReference: "Section 2 — ITB, Annexure II",
      },
    ],
    importantDates: {
      publishedDate: "2026-09-01",
      preBidMeetingDate: "2026-09-15 (Online via NIC VC)",
      clarificationDeadline: "2026-09-22 17:00 IST",
      submissionDeadline: "2026-10-24 15:00 IST",
      technicalOpeningDate: "2026-10-25 15:30 IST",
      financialOpeningDate: "To be notified after technical qualification",
      sourceReference: "NIT Critical Dates Sheet, Page 4",
    },
    feesAndEMD: {
      tenderFee: "Exempted / Nil on CPPP eProcure",
      emdAmount: "₹2,10,000",
      emdExemptionDetails: "100% EMD waiver permitted for Micro and Small Enterprises (MSEs) registered with Udyam and DPIIT Recognized Startups.",
      paymentModes: "Online NEFT/RTGS to NIC account or Bank Guarantee in Annexure-I format.",
      sourceReference: "Section 2 — ITB, Clause 2.8 (EMD Provisions)",
    },
    riskFlags: [
      {
        id: "rf-1",
        severity: "high",
        title: "Specific Past Project Value Prerequisite",
        description: "Clause 4.3(a) mandates at least one single completed contract of ≥ ₹2.00 Crore. Ensure work completion certificate explicitly states project value.",
        sourceReference: "Section 4 — Technical Eligibility, Clause 4.3(a)",
      },
      {
        id: "rf-2",
        severity: "medium",
        title: "ISO 27001 Certification Required",
        description: "Information security ISO 27001 is mandatory. If not held directly, bidder risk disqualification at technical envelope stage.",
        sourceReference: "Section 3 — Eligibility Criteria, Clause 3.4.2",
      },
      {
        id: "rf-3",
        severity: "medium",
        title: "Strict 15-Minute Critical Incident SLA Penalty",
        description: "Liquidated damages of ₹10,000 per hour apply if P1 security incident response exceeds 15 minutes.",
        sourceReference: "Section 6 — SLA Penalties, Clause 6.8",
      },
    ],
  },
};

// Generic fallback template builder for all mock tenders
export function getAnalysisTemplateForTender(
  tenderId: string,
  title: string,
  category: string,
  location: string,
  requiredTurnover: string,
  requiredExperience: string,
  requiredCertifications: string[],
  emdAmount: string,
  closingDate: string
): MockTenderAnalysisTemplate {
  if (MOCK_ANALYSIS_TEMPLATES[tenderId]) {
    return MOCK_ANALYSIS_TEMPLATES[tenderId];
  }

  return {
    tenderId,
    tenderSummary: `Official public procurement RFP for ${title} under ${category} jurisdiction in ${location}. Mandates strict compliance with General Financial Rules (GFR 2017) and GeM procurement guidelines.`,
    financialRequirements: [
      {
        id: `fin-${tenderId}-1`,
        category: "financial",
        requirement: requiredTurnover,
        extractedValue: requiredTurnover,
        sourceReference: "Section 3 — Financial Qualification Criteria, Clause 3.1",
      },
      {
        id: `fin-${tenderId}-2`,
        category: "financial",
        requirement: "Bidder must demonstrate working capital and positive net worth as per latest CA audit report.",
        extractedValue: "Positive Net Worth Certified",
        sourceReference: "Section 3 — Financial Qualification Criteria, Clause 3.3",
      },
    ],
    experienceRequirements: [
      {
        id: `exp-${tenderId}-1`,
        category: "experience",
        requirement: requiredExperience,
        extractedValue: requiredExperience,
        sourceReference: "Section 4 — Technical Experience, Clause 4.1",
      },
      {
        id: `exp-${tenderId}-2`,
        category: "experience",
        requirement: `Satisfactory completion of at least one project of similar nature within ${category} scope in past 4 years.`,
        extractedValue: "1 Similar Completed Project",
        sourceReference: "Section 4 — Technical Experience, Clause 4.2(b)",
      },
    ],
    technicalRequirements: [
      {
        id: `tech-${tenderId}-1`,
        category: "technical",
        requirement: "Deployment of qualified technical personnel and domain engineers with relevant credentials.",
        extractedValue: "Dedicated Technical Team Deployment",
        sourceReference: "Schedule of Technical Requirements, Page 16",
      },
      {
        id: `tech-${tenderId}-2`,
        category: "technical",
        requirement: `Execution and warranty support across stated project locations in ${location}.`,
        extractedValue: `Site Delivery in ${location}`,
        sourceReference: "Special Conditions of Contract, Clause 5.2",
      },
    ],
    certificationRequirements: requiredCertifications.map((cert, idx) => ({
      id: `cert-${tenderId}-${idx}`,
      category: "certification",
      requirement: `Valid ${cert} compliance certificate as on the date of bid submission.`,
      extractedValue: cert,
      sourceReference: `Section 3 — Mandatory Statutory Licenses, Clause 3.${idx + 4}`,
    })),
    legalRegistrationRequirements: [
      {
        id: `leg-${tenderId}-1`,
        category: "legal",
        requirement: "Entity must be incorporated in India with valid Certificate of Incorporation / Partnership Deed.",
        extractedValue: "Indian Registered Entity",
        sourceReference: "Instructions to Bidders, Clause 1.2",
      },
      {
        id: `leg-${tenderId}-2`,
        category: "legal",
        requirement: "Active GST registration and PAN card in the name of the bidding firm.",
        extractedValue: "GST & PAN Compliance",
        sourceReference: "Instructions to Bidders, Clause 1.5",
      },
      {
        id: `leg-${tenderId}-3`,
        category: "legal",
        requirement: "Non-blacklisting undertaking on ₹100 stamp paper.",
        extractedValue: "Affidavit of Non-Debarment",
        sourceReference: "Standard Tender Annexure II",
      },
    ],
    requiredDocuments: [
      {
        id: `doc-${tenderId}-1`,
        documentName: "Certificate of Incorporation / Registration",
        mandatoryStatus: "Mandatory",
        reason: "Validates corporate legal existence.",
        sourceReference: "ITB Section 1",
      },
      {
        id: `doc-${tenderId}-2`,
        documentName: "Audited Financial Statements (Last 3 Financial Years)",
        mandatoryStatus: "Mandatory",
        reason: "Validates minimum turnover threshold.",
        sourceReference: "Eligibility Criteria Clause 3.1",
      },
      {
        id: `doc-${tenderId}-3`,
        documentName: "CA Turnover Certificate with UDIN",
        mandatoryStatus: "Mandatory",
        reason: "Proof of financial scale.",
        sourceReference: "Eligibility Criteria Clause 3.2",
      },
      {
        id: `doc-${tenderId}-4`,
        documentName: "Work Completion Certificates / Performance Testimonials",
        mandatoryStatus: "Mandatory",
        reason: "Demonstrates required past project experience.",
        sourceReference: "Technical Eligibility Clause 4.2",
      },
      ...requiredCertifications.map((cert, idx) => ({
        id: `doc-${tenderId}-cert-${idx}`,
        documentName: `Valid ${cert} Certificate`,
        mandatoryStatus: "Mandatory" as const,
        reason: `Mandatory statutory qualification standard for ${category}.`,
        sourceReference: `Section 3, Clause 3.${idx + 4}`,
      })),
      {
        id: `doc-${tenderId}-emd`,
        documentName: "EMD Receipt / MSME Udyam Exemption Certificate",
        mandatoryStatus: "Mandatory",
        reason: "Bid security compliance.",
        sourceReference: "ITB Bid Security Terms",
      },
      {
        id: `doc-${tenderId}-poa`,
        documentName: "Power of Attorney for Authorized Signatory",
        mandatoryStatus: "Mandatory",
        reason: "Legal authorization for digital bid submission.",
        sourceReference: "ITB Annexure I",
      },
    ],
    importantDates: {
      publishedDate: "2026-09-01",
      preBidMeetingDate: "2026-09-18 (Online)",
      clarificationDeadline: "2026-09-25 17:00 IST",
      submissionDeadline: `${closingDate} 15:00 IST`,
      technicalOpeningDate: `${closingDate} 15:30 IST`,
      financialOpeningDate: "To be notified after technical qualification",
      sourceReference: "Tender Summary Notice & Timeline Table",
    },
    feesAndEMD: {
      tenderFee: "Standard Portal Processing Fee",
      emdAmount,
      emdExemptionDetails: emdAmount.includes("Exempted")
        ? "Exemption granted for registered MSEs and DPIIT Recognized Startups."
        : "Bank Guarantee or FDR from any Scheduled Commercial Bank in India.",
      paymentModes: "Online portal gateway or Bank Guarantee in specified format.",
      sourceReference: "Bid Security & EMD Clause 2.4",
    },
    riskFlags: [
      {
        id: `rf-${tenderId}-1`,
        severity: "medium",
        title: "Experience Evidence Verification",
        description: "Past experience certificates must be on client letterhead with explicit contact details of verifying authority.",
        sourceReference: "Clause 4.3 — Verification of Credentials",
      },
      {
        id: `rf-${tenderId}-2`,
        severity: "medium",
        title: "Mandatory Statutory Certifications",
        description: `Ensure all stated licenses (${requiredCertifications.join(", ")}) are valid as on the closing date.`,
        sourceReference: "Clause 3.4 — Statutory Registrations",
      },
      {
        id: `rf-${tenderId}-3`,
        severity: "low",
        title: "Digital Signature Certificate (DSC)",
        description: "Class-3 digital signature token with encryption capability is required for portal uploading.",
        sourceReference: "Instructions for Online Bid Submission",
      },
    ],
  };
}
