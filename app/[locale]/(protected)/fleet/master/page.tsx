import { asc, count, eq, ilike, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AddBrandDrawerButton } from "@/components/add-brand-drawer";
import { BrandDeleteButton } from "@/components/brand-delete-button";
import { BrandEditButton } from "@/components/brand-edit-button";
import { MasterSearch } from "@/components/master-search";
import { TrimmedForm, TrimmedSubmitButton } from "@/components/trimmed-form";
import { db } from "@/db/client";
import { vehicleBrands, vehicleModels } from "@/db/schema";
import { can, requirePagePermission } from "@/lib/auth";
import { escapeLikePattern } from "@/lib/validation";
import { createBrandAction } from "../actions";

const PAGE_SIZE = 15;
const MAX_VISIBLE_MODEL_CHIPS = 6;

function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M10 4v12M4 10h12" />
    </svg>
  );
}

function TagIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#8A6830]"
    >
      <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
      <circle cx="7" cy="7" r="1.2" fill="currentColor" />
    </svg>
  );
}

export default async function VehicleMaster({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "fleet", "read");
  const [{ q = "", page = "1" }, tMaster, tFleet, tCommon, tStatus] = await Promise.all([
    searchParams,
    getTranslations("fleet.master"),
    getTranslations("fleet"),
    getTranslations("common"),
    getTranslations("status"),
  ]);
  const currentPage = Math.max(1, Math.min(100000, Number.parseInt(page, 10) || 1));
  const offset = (currentPage - 1) * PAGE_SIZE;
  const trimmedQ = q.trim().slice(0, 120);
  const escapedQ = trimmedQ ? escapeLikePattern(trimmedQ) : "";
  const filter = escapedQ
    ? or(ilike(vehicleBrands.name, `%${escapedQ}%`), ilike(vehicleModels.name, `%${escapedQ}%`))
    : undefined;

  const [records, totalRows, statsRows, modelCountRows] = await Promise.all([
    db
      .select({
        id: vehicleBrands.id,
        name: vehicleBrands.name,
        active: vehicleBrands.isActive,
        models: sql<
          string[]
        >`coalesce(array_agg(${vehicleModels.name} order by ${vehicleModels.name}) filter (where ${vehicleModels.name} is not null), '{}'::text[])`,
      })
      .from(vehicleBrands)
      .leftJoin(vehicleModels, eq(vehicleModels.brandId, vehicleBrands.id))
      .where(filter)
      .groupBy(vehicleBrands.id)
      .orderBy(asc(vehicleBrands.name))
      .limit(PAGE_SIZE)
      .offset(offset),
    db
      .select({ total: sql<number>`count(distinct ${vehicleBrands.id})::int` })
      .from(vehicleBrands)
      .leftJoin(vehicleModels, eq(vehicleModels.brandId, vehicleBrands.id))
      .where(filter),
    db
      .select({
        totalBrands: count(),
        activeBrands: sql<number>`count(*) filter (where ${vehicleBrands.isActive} = true)::int`,
      })
      .from(vehicleBrands),
    db.select({ totalModels: count() }).from(vehicleModels),
  ]);

  const total = Number(totalRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const stats = {
    totalBrands: Number(statsRows[0]?.totalBrands ?? 0),
    activeBrands: Number(statsRows[0]?.activeBrands ?? 0),
    totalModels: Number(modelCountRows[0]?.totalModels ?? 0),
  };

  const pageHref = (nextPage: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    p.set("page", String(nextPage));
    return `/${locale}/fleet/master?${p.toString()}`;
  };

  const canCreate = can(actor, "fleet", "create");
  const canUpdate = can(actor, "fleet", "update");
  const canDelete = can(actor, "fleet", "delete");

  const renderModels = (modelsList: string[]) => {
    if (!modelsList.length) return <span className="text-xs text-[var(--muted)]">—</span>;
    const visible = modelsList.slice(0, MAX_VISIBLE_MODEL_CHIPS);
    const remaining = modelsList.length - visible.length;
    return (
      <div className="flex flex-wrap gap-1.5" title={modelsList.join(", ")}>
        {visible.map((modelName) => (
          <span
            key={modelName}
            className="inline-flex items-center rounded-md border border-[var(--edge)] bg-[#F4F1EA]/70 px-2 py-0.5 text-[11.5px] font-medium text-[#334155]"
          >
            {modelName}
          </span>
        ))}
        {remaining > 0 && (
          <span className="inline-flex items-center rounded-md border border-[#D8B467]/50 bg-[#FAF6EC] px-2 py-0.5 text-[11px] font-semibold text-[#8A6830]">
            {tMaster("moreModels", { count: remaining })}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header matching Rentals style */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tMaster("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#161513] sm:text-3xl">
            {tMaster("title")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">{tMaster("subtitle")}</p>
        </div>

        <div className="grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center sm:pt-1">
          <Link
            href={`/${locale}/fleet` as never}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-sm"
          >
            {tFleet("title")}
          </Link>
          {canCreate && (
            <>
              <AddBrandDrawerButton latestBrandKey={`${stats.totalBrands}:${stats.totalModels}`} />
              <Link
                href={`/${locale}/fleet/new`}
                data-keep-light-text
                className="col-span-2 inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-xl bg-[#161513] px-4 text-xs font-semibold text-[#FAF8F5] shadow-[0_4px_14px_rgba(22,21,19,0.16)] transition-all hover:bg-[#292623] sm:text-sm lg:col-span-1"
              >
                + {tFleet("createVehicle")}
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Compact Summary KPI Row */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-[var(--edge)] bg-white px-3.5 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:px-4">
          <p className="text-[11px] font-medium text-[var(--muted)]">{tMaster("totalBrands")}</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#0F172A] sm:text-xl">
            {stats.totalBrands}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--edge)] bg-white px-3.5 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:px-4">
          <p className="text-[11px] font-medium text-[var(--muted)]">{tMaster("activeBrands")}</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700 sm:text-xl">
            {stats.activeBrands}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--edge)] bg-white px-3.5 py-3 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:px-4">
          <p className="text-[11px] font-medium text-[var(--muted)]">{tMaster("totalModels")}</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[#8A6830] sm:text-xl">
            {stats.totalModels}
          </p>
        </div>
      </div>

      {/* Main Layout: Catalog Card + Sticky Add Brand Card */}
      <div
        className={`grid min-w-0 gap-5 ${canCreate ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}
      >
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--edge)] px-4 py-3.5 sm:px-5 sm:py-4">
            <h2 className="text-base font-semibold text-[#0F172A]">{tMaster("catalogHeading")}</h2>
            <span className="rounded-full border border-[var(--edge)] bg-[var(--raised)] px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[#475569]">
              {total}
            </span>
          </div>

          <div className="border-b border-[var(--edge)] bg-[#FAFBFD] p-3.5 sm:px-5 sm:py-3.5">
            <MasterSearch initialValue={q} placeholder={tMaster("searchPlaceholder")} />
          </div>

          {/* Mobile Cards (Zero Horizontal Scroll) */}
          <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
            {records.map((brand) => {
              const modelsList = Array.isArray(brand.models) ? brand.models : [];
              const initials = brand.name.slice(0, 2).toUpperCase();
              return (
                <article
                  key={brand.id}
                  className={`space-y-3 rounded-xl border border-s-4 border-[var(--edge)] ${
                    brand.active ? "border-s-emerald-600" : "border-s-slate-400"
                  } bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6] text-xs font-bold text-[#8A6830]">
                        {initials}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0F172A]">
                          {brand.name}
                        </p>
                        <p className="text-[11px] tabular-nums text-[var(--muted)]">
                          {modelsList.length} {tMaster("models")}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        brand.active
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          brand.active ? "bg-emerald-600" : "bg-slate-400"
                        }`}
                      />
                      {brand.active ? tStatus("ACTIVE") : tStatus("INACTIVE")}
                    </span>
                  </div>

                  <div className="rounded-xl border border-[var(--edge)] bg-[var(--raised)] p-2.5">
                    {renderModels(modelsList)}
                  </div>

                  {brand.active && (canUpdate || canDelete) && (
                    <div className="flex items-center justify-end gap-1.5 border-t border-[var(--edge)] pt-2.5">
                      {canUpdate && (
                        <BrandEditButton id={brand.id} name={brand.name} models={modelsList} />
                      )}
                      {canDelete && <BrandDeleteButton id={brand.id} />}
                    </div>
                  )}
                </article>
              );
            })}
            {records.length === 0 && (
              <div className="rounded-xl border border-[var(--edge)] bg-white p-8 text-center text-sm text-[var(--muted)]">
                {tMaster("noBrands")}
              </div>
            )}
          </div>

          {/* Desktop & Tablet Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-[var(--edge)] bg-[var(--raised)] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-5 py-3 text-start">
                    {tMaster("brand")}
                  </th>
                  <th scope="col" className="px-3 py-3 text-start">
                    {tMaster("models")}
                  </th>
                  <th scope="col" className="px-3 py-3 text-center">
                    {tCommon("status")}
                  </th>
                  <th scope="col" className="px-5 py-3 text-end">
                    {tCommon("actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--edge)]">
                {records.map((brand) => {
                  const modelsList = Array.isArray(brand.models) ? brand.models : [];
                  const initials = brand.name.slice(0, 2).toUpperCase();
                  return (
                    <tr
                      key={brand.id}
                      className="align-middle transition-colors hover:bg-[#FAF8F4]"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5D3AD] bg-[#FAF4E6] text-[11px] font-bold text-[#8A6830]">
                            {initials}
                          </span>
                          <div>
                            <p className="font-semibold text-[#0F172A]">{brand.name}</p>
                            <p className="text-[11px] tabular-nums text-[var(--muted)]">
                              {modelsList.length} {tMaster("models")}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">{renderModels(modelsList)}</td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            brand.active
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${
                              brand.active ? "bg-emerald-600" : "bg-slate-400"
                            }`}
                          />
                          {brand.active ? tStatus("ACTIVE") : tStatus("INACTIVE")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-end">
                        {brand.active && (canUpdate || canDelete) ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canUpdate && (
                              <BrandEditButton
                                id={brand.id}
                                name={brand.name}
                                models={modelsList}
                              />
                            )}
                            {canDelete && <BrandDeleteButton id={brand.id} />}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {records.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-sm text-[var(--muted)]">
                      {tMaster("noBrands")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {records.length > 0 && (
            <nav
              aria-label={tMaster("title")}
              className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-4 py-3 text-xs sm:px-5 sm:text-sm"
            >
              <span className="tabular-nums text-[var(--muted)]">
                {tCommon("pageOf", { page: currentPage, total: totalPages })}
                <span className="ms-2 text-[11px] opacity-80">
                  ({offset + 1}–{Math.min(offset + records.length, total)} / {total})
                </span>
              </span>
              <div className="flex items-center gap-2">
                {currentPage > 1 ? (
                  <Link
                    href={pageHref(currentPage - 1) as never}
                    className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                  >
                    {tCommon("previous")}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex min-h-9 cursor-not-allowed items-center rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 font-medium text-[#94A3B8]"
                  >
                    {tCommon("previous")}
                  </span>
                )}
                {currentPage < totalPages ? (
                  <Link
                    href={pageHref(currentPage + 1) as never}
                    className="inline-flex min-h-9 items-center rounded-lg border border-[var(--edge)] bg-white px-3 font-medium text-[#1E293B] transition-colors hover:border-[#C89B4B]"
                  >
                    {tCommon("next")}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    className="inline-flex min-h-9 cursor-not-allowed items-center rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-3 font-medium text-[#94A3B8]"
                  >
                    {tCommon("next")}
                  </span>
                )}
              </div>
            </nav>
          )}
        </section>

        {canCreate && (
          <TrimmedForm
            action={createBrandAction}
            schemaName="brandCreate"
            className="hidden h-fit overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)] lg:sticky lg:top-6 lg:block"
          >
            <div className="flex items-center gap-2 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#E5D3AD] bg-[#FAF4E6]">
                <TagIcon />
              </span>
              <h2 className="text-sm font-semibold text-[#0F172A]">{tMaster("addBrand")}</h2>
            </div>

            <div className="space-y-4 p-5">
              <label className="block text-xs font-medium text-[#334155]">
                {tMaster("brandName")}
                <input
                  required
                  maxLength={100}
                  name="name"
                  placeholder="Toyota"
                  className="mt-1.5 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-sm text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20"
                />
              </label>

              <label className="block text-xs font-medium text-[#334155]">
                {tMaster("modelsOnePerLine")}
                <textarea
                  required
                  name="models"
                  placeholder="Camry&#10;Corolla"
                  className="mt-1.5 min-h-32 w-full rounded-xl border border-[var(--edge)] bg-white p-3 text-sm text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20"
                />
              </label>

              <TrimmedSubmitButton
                data-keep-light-text
                className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:text-sm"
              >
                <PlusIcon />
                <span>{tMaster("saveBrand")}</span>
              </TrimmedSubmitButton>
            </div>
          </TrimmedForm>
        )}
      </div>
    </div>
  );
}
