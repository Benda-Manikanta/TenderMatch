import React from "react";
import { notFound } from "next/navigation";
import { MOCK_TENDERS } from "@/data/mockTenders";
import { getActiveProviderStatus } from "@/lib/ai/provider";
import { TenderDetailView } from "@/components/TenderDetailView";

export default async function TenderDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const tender = MOCK_TENDERS.find((t) => t.id === id);

  if (!tender) {
    notFound();
  }

  const providerStatus = getActiveProviderStatus();

  return <TenderDetailView tender={tender} providerStatus={providerStatus} />;
}
