import { notFound } from "next/navigation";
import { PrintDocument } from "@/components/print-document";
import { loadDocument } from "@/features/documents/service";
import { requireIdentity } from "@/lib/auth";
export default async function DocumentPage({
  params,
}: {
  params: Promise<{ locale: string; kind: string; id: string }>;
}) {
  const { locale, kind, id } = await params;
  const actor = await requireIdentity({ locale });
  const document = await loadDocument(kind, id, actor);
  if (!document) notFound();
  return <PrintDocument document={document} />;
}
