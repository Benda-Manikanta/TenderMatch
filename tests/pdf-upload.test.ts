import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/analyze-tender/route";
import {
  hasPdfMagicSignature,
  MAX_PDF_FILE_SIZE_BYTES,
  validatePdfBuffer,
  validatePdfFileClient,
  validatePdfMetadata,
} from "@/lib/document/pdfValidator";
import {
  extractPdfText,
  PdfNoTextError,
  PdfStructureError,
  verifyPdfStructure,
} from "@/lib/document/pdfExtractor";
import {
  evaluateCertificationRequirement,
  evaluateExperienceRequirement,
  evaluateFinancialRequirement,
} from "@/lib/eligibility";
import { DEFAULT_COMPANY_PROFILE } from "@/data/defaultProfile";

function buildMinimalPdf(streamContent: string | null): Buffer {
  const objects: string[] = [];
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  if (streamContent !== null) {
    objects.push(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n"
    );
    objects.push(
      `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`
    );
    objects.push(
      "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    );
  } else {
    objects.push(
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n"
    );
  }

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf);
}

function makeUploadRequest(options: {
  file?: File | null;
  tenderId?: string;
  companyProfile?: string | null;
  accept?: string;
}): NextRequest {
  const formData = new FormData();
  if (options.file) {
    formData.append("file", options.file);
  }
  if (options.tenderId !== undefined) {
    formData.append("tenderId", options.tenderId);
  }
  if (options.companyProfile !== undefined && options.companyProfile !== null) {
    formData.append("companyProfile", options.companyProfile);
  }

  return new NextRequest("http://localhost:3000/api/analyze-tender", {
    method: "POST",
    headers: options.accept ? { accept: options.accept } : undefined,
    body: formData,
  });
}

test("PDF magic-byte, metadata, and client File validation", async () => {
  const validBytes = new Uint8Array(Buffer.from("%PDF-1.7\n1 0 obj"));
  assert.equal(hasPdfMagicSignature(validBytes), true);

  const bomAndWhitespace = new Uint8Array(
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf, 0x20, 0x0a]), Buffer.from("%PDF-1.4\n")])
  );
  assert.equal(hasPdfMagicSignature(bomAndWhitespace), true);

  // Renamed text or ZIP/DOCX files must fail signature validation even with .pdf extension & MIME
  const fakePdf = new Uint8Array(Buffer.from("PK\x03\x04renamed-docx-content"));
  const sigResult = validatePdfBuffer(fakePdf, {
    name: "renamed.pdf",
    mimeType: "application/pdf",
  });
  assert.equal(sigResult.valid, false);
  assert.equal(sigResult.code, "INVALID_PDF_SIGNATURE");
  assert.equal(sigResult.status, 400);

  // Client File validator rejects renamed files and accepts %PDF- files
  const fakeClientFile = new File([fakePdf], "renamed.pdf", {
    type: "application/pdf",
  });
  const fakeClientRes = await validatePdfFileClient(fakeClientFile);
  assert.equal(fakeClientRes.valid, false);
  assert.equal(fakeClientRes.code, "INVALID_PDF_SIGNATURE");

  const validClientFile = new File([validBytes], "valid.pdf", {
    type: "application/pdf",
  });
  const validClientRes = await validatePdfFileClient(validClientFile);
  assert.equal(validClientRes.valid, true);

  // Wrong extension
  const wrongExt = validatePdfMetadata({
    name: "notes.txt",
    mimeType: "text/plain",
    size: 512,
  });
  assert.equal(wrongExt.valid, false);
  assert.equal(wrongExt.code, "UNSUPPORTED_FILE_TYPE");
  assert.equal(wrongExt.status, 415);

  // Empty file
  const emptyRes = validatePdfBuffer(new Uint8Array(0), {
    name: "empty.pdf",
    mimeType: "application/pdf",
  });
  assert.equal(emptyRes.valid, false);
  assert.equal(emptyRes.code, "EMPTY_FILE");

  // Oversized (> 20 MB)
  const oversized = validatePdfMetadata({
    name: "huge.pdf",
    mimeType: "application/pdf",
    size: MAX_PDF_FILE_SIZE_BYTES + 1,
  });
  assert.equal(oversized.valid, false);
  assert.equal(oversized.code, "FILE_TOO_LARGE");
  assert.equal(oversized.status, 413);
});

