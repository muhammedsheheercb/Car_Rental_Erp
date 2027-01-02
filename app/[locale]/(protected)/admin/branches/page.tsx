import { desc, inArray, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { AddBranchDrawerButton } from "@/components/add-branch-drawer";
import { BranchActions } from "@/components/branch-actions";
import { BranchCodePreview } from "@/components/branch-code-preview";
import { Building2, MapPin, Plus } from "@/components/erp-icons";
import { TrimmedForm, TrimmedSubmitButton } from "@/components/trimmed-form";
import { db } from "@/db/client";
import { branches } from "@/db/schema";
import { requirePagePermission } from "@/lib/auth";
import { createBranchAction } from "../actions";

export default async function BranchesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "branches", "read");
  const [tAdmin, tCommon, tStatus, records] = await Promise.all([
    getTranslations("admin"),
    getTranslations("common"),
    getTranslations("status"),
    db
      .select()
      .from(branches)
      .where(
        actor.role === "SUPER_ADMIN"
          ? undefined
          : actor.branchIds.length
            ? inArray(branches.id, actor.branchIds)
            : sql`false`,
      )
      .orderBy(desc(branches.createdAt)),
  ]);

  const latestBranchKey = `${records.length}:${records[0]?.id ?? ""}`;
  const isSuperAdmin = actor.role === "SUPER_ADMIN";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tAdmin("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tAdmin("branchesTitle")}
          </h1>
        </div>
        {isSuperAdmin && <AddBranchDrawerButton latestBranchKey={latestBranchKey} />}
      </div>

      <div
        className={`grid min-w-0 gap-6 ${isSuperAdmin ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
      >
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Building2 aria-hidden="true" className="h-4 w-4 text-[#8A6830]" />
              <span className="text-sm font-semibold text-[#0F172A]">
                {tAdmin("branchesTitle")}
              </span>
            </div>
            <span className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 py-0.5 text-xs font-semibold text-[#475569]">
              {records.length}
            </span>
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-[44rem] w-full text-start text-sm">
              <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
                <tr>
                  <th scope="col" className="px-5 py-3 text-start">
                    {tAdmin("branchCol")}
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    {tAdmin("locationCol")}
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    {tAdmin("codeCol")}
                  </th>
                  <th scope="col" className="px-4 py-3 text-center">
                    {tCommon("status")}
                  </th>
                  <th scope="col" className="px-5 py-3 text-start">
                    {tCommon("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--edge)]">
                {records.map((branch) => (
                  <tr key={branch.id} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                    <td className="break-words px-5 py-3.5 font-semibold text-[#0F172A]">
                      {branch.name}
                    </td>
                    <td className="break-words px-4 py-3.5 text-[#475569]">{branch.location}</td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md border border-[#E6D5B8] bg-[#FDF9F0] px-2 py-0.5 font-mono text-xs font-semibold text-[#8A6420]">
                        {branch.code}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          branch.isActive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        {branch.isActive ? tStatus("ACTIVE") : tStatus("INACTIVE")}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-start">
                      {branch.isActive && isSuperAdmin && <BranchActions branch={branch} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
            {records.map((branch) => (
              <div
                key={branch.id}
                className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${
                  branch.isActive ? "border-s-emerald-500" : "border-s-slate-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F172A]">{branch.name}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-[#64748B]">
                      <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{branch.location}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        branch.isActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      {branch.isActive ? tStatus("ACTIVE") : tStatus("INACTIVE")}
                    </span>
                    <span className="rounded-md border border-[#E6D5B8] bg-[#FDF9F0] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#8A6420]">
                      {branch.code}
                    </span>
                  </div>
                </div>
                {branch.isActive && isSuperAdmin && (
                  <div className="mt-3 overflow-x-auto border-t border-[#EEF2F6] pt-3">
                    <BranchActions branch={branch} />
                  </div>
                )}
              </div>
            ))}
          </div>

          {!records.length && (
            <p className="p-8 text-center text-sm text-[#64748B]">{tAdmin("noBranches")}</p>
          )}
        </section>

        {/* Desktop Sticky Create Form */}
        {isSuperAdmin && (
          <TrimmedForm
            action={createBranchAction}
            schemaName="branchCreate"
            className="hidden h-fit rounded-2xl border border-[var(--edge)] bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.04)] lg:sticky lg:top-6 lg:block"
          >
            <div className="flex items-center gap-2.5 border-b border-[#EEF2F6] pb-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                <Building2 aria-hidden="true" className="h-4 w-4 text-[#8A6830]" />
              </span>
              <h2 className="text-base font-semibold text-[#0F172A]">{tAdmin("newBranch")}</h2>
            </div>
            <BranchCodePreview />
            <label className="mt-4 block text-xs font-medium text-[#334155]">
              {tAdmin("locationCol")}
              <input
                name="location"
                required
                minLength={2}
                maxLength={120}
                className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] transition-colors focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              />
            </label>
            <TrimmedSubmitButton
              data-keep-light-text
              className="mt-6 min-h-11 w-full rounded-xl bg-[#9A742E] text-sm font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition hover:bg-[#846224]"
            >
              <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{tAdmin("createBranch")}</span>
            </TrimmedSubmitButton>
          </TrimmedForm>
        )}
      </div>
    </div>
  );
}
