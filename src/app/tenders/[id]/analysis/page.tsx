import React, { Suspense } from "react";
import { notFound } from "next/navigation";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { DocumentAnalysisView } from "@/components/DocumentAnalysisView";
import { Loader2 } from "lucide-react";

export default async function DocumentAnalysisResultsPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const tender = MOCK_TENDERS.find((t) => t.id === id);

  if (!tender) {
    notFound();
  }

  return (
    <Suspense
      fallback={
        <div className="bg-slate-50 min-h-screen py-16">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3 shadow-sm">
              <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Loading analysis view...
              </p>
            </div>
          </div>
        </div>
      }
    >
      <DocumentAnalysisView tender={tender} />
    </Suspense>
  );
}