test("PDF structure verification and text extraction handle valid, empty/scanned, and corrupted PDFs", async () => {
  const validTextPdf = buildMinimalPdf(
    "BT /F1 12 Tf 72 720 Td (Minimum annual turnover Rs 2.50 Crore) Tj ET"
  );
  const structure = await verifyPdfStructure(validTextPdf);
  assert.equal(structure.totalPages, 1);
  const extracted = await extractPdfText(validTextPdf);
  assert.equal(extracted.hasText, true);
  assert.match(extracted.fullText, /Minimum annual turnover/i);

  const blankPdf = buildMinimalPdf(null);
  const blankStructure = await verifyPdfStructure(blankPdf);
  assert.equal(blankStructure.totalPages, 1);
  await assert.rejects(() => extractPdfText(blankPdf), PdfNoTextError);

  const corruptedPdf = Buffer.from("%PDF-1.4\nnot-a-valid-xref-table");
  await assert.rejects(() => verifyPdfStructure(corruptedPdf), PdfStructureError);
});

test("POST /api/analyze-tender handles missing/guest profiles without error or fabricated data", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  process.env.DOCUMENT_ANALYSIS_PROVIDER = "mock";

  try {
    const validPdf = buildMinimalPdf(
      "BT /F1 12 Tf 72 720 Td (Tender RFP Eligibility Criteria Clause 3.1) Tj ET"
    );

    for (const profileArg of [undefined, "", "null"]) {
      const file = new File([new Uint8Array(validPdf)], "tender-rfp.pdf", {
        type: "application/pdf",
      });
      const req = makeUploadRequest({
        file,
        tenderId: "tender-001",
        companyProfile: profileArg,
      });

      const res = await POST(req);
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        success: boolean;
        analysis: {
          financialRequirements: Array<{ status: string; companyValue?: string }>;
          legalRegistrationRequirements: Array<{ status: string; companyValue?: string }>;
          sideBySideComparison: Array<{ yourProfile: string; status: string }>;
        };
      };

      assert.equal(body.success, true);
      assert.equal(body.analysis.financialRequirements[0].status, "not_available");
      assert.equal(
        body.analysis.legalRegistrationRequirements[0].status,
        "not_available"
      );
      assert.equal(body.analysis.sideBySideComparison[0].yourProfile, "Not configured");
    }
  } finally {
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
  }
});

test("POST /api/analyze-tender succeeds with valid PDF and streams genuine stage events", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  process.env.DOCUMENT_ANALYSIS_PROVIDER = "mock";

  try {
    const validPdf = buildMinimalPdf(
      "BT /F1 12 Tf 72 720 Td (Valid NIC RFP Document Content) Tj ET"
    );
    const file = new File([new Uint8Array(validPdf)], "nic-rfp.pdf", {
      type: "application/pdf",
    });

    const req = makeUploadRequest({
      file,
      tenderId: "tender-001",
      companyProfile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
      accept: "application/x-ndjson",
    });

    const res = await POST(req);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /application\/x-ndjson/);

    const text = await res.text();
    const events = text
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { stage: string; analysis?: { tenderId: string } });

    assert.deepEqual(
      events.map((e) => e.stage),
      ["extracting", "analyzing", "completed"]
    );
    assert.equal(events[2].analysis?.tenderId, "tender-001");
  } finally {
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
  }
});

test("POST /api/analyze-tender rejects invalid signature, corrupted PDF, oversized PDF, and malformed profile", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  process.env.DOCUMENT_ANALYSIS_PROVIDER = "mock";

  try {
    // 1. Invalid PDF signature (renamed text file claiming application/pdf)
    const renamedFile = new File([Buffer.from("plain text masquerading as pdf")], "fake.pdf", {
      type: "application/pdf",
    });
    const badSigRes = await POST(
      makeUploadRequest({
        file: renamedFile,
        tenderId: "tender-001",
        companyProfile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
      })
    );
    assert.equal(badSigRes.status, 400);
    const badSigBody = (await badSigRes.json()) as { code: string; error: string };
    assert.equal(badSigBody.code, "INVALID_PDF_SIGNATURE");
    assert.match(badSigBody.error, /%PDF-/);

    // 2. Corrupted PDF structure (valid header, invalid body)
    const corruptedFile = new File([Buffer.from("%PDF-1.4\ncorrupted-body")], "corrupt.pdf", {
      type: "application/pdf",
    });
    const corruptRes = await POST(
      makeUploadRequest({
        file: corruptedFile,
        tenderId: "tender-001",
        companyProfile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
      })
    );
    assert.equal(corruptRes.status, 400);
    const corruptBody = (await corruptRes.json()) as { code: string };
    assert.equal(corruptBody.code, "CORRUPTED_PDF");

    // 3. Oversized PDF (> 20 MB)
    const oversizedBytes = new Uint8Array(MAX_PDF_FILE_SIZE_BYTES + 1);
    oversizedBytes.set(Buffer.from("%PDF-1.4\n"), 0);
    const hugeFile = new File([oversizedBytes], "oversized.pdf", {
      type: "application/pdf",
    });
    const hugeRes = await POST(
      makeUploadRequest({
        file: hugeFile,
        tenderId: "tender-001",
        companyProfile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
      })
    );
    assert.equal(hugeRes.status, 413);
    const hugeBody = (await hugeRes.json()) as { code: string; error: string };
    assert.equal(hugeBody.code, "FILE_TOO_LARGE");
    assert.match(hugeBody.error, /20 MB/);

    // 4. Malformed companyProfile JSON
    const validPdf = buildMinimalPdf("BT /F1 12 Tf 72 720 Td (Valid PDF) Tj ET");
    const validFile = new File([new Uint8Array(validPdf)], "valid.pdf", {
      type: "application/pdf",
    });
    const badProfileRes = await POST(
      makeUploadRequest({
        file: validFile,
        tenderId: "tender-001",
        companyProfile: "[1, 2, 3]",
      })
    );
    assert.equal(badProfileRes.status, 400);
    const badProfileBody = (await badProfileRes.json()) as { code: string };
    assert.equal(badProfileBody.code, "INVALID_COMPANY_PROFILE");
  } finally {
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
  }
});

