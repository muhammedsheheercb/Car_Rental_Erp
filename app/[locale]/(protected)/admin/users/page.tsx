import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AddUserDrawerButton } from "@/components/add-user-drawer";
import { Plus, Search } from "@/components/erp-icons";
import { TrimmedForm, TrimmedSubmitButton } from "@/components/trimmed-form";
import { UserActions } from "@/components/user-actions";
import { UserPermissionsGrid } from "@/components/user-permissions-grid";
import { db } from "@/db/client";
import { branches, roles, userBranches, userPermissions, userRoles, users } from "@/db/schema";
import { allowedRolesForActor, canManageUserTarget, type UserRole } from "@/features/admin/users";
import { can, requirePagePermission } from "@/lib/auth";
import { translateStatus } from "@/lib/i18n-helpers";
import { escapeLikePattern } from "@/lib/validation";
import { createUserAction } from "../actions";

const PAGE_SIZE = 15;

function userInitials(displayName: string) {
  return (
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U"
  );
}

export default async function UsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; role?: string; status?: string; page?: string }>;
}) {
  const { locale } = await params;
  const actor = await requirePagePermission(locale, "users", "read");
  const [query, tAdmin, tCommon, tStatus, tAuth] = await Promise.all([
    searchParams,
    getTranslations("admin"),
    getTranslations("common"),
    getTranslations("status"),
    getTranslations("auth"),
  ]);
  const q = (query.q ?? "").trim().slice(0, 120);
  const escapedQ = q ? `%${escapeLikePattern(q)}%` : "";
  const roleFilter = ["SUPER_ADMIN", "ADMIN", "USER"].includes(query.role ?? "")
    ? (query.role as UserRole)
    : "";
  const statusFilter = ["active", "inactive"].includes(query.status ?? "")
    ? (query.status as "active" | "inactive")
    : "";
  const page = Math.min(100000, Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1));

  const actorScope =
    actor.role === "SUPER_ADMIN"
      ? undefined
      : and(
          sql`coalesce(${roles.name}::text, 'USER') <> 'SUPER_ADMIN'`,
          or(
            eq(users.id, actor.id),
            actor.branchIds.length
              ? sql`exists(select 1 from ${userBranches} where ${userBranches.userId} = ${users.id} and ${userBranches.branchId} in (${sql.join(
                  actor.branchIds.map((id) => sql`${id}`),
                  sql`, `,
                )}))`
              : eq(users.id, actor.id),
          ),
        );

  const where = and(
    actorScope,
    escapedQ ? or(ilike(users.displayName, escapedQ), ilike(users.username, escapedQ)) : undefined,
    roleFilter ? eq(roles.name, roleFilter) : undefined,
    statusFilter === "active"
      ? eq(users.isActive, true)
      : statusFilter === "inactive"
        ? eq(users.isActive, false)
        : undefined,
  );

  const [records, totalRows, summaryRows, branchRows] = await Promise.all([
    db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        isActive: users.isActive,
        role: roles.name,
      })
      .from(users)
      .leftJoin(userRoles, eq(userRoles.userId, users.id))
      .leftJoin(roles, eq(userRoles.roleId, roles.id))
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ count: count() })
      .from(users)
      .leftJoin(userRoles, eq(userRoles.userId, users.id))
      .leftJoin(roles, eq(userRoles.roleId, roles.id))
      .where(where),
    db
      .select({
        total: count(),
        active: sql<number>`count(*) filter (where ${users.isActive} = true)::int`,
        inactive: sql<number>`count(*) filter (where ${users.isActive} = false)::int`,
        admins: sql<number>`count(*) filter (where coalesce(${roles.name}::text, 'USER') in ('SUPER_ADMIN', 'ADMIN'))::int`,
      })
      .from(users)
      .leftJoin(userRoles, eq(userRoles.userId, users.id))
      .leftJoin(roles, eq(userRoles.roleId, roles.id))
      .where(actorScope),
    db
      .select({ id: branches.id, name: branches.name, code: branches.code })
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
  ]);

  const userIds = records.map((row) => row.id);
  const [branchAssignments, permissionAssignments] = userIds.length
    ? await Promise.all([
        db
          .select({
            userId: userBranches.userId,
            branchId: branches.id,
            branchName: branches.name,
            branchCode: branches.code,
          })
          .from(userBranches)
          .innerJoin(branches, eq(branches.id, userBranches.branchId))
          .where(inArray(userBranches.userId, userIds)),
        db
          .select({
            userId: userPermissions.userId,
            module: userPermissions.module,
            action: userPermissions.action,
          })
          .from(userPermissions)
          .where(and(inArray(userPermissions.userId, userIds), eq(userPermissions.granted, true))),
      ])
    : [[], []];

  const total = totalRows[0]?.count ?? 0;
  const stats = summaryRows[0] ?? { total: 0, active: 0, inactive: 0, admins: 0 };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const startItem = total > 0 ? (page - 1) * PAGE_SIZE + 1 : 0;
  const endItem = Math.min(page * PAGE_SIZE, total);
  const assignableRoles = allowedRolesForActor(actor.role);
  const assignablePermissions = actor.role === "SUPER_ADMIN" ? undefined : [...actor.permissions];
  const canCreate = can(actor, "users", "create");
  const canUpdate = can(actor, "users", "update");
  const canDelete = can(actor, "users", "delete");
  const latestUserKey = `${total}:${records[0]?.id ?? ""}`;

  const hrefWith = (overrides: { status?: string; role?: string; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const nextRole = overrides.role ?? roleFilter;
    const nextStatus = overrides.status ?? statusFilter;
    if (nextRole) p.set("role", nextRole);
    if (nextStatus) p.set("status", nextStatus);
    if (overrides.page && overrides.page > 1) p.set("page", String(overrides.page));
    return `/${locale}/admin/users${p.size ? `?${p.toString()}` : ""}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#9A7B4F]">
            {tAdmin("eyebrow")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A] sm:text-3xl">
            {tAdmin("usersTitle")}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)] sm:text-sm">
            {actor.role === "SUPER_ADMIN"
              ? tAdmin("usersSubtitleAll")
              : tAdmin("usersSubtitleScoped")}
          </p>
        </div>
        {canCreate && (
          <AddUserDrawerButton latestUserKey={latestUserKey}>
            <TrimmedForm action={createUserAction} schemaName="userCreate" className="space-y-4">
              <p className="text-xs text-[#64748B]">{tAdmin("newUserNote")}</p>

              <div className="space-y-3.5 rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[#334155]">
                    {tAdmin("displayName")}
                    <input
                      name="displayName"
                      required
                      aria-required="true"
                      maxLength={120}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#334155]">
                    {tAuth("username")}
                    <input
                      name="username"
                      required
                      aria-required="true"
                      minLength={3}
                      maxLength={64}
                      pattern="[A-Za-z0-9._\-]{3,64}"
                      autoComplete="off"
                      placeholder={tAdmin("usernamePlaceholder")}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
                    />
                  </label>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[#334155]">
                    {tAdmin("initialPassword")}
                    <input
                      name="initialPassword"
                      type="password"
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      required
                      placeholder={tAdmin("minPasswordPlaceholder")}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
                    />
                  </label>
                  <label className="block text-xs font-medium text-[#334155]">
                    {tAdmin("roleCol")}
                    <select
                      name="role"
                      required
                      aria-required="true"
                      defaultValue={assignableRoles.includes("USER") ? "USER" : assignableRoles[0]}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
                    >
                      {assignableRoles.map((role) => (
                        <option key={role} value={role}>
                          {translateStatus(tStatus, role)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                <fieldset>
                  <legend className="text-xs font-semibold text-[#334155]">
                    {tAdmin("branchAccess")}
                  </legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {branchRows.map((branch) => (
                      <label
                        key={branch.id}
                        className="flex min-h-10 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] px-3 text-xs font-medium text-[#334155] transition hover:border-[#9A742E]/40"
                      >
                        <input type="checkbox" name="branchIds" value={branch.id} />
                        <span className="truncate">
                          {branch.name} · <span className="font-mono">{branch.code}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {!branchRows.length && (
                    <p className="mt-2 text-xs text-[#64748B]">{tAdmin("noActiveBranches")}</p>
                  )}
                </fieldset>
              </div>

              <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] [&>fieldset]:mt-0">
                <UserPermissionsGrid
                  allowedPermissions={assignablePermissions}
                  maxHeightClass="max-h-72"
                />
              </div>

              <TrimmedSubmitButton
                data-keep-light-text
                className="min-h-11 w-full rounded-xl bg-[#9A742E] text-sm font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition hover:bg-[#846224]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>{tAdmin("createUser")}</span>
              </TrimmedSubmitButton>
            </TrimmedForm>
          </AddUserDrawerButton>
        )}
      </div>

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center justify-between rounded-2xl border border-[var(--edge)] bg-white px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-[#64748B]">{tCommon("all")}</span>
          <span className="font-mono text-xl font-bold tabular-nums text-[#0F172A]">
            {stats.total}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-emerald-50/45 px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-emerald-800">{tStatus("ACTIVE")}</span>
          <span className="font-mono text-xl font-bold tabular-nums text-emerald-700">
            {stats.active}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-rose-200/80 bg-rose-50/45 px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-rose-800">{tStatus("INACTIVE")}</span>
          <span className="font-mono text-xl font-bold tabular-nums text-rose-700">
            {stats.inactive}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-2xl border border-[#E6D5B8] bg-[#FDF9F0] px-4 py-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
          <span className="text-xs font-medium text-[#7A5922]">{tStatus("ADMIN")}</span>
          <span className="font-mono text-xl font-bold tabular-nums text-[#8A6420]">
            {stats.admins}
          </span>
        </div>
      </section>

      {/* Quick Status Pills */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            ["", tCommon("all"), stats.total],
            ["active", tStatus("ACTIVE"), stats.active],
            ["inactive", tStatus("INACTIVE"), stats.inactive],
          ] as const
        ).map(([val, label, num]) => {
          const active = statusFilter === val;
          return (
            <Link
              key={val || "all"}
              href={hrefWith({ status: val, page: 1 }) as never}
              data-keep-light-text={active ? "" : undefined}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-medium transition ${
                active
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-sm"
                  : "border-[#D8DEE8] bg-white text-[#334155] hover:border-[#9A742E]/50 hover:bg-[#FDF9F0]"
              }`}
            >
              <span>{label}</span>
              <span
                data-keep-light-text={active ? "" : undefined}
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  active ? "bg-white/15 text-white" : "bg-[#F1F5F9] text-[#64748B]"
                }`}
              >
                {num}
              </span>
            </Link>
          );
        })}
      </div>

      {/* Full-Width Unified Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
        <form className="grid gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_auto] lg:items-center">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              name="q"
              defaultValue={q}
              placeholder={tAdmin("searchUsersPlaceholder")}
              aria-label={tAdmin("searchUsersPlaceholder")}
              className="min-h-10 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white ps-9 pe-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
            />
          </div>
          <select
            name="role"
            defaultValue={roleFilter}
            aria-label={tAdmin("roleCol")}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
          >
            <option value="">{tCommon("allRoles")}</option>
            {assignableRoles.map((role) => (
              <option key={role} value={role}>
                {translateStatus(tStatus, role)}
              </option>
            ))}
          </select>
          <select
            name="status"
            defaultValue={statusFilter}
            aria-label={tCommon("status")}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
          >
            <option value="">{tCommon("allStatuses")}</option>
            <option value="active">{tStatus("ACTIVE")}</option>
            <option value="inactive">{tStatus("INACTIVE")}</option>
          </select>
          <div className="flex gap-2">
            <button
              type="submit"
              data-keep-light-text
              className="min-h-10 flex-1 rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white transition hover:bg-[#846224] lg:flex-none"
            >
              {tCommon("filter")}
            </button>
            {(q || roleFilter || statusFilter) && (
              <Link
                href={`/${locale}/admin/users` as never}
                className="inline-flex min-h-10 items-center rounded-xl border border-[#D8DEE8] bg-white px-3.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
              >
                {tCommon("clear")}
              </Link>
            )}
          </div>
        </form>

        <div className="flex items-center justify-between border-b border-[var(--edge)] px-5 py-2.5 text-xs font-medium text-[#64748B]">
          <span>{tAdmin("usersCount", { count: total })}</span>
          <span className="hidden sm:inline">{tCommon("pageOf", { page, total: totalPages })}</span>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-[56rem] w-full text-start text-sm">
            <thead className="border-b border-[var(--edge)] bg-[#FAFBFD] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#64748B]">
              <tr>
                <th scope="col" className="px-5 py-3 text-start">
                  {tCommon("user")}
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  {tAdmin("roleCol")}
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  {tAdmin("branchesCol")}
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  {tAdmin("permissionsCol")}
                </th>
                <th scope="col" className="px-4 py-3 text-center">
                  {tCommon("status")}
                </th>
                <th scope="col" className="px-5 py-3 text-end">
                  {tCommon("actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--edge)]">
              {records.map((user) => {
                const role: UserRole = user.role ?? "USER";
                const userBranchList = branchAssignments.filter((b) => b.userId === user.id);
                const userBranchIds = userBranchList.map((b) => b.branchId);
                const userPermList = permissionAssignments
                  .filter((p) => p.userId === user.id)
                  .map((p) => `${p.module}:${p.action}`);
                const manageable = canManageUserTarget(actor, {
                  id: user.id,
                  role,
                  branchIds: userBranchIds,
                });
                return (
                  <tr key={user.id} className="align-middle transition-colors hover:bg-[#FAF8F4]">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                            role === "SUPER_ADMIN"
                              ? "border-[#E5D3AD] bg-[#FDF9F0] text-[#8A6420]"
                              : role === "ADMIN"
                                ? "border-sky-200 bg-sky-50 text-sky-800"
                                : "border-[#DDE3EC] bg-[#F1F5F9] text-[#334155]"
                          }`}
                        >
                          {userInitials(user.displayName)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#0F172A]">
                            {user.displayName}
                          </p>
                          <p className="truncate font-mono text-xs text-[#64748B]">
                            {user.username}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          role === "SUPER_ADMIN"
                            ? "border-[#E5D3AD] bg-[#FDF9F0] text-[#8A6420]"
                            : role === "ADMIN"
                              ? "border-sky-200 bg-sky-50 text-sky-800"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                        }`}
                      >
                        {translateStatus(tStatus, role)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {role === "SUPER_ADMIN" ? (
                        <span className="rounded-md border border-[#E5D3AD] bg-[#FDF9F0] px-2 py-0.5 text-[11px] font-semibold text-[#8A6420]">
                          {tCommon("allBranches")}
                        </span>
                      ) : userBranchList.length ? (
                        <div className="flex flex-wrap gap-1">
                          {userBranchList.map((b) => (
                            <span
                              key={b.branchId}
                              className="rounded-md border border-[#E2E8F0] bg-[#FAFBFD] px-2 py-0.5 font-mono text-[11px] font-medium text-[#334155]"
                            >
                              {b.branchCode}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[#94A3B8]">{tAdmin("unassigned")}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-center text-xs">
                      {role === "SUPER_ADMIN" ? (
                        <span className="font-semibold text-[#8A6420]">{tAdmin("fullAccess")}</span>
                      ) : (
                        <span className="inline-flex min-w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#334155]">
                          {userPermList.length}
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-center">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          user.isActive
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            user.isActive ? "bg-emerald-500" : "bg-rose-500"
                          }`}
                        />
                        {user.isActive ? tStatus("ACTIVE") : tStatus("INACTIVE")}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end">
                        <UserActions
                          user={{
                            id: user.id,
                            username: user.username,
                            displayName: user.displayName,
                            role,
                            isActive: user.isActive,
                            branchIds: userBranchIds,
                            permissions: userPermList,
                          }}
                          assignableRoles={assignableRoles}
                          assignableBranches={branchRows}
                          allowedPermissions={assignablePermissions}
                          canEdit={canUpdate && manageable}
                          canDeactivate={canDelete && manageable}
                          canReactivate={canUpdate && manageable}
                          isSelf={user.id === actor.id}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-3 bg-[#F1F5F9] p-3 md:hidden">
          {records.map((user) => {
            const role: UserRole = user.role ?? "USER";
            const userBranchList = branchAssignments.filter((b) => b.userId === user.id);
            const userBranchIds = userBranchList.map((b) => b.branchId);
            const userPermList = permissionAssignments
              .filter((p) => p.userId === user.id)
              .map((p) => `${p.module}:${p.action}`);
            const manageable = canManageUserTarget(actor, {
              id: user.id,
              role,
              branchIds: userBranchIds,
            });
            return (
              <div
                key={user.id}
                className={`rounded-xl border border-s-4 border-[var(--edge)] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)] ${
                  user.isActive ? "border-s-emerald-500" : "border-s-rose-400"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                        role === "SUPER_ADMIN"
                          ? "border-[#E5D3AD] bg-[#FDF9F0] text-[#8A6420]"
                          : role === "ADMIN"
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-[#DDE3EC] bg-[#F1F5F9] text-[#334155]"
                      }`}
                    >
                      {userInitials(user.displayName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#0F172A]">
                        {user.displayName}
                      </p>
                      <p className="truncate font-mono text-xs text-[#64748B]">{user.username}</p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                      user.isActive
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    {user.isActive ? tStatus("ACTIVE") : tStatus("INACTIVE")}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-[#EEF2F6] bg-[#FAFBFD] p-2.5 text-xs">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                      role === "SUPER_ADMIN"
                        ? "border-[#E5D3AD] bg-[#FDF9F0] text-[#8A6420]"
                        : role === "ADMIN"
                          ? "border-sky-200 bg-sky-50 text-sky-800"
                          : "border-slate-200 bg-slate-100 text-slate-700"
                    }`}
                  >
                    {translateStatus(tStatus, role)}
                  </span>
                  <span className="text-[#64748B]">
                    · {role === "SUPER_ADMIN" ? tAdmin("fullAccess") : userPermList.length}
                  </span>
                  <span className="w-full pt-1 text-[11px] text-[#475569]">
                    {role === "SUPER_ADMIN" ? (
                      <span className="font-semibold text-[#8A6420]">{tCommon("allBranches")}</span>
                    ) : userBranchList.length ? (
                      userBranchList.map((b) => b.branchCode).join(", ")
                    ) : (
                      tAdmin("unassigned")
                    )}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap border-t border-[#EEF2F6] pt-3">
                  <UserActions
                    user={{
                      id: user.id,
                      username: user.username,
                      displayName: user.displayName,
                      role,
                      isActive: user.isActive,
                      branchIds: userBranchIds,
                      permissions: userPermList,
                    }}
                    assignableRoles={assignableRoles}
                    assignableBranches={branchRows}
                    allowedPermissions={assignablePermissions}
                    canEdit={canUpdate && manageable}
                    canDeactivate={canDelete && manageable}
                    canReactivate={canUpdate && manageable}
                    isSelf={user.id === actor.id}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {!records.length && (
          <p className="p-8 text-center text-sm text-[#64748B]">{tAdmin("noUsers")}</p>
        )}

        {total > 0 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5 text-xs text-[#64748B] sm:flex-row">
            <span>
              {tCommon("pageOf", { page, total: totalPages })} ({startItem}–{endItem} / {total})
            </span>
            <nav aria-label={tAdmin("usersTitle")} className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={hrefWith({ page: page - 1 }) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                >
                  {tCommon("previous")}
                </Link>
              ) : (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                  {tCommon("previous")}
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={hrefWith({ page: page + 1 }) as never}
                  className="inline-flex min-h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 font-medium text-[#334155] transition hover:bg-[#F1F5F9]"
                >
                  {tCommon("next")}
                </Link>
              ) : (
                <span className="inline-flex min-h-9 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[#94A3B8]">
                  {tCommon("next")}
                </span>
              )}
            </nav>
          </div>
        )}
      </section>
    </div>
  );
}
