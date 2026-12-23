import { notFound } from "next/navigation";
import { PrintDocument } from "@/components/print-document";
import { loadDocument } from "@/features/documents/service";
import { documentTermsSettings } from "@/features/documents/settings";
import { requireIdentity } from "@/lib/auth";
export default async function DocumentPage({
  params,
}: {
  params: Promise<{ locale: string; kind: string; id: string }>;
}) {
  const { locale, kind, id } = await params;
  const actor = await requireIdentity({ locale });
  const [document, docTerms] = await Promise.all([
    loadDocument(kind, id, actor),
    documentTermsSettings(),
  ]);
  if (!document) notFound();
  return <PrintDocument document={{ ...document, terms: docTerms.termsText }} />;
}