test("POST /api/analyze-tender handles processing failures cleanly without leaking secrets or env vars", async () => {
  const prevProvider = process.env.DOCUMENT_ANALYSIS_PROVIDER;
  const prevKey = process.env.AI_API_KEY;
  const prevOpenAiKey = process.env.OPENAI_API_KEY;

  try {
    // Case A: Missing server API key in live AI mode
    process.env.DOCUMENT_ANALYSIS_PROVIDER = "openai";
    delete process.env.AI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const validPdf = buildMinimalPdf("BT /F1 12 Tf 72 720 Td (Valid PDF) Tj ET");
    const fileA = new File([new Uint8Array(validPdf)], "valid.pdf", {
      type: "application/pdf",
    });
    const resA = await POST(
      makeUploadRequest({
        file: fileA,
        tenderId: "tender-001",
        companyProfile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
      })
    );
    assert.equal(resA.status, 503);
    const rawBodyA = await resA.text();
    assert.doesNotMatch(rawBodyA, /AI_API_KEY|OPENAI_API_KEY|DOCUMENT_ANALYSIS_PROVIDER/i);
    const bodyA = JSON.parse(rawBodyA) as { code: string };
    assert.equal(bodyA.code, "AI_SERVICE_UNAVAILABLE");

    // Case B: Extraction failure on scanned/empty PDF inside streaming mode (no external OpenAI call needed)
    process.env.AI_API_KEY = "dummy-test-token-do-not-leak";
    const blankPdf = buildMinimalPdf(null);
    const fileB = new File([new Uint8Array(blankPdf)], "scanned.pdf", {
      type: "application/pdf",
    });
    const resB = await POST(
      makeUploadRequest({
        file: fileB,
        tenderId: "tender-001",
        companyProfile: JSON.stringify(DEFAULT_COMPANY_PROFILE),
        accept: "application/x-ndjson",
      })
    );
    assert.equal(resB.status, 200);
    const streamText = await resB.text();
    assert.doesNotMatch(streamText, /dummy-test-token|AI_API_KEY|OPENAI_API_KEY/i);
    const events = streamText
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l) as { stage: string; code?: string; status?: number });
    assert.equal(events[0].stage, "extracting");
    const failedEvent = events[events.length - 1];
    assert.equal(failedEvent.stage, "failed");
    assert.equal(failedEvent.code, "PDF_TEXT_EXTRACTION_FAILED");
    assert.equal(failedEvent.status, 422);
  } finally {
    if (prevProvider === undefined) delete process.env.DOCUMENT_ANALYSIS_PROVIDER;
    else process.env.DOCUMENT_ANALYSIS_PROVIDER = prevProvider;
    if (prevKey === undefined) delete process.env.AI_API_KEY;
    else process.env.AI_API_KEY = prevKey;
    if (prevOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevOpenAiKey;
  }
});

test("Task 1 eligibility calculations remain unchanged", () => {
  assert.equal(
    evaluateFinancialRequirement(
      { requirementText: "Minimum turnover of ₹18.00 Crore", extractedValue: "₹18.00 Crore" },
      DEFAULT_COMPANY_PROFILE
    ).status,
    "not_matched"
  );
  assert.equal(
    evaluateExperienceRequirement(
      { requirementText: "Minimum 3 years operational experience", extractedValue: "3 Years" },
      DEFAULT_COMPANY_PROFILE
    ).status,
    "matched"
  );
  assert.equal(
    evaluateCertificationRequirement(
      { requirementText: "ISO 27001 Mandatory", extractedValue: "ISO 27001" },
      DEFAULT_COMPANY_PROFILE
    ).status,
    "not_matched"
  );
});
