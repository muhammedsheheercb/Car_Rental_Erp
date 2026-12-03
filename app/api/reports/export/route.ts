import { z } from "zod";
import {
  formatReportCsvFilename,
  PAYMENT_MODES,
  REPORT_CATALOG,
  REPORT_SLUGS,
  type ReportSlug,
  serializeReportCsv,
} from "@/features/reports/definitions";
import { loadReport } from "@/features/reports/service";
import { can, getIdentity } from "@/lib/auth";
import { sanitizeIntlKey } from "@/lib/i18n-helpers";
import { isValidIsoDateString } from "@/lib/validation";
import arMessages from "@/messages/ar.json";

// biome-ignore lint/suspicious/noControlCharactersInRegex: reject ASCII control characters in export search query
const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]/;

const exportQuerySchema = z.object({
  locale: z.enum(["en", "ar"]).default("en"),
  report: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .pipe(z.enum(REPORT_SLUGS))
    .optional(),
  q: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !CONTROL_CHARS_REGEX.test(v), "Invalid search query.")
    .optional(),
  branchId: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || z.uuid().safeParse(v).success, "Invalid branch identifier."),
  status: z.string().trim().max(40).optional(),
  paymentMode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .optional()
    .refine(
      (v) => !v || v === "ALL" || (PAYMENT_MODES as readonly string[]).includes(v),
      "Invalid payment mode.",
    ),
  from: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidIsoDateString(v), "Invalid start date."),
  to: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || isValidIsoDateString(v), "Invalid end date."),
});

const arReportColumns = arMessages.reports.columns as Record<string, string>;

export async function GET(request: Request) {
  const actor = await getIdentity();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  if (actor.mustChangePassword) return new Response("Password change required", { status: 403 });
  if (!can(actor, "reports", "read") || !can(actor, "reports", "export")) {
    return new Response("Forbidden", { status: 403 });
  }

  const sp = new URL(request.url).searchParams;
  const parsed = exportQuerySchema.safeParse({
    locale: sp.get("locale") ?? undefined,
    report: sp.get("report") ?? undefined,
    q: sp.get("q") ?? undefined,
    branchId: sp.get("branchId") ?? undefined,
    status: sp.get("status") ?? undefined,
    paymentMode: sp.get("paymentMode") ?? undefined,
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
  });
  if (!parsed.success) {
    return new Response(parsed.error.issues[0]?.message ?? "Invalid export parameters.", {
      status: 400,
    });
  }

  const slug: ReportSlug = parsed.data.report ?? "vehicle-list";
  const def = REPORT_CATALOG[slug];
  const rawStatus = parsed.data.status?.toUpperCase();
  if (
    rawStatus &&
    rawStatus !== "ALL" &&
    (!def.supportsStatus || !def.statusOptions.some((opt) => opt.value === rawStatus))
  ) {
    return new Response("Invalid status filter for this report.", { status: 400 });
  }

  if (
    parsed.data.branchId &&
    actor.role !== "SUPER_ADMIN" &&
    !actor.branchIds.includes(parsed.data.branchId)
  ) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const data = await loadReport(
      actor,
      parsed.data.locale,
      {
        report: slug,
        q: parsed.data.q || undefined,
        branchId: parsed.data.branchId || undefined,
        status: rawStatus || undefined,
        paymentMode: parsed.data.paymentMode || undefined,
        from: parsed.data.from || undefined,
        to: parsed.data.to || undefined,
      },
      "export",
    );

    const columns =
      parsed.data.locale === "ar"
        ? data.columns.map((col) => ({
            ...col,
            label: arReportColumns[sanitizeIntlKey(col.label)] ?? col.label,
          }))
        : data.columns;

    const csv = serializeReportCsv(columns, data.rows);
    const filename = formatReportCsvFilename(data.definition.slug);

    const headers: Record<string, string> = {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    };
    if (data.truncated) {
      headers["X-Export-Truncated"] = "true";
      headers["X-Export-Total-Rows"] = String(data.totalRows);
    }

    return new Response(csv, {
      status: 200,
      headers,
    });
  } catch {
    return new Response("Failed to generate report export.", { status: 500 });
  }
}
