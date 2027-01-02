import { and, eq, inArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Bell, FileText, Globe, Lock, PenTool, User } from "@/components/erp-icons";
import { ChangePasswordForm, PreferencesForm } from "@/components/settings-account-forms";
import { AlertSettingsForm, DocumentTermsForm } from "@/components/settings-forms";
import { db } from "@/db/client";
import { branches, userSignatures } from "@/db/schema";
import { documentTermsSettings } from "@/features/documents/settings";
import { fleetAlertSettings } from "@/features/maintenance/settings";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { userPreferencesSchema } from "@/lib/validation";

export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "settings", "read");

  const [
    policy,
    docTerms,
    assignedBranches,
    ownSignatureRows,
    cookieStore,
    tSettings,
    tAdmin,
    tAuth,
    tCommon,
    tStatus,
    tNav,
  ] = await Promise.all([
    fleetAlertSettings(),
    documentTermsSettings(),
    db
      .select({
        id: branches.id,
        name: branches.name,
        code: branches.code,
        location: branches.location,
      })
      .from(branches)
      .where(
        and(
          eq(branches.isActive, true),
          actor.role === "SUPER_ADMIN"
            ? undefined
            : actor.branchIds.length
              ? inArray(branches.id, actor.branchIds)
              : sql`false`,
        ),
      ),
    db
      .select({ id: userSignatures.id, createdAt: userSignatures.createdAt })
      .from(userSignatures)
      .where(and(eq(userSignatures.userId, actor.id), eq(userSignatures.isCurrent, true)))
      .limit(1),
    cookies(),
    getTranslations("settings"),
    getTranslations("admin"),
    getTranslations("auth"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("nav"),
  ]);

  let preferences: { tableDensity: "comfortable" | "compact"; dateFormat: "DMY" | "YMD" } = {
    tableDensity: "comfortable",
    dateFormat: "DMY",
  };
  const rawPrefs = cookieStore.get("muscat_cars_prefs")?.value;
  if (rawPrefs) {
    try {
      const parsed = userPreferencesSchema.safeParse(JSON.parse(rawPrefs));
      if (parsed.success) preferences = parsed.data;
    } catch {
      /* ignore malformed preference cookie */
    }
  }

  const ownSignature = ownSignatureRows[0] ?? null;
  const canEditSystem =
    ["ADMIN", "SUPER_ADMIN"].includes(actor.role) && can(actor, "settings", "update");

  const sections = [
    { id: "profile", label: tSettings("profileTitle"), Icon: User },
    { id: "security", label: tSettings("changePasswordTitle"), Icon: Lock },
    { id: "preferences", label: tSettings("languagePrefsTitle"), Icon: Globe },
    { id: "alerts", label: tSettings("alertThresholdsTitle"), Icon: Bell },
    { id: "terms", label: tSettings("documentTermsTitle"), Icon: FileText },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tSettings("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tSettings("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tSettings("subtitle")}</p>
        </div>
        <Link
          href={`/${locale}/settings/signature` as never}
          data-keep-light-text
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition hover:bg-[#846224] sm:text-sm"
        >
          <PenTool className="h-4 w-4 shrink-0" />
          <span>{tSettings("signatureButton")}</span>
        </Link>
      </div>

      {/* Classic Settings Layout: Left Sticky Section Rail + Right Content Stack */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
        <nav
          aria-label={tSettings("title")}
          className="flex gap-2 overflow-x-auto pb-1 lg:sticky lg:top-6 lg:flex-col lg:gap-1 lg:overflow-visible lg:rounded-2xl lg:border lg:border-[var(--edge)] lg:bg-white lg:p-2.5 lg:shadow-[0_6px_24px_rgba(15,23,42,0.04)]"
        >
          {sections.map(({ id, label, Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex shrink-0 items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#334155] transition hover:border-[#C89B4B]/60 hover:bg-[#FDF9F0] hover:text-[#0F172A] lg:w-full lg:border-transparent lg:bg-transparent lg:px-3 lg:py-2.5 lg:text-[13px]"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#8A6830]" />
              <span className="truncate">{label}</span>
            </a>
          ))}
        </nav>

        <div className="min-w-0 space-y-6">
          {/* 1. Profile & Digital Signature */}
          <section
            id="profile"
            className="scroll-mt-20 overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]"
          >
            <div className="flex items-start gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
              <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                <User className="h-4 w-4 text-[#8A6830]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  {tSettings("profileTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">{tSettings("profileSubtitle")}</p>
              </div>
            </div>

            <div className="space-y-5 p-5">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {tAdmin("displayName")}
                  </dt>
                  <dd className="mt-1 font-semibold text-[#0F172A]">{actor.displayName}</dd>
                </div>
                <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {tAuth("username")}
                  </dt>
                  <dd className="mt-1 font-mono font-medium text-[#0F172A]">{actor.username}</dd>
                </div>
                <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {tAdmin("roleCol")}
                  </dt>
                  <dd className="mt-1">
                    <span className="inline-flex rounded-full border border-[#E5D3AD] bg-[#FDF9F0] px-2.5 py-0.5 text-xs font-semibold text-[#8A6420]">
                      {translateStatus(tStatus, actor.role)}
                    </span>
                  </dd>
                </div>
                <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-3.5">
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {tSettings("branchScope")}
                  </dt>
                  <dd className="mt-1 font-medium text-[#0F172A]">
                    {actor.role === "SUPER_ADMIN"
                      ? tSettings("allActiveBranches", { count: assignedBranches.length })
                      : tSettings("assignedBranches", { count: assignedBranches.length })}
                  </dd>
                </div>
              </dl>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                  {tSettings("permittedBranches")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {assignedBranches.map((branch) => (
                    <span
                      key={branch.id}
                      className="rounded-lg border border-[#E2E8F0] bg-[#FAFBFD] px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-[#0F172A]">{branch.name}</span> ·{" "}
                      <span className="font-mono text-[#64748B]">{branch.code}</span>
                    </span>
                  ))}
                  {!assignedBranches.length && (
                    <span className="text-xs text-[#64748B]">
                      {tSettings("noBranchesAssigned")}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-[#E5D3AD]/60 bg-[#FDF9F0] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {tSettings("digitalSignature")}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {ownSignature
                      ? tSettings("signatureConfigured")
                      : tSettings("signatureMissing")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {ownSignature && (
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-1.5">
                      {/* biome-ignore lint/performance/noImgElement: authenticated private signature preview */}
                      <img
                        src={`/api/user-signatures/${ownSignature.id}`}
                        alt={tSettings("digitalSignature")}
                        className="h-10 w-24 object-contain"
                      />
                    </div>
                  )}
                  <Link
                    href={`/${locale}/settings/signature` as never}
                    className="inline-flex min-h-9 items-center rounded-xl border border-[#D8B467] bg-white px-3.5 text-xs font-semibold text-[#7A5922] transition hover:bg-[#F7EEDB]"
                  >
                    {ownSignature ? tSettings("manage") : tSettings("setUp")}
                  </Link>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Security / Password */}
          <div id="security" className="scroll-mt-20">
            <ChangePasswordForm />
          </div>

          {/* 3. Language & Display Preferences */}
          <div id="preferences" className="scroll-mt-20">
            <PreferencesForm locale={locale} initialPreferences={preferences} />
          </div>

          {/* 4. Fleet Alert Thresholds */}
          <div id="alerts" className="scroll-mt-20">
            {canEditSystem ? (
              <AlertSettingsForm
                nearServiceKm={policy.nearServiceKm}
                expirySoonDays={policy.expirySoonDays}
              />
            ) : (
              <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
                <div className="flex items-start gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                    <Bell className="h-4 w-4 text-[#8A6830]" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-[#0F172A]">
                      {tSettings("alertThresholdsReadonlyTitle")}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {tSettings("alertThresholdsAdminNote")}
                    </p>
                  </div>
                </div>
                <dl className="grid gap-3 p-5 text-sm sm:grid-cols-2">
                  <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-3.5">
                    <dt className="text-xs font-medium text-[#64748B]">{tNav("nearToService")}</dt>
                    <dd className="mt-1 font-mono text-lg font-bold text-[#0F172A]">
                      {policy.nearServiceKm.toLocaleString()} {tCommon("km")}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-3.5">
                    <dt className="text-xs font-medium text-[#64748B]">
                      {tStatus("EXPIRING_SOON")}
                    </dt>
                    <dd className="mt-1 font-mono text-lg font-bold text-[#0F172A]">
                      {policy.expirySoonDays} {tCommon("days")}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </div>

          {/* 5. Document Terms & Conditions */}
          <div id="terms" className="scroll-mt-20">
            {canEditSystem ? (
              <DocumentTermsForm initialTerms={docTerms.termsText} />
            ) : (
              <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
                <div className="flex items-start gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                    <FileText className="h-4 w-4 text-[#8A6830]" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-[#0F172A]">
                      {tSettings("documentTermsTitle")}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {tSettings("documentTermsReadonlyNote")}
                    </p>
                  </div>
                </div>
                <div className="p-5">
                  <div className="whitespace-pre-line rounded-xl border border-[#EEF2F6] bg-[#FAFBFD] p-4 text-xs leading-relaxed text-[#475569]">
                    {docTerms.termsText}
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
