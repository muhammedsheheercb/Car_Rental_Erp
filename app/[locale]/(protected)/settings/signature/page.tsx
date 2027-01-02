import { and, count, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PenTool, Users } from "@/components/erp-icons";
import { SignatureForm } from "@/components/settings-forms";
import { db } from "@/db/client";
import { userSignatures } from "@/db/schema";
import { canManageOtherSignatures, signatureUsers } from "@/features/signatures/service";
import { can, requirePagePermission } from "@/lib/auth";

export default async function SignatureSettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [actor, tSettings] = await Promise.all([
    requirePagePermission(locale, "settings", "read"),
    getTranslations("settings"),
  ]);
  const options = await signatureUsers(actor);
  const optionIds = options.map((u) => u.id);

  const [existing, versionCounts] = optionIds.length
    ? await Promise.all([
        db
          .select({ id: userSignatures.id, userId: userSignatures.userId })
          .from(userSignatures)
          .where(
            and(inArray(userSignatures.userId, optionIds), eq(userSignatures.isCurrent, true)),
          ),
        db
          .select({ userId: userSignatures.userId, total: count() })
          .from(userSignatures)
          .where(inArray(userSignatures.userId, optionIds))
          .groupBy(userSignatures.userId),
      ])
    : [[], []];

  const canEdit = can(actor, "settings", "update");
  const canManageOthers = canManageOtherSignatures(actor);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tSettings("signaturesEyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tSettings("signaturesTitle")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {canManageOthers
              ? tSettings("signaturesSubtitleAdmin")
              : tSettings("signaturesSubtitleSelf")}
          </p>
        </div>
        <Link
          href={`/${locale}/settings` as never}
          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition hover:border-[#C89B4B] hover:bg-[#FDF9F0] sm:text-sm"
        >
          ← {tSettings("backToSettings")}
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start">
        {canEdit ? (
          <SignatureForm
            users={options}
            initialUser={options.find((u) => u.id === actor.id)?.id ?? options[0]?.id ?? ""}
            existing={existing}
          />
        ) : (
          <section className="rounded-2xl border border-[var(--edge)] bg-white p-6 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <h2 className="text-lg font-semibold text-[#0F172A]">
              {tSettings("signatureUnavailableTitle")}
            </h2>
            <p className="mt-2 text-sm text-[#64748B]">{tSettings("signatureUnavailableBody")}</p>
          </section>
        )}

        <aside className="space-y-4">
          <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <div className="flex items-center gap-2.5 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                <PenTool className="h-4 w-4 text-[#8A6830]" />
              </span>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {tSettings("howSignaturesUsed")}
              </h2>
            </div>
            <ul className="list-disc space-y-2 p-5 ps-9 text-xs leading-relaxed text-[#475569] sm:text-sm">
              <li>{tSettings("signatureBullet1")}</li>
              <li>{tSettings("signatureBullet2")}</li>
              <li>{tSettings("signatureBullet3")}</li>
            </ul>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
            <div className="flex items-center gap-2.5 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                <Users className="h-4 w-4 text-[#8A6830]" />
              </span>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {tSettings("configuredAccounts")}
              </h2>
            </div>
            <div className="divide-y divide-[var(--edge)] px-5 py-1 text-sm">
              {options.map((u) => {
                const hasCurrent = existing.some((item) => item.userId === u.id);
                const versions = versionCounts.find((v) => v.userId === u.id)?.total ?? 0;
                return (
                  <div key={u.id} className="flex items-center justify-between gap-2 py-3">
                    <span className="truncate font-medium text-[#0F172A]">{u.name}</span>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        hasCurrent
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      {hasCurrent
                        ? tSettings("savedVersions", { count: versions })
                        : tSettings("notSet")}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
