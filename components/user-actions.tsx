"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { setUserActiveAction, updateUserAction } from "@/app/[locale]/(protected)/admin/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { userUpdateSchema } from "@/features/admin/schemas";
import type { UserRole } from "@/features/admin/users";
import { formDataToObject } from "@/lib/action-state";
import { translateStatus, translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";
import { UserPermissionsGrid } from "./user-permissions-grid";

type BranchOption = { id: string; name: string; code: string };

export function UserActions({
  user,
  assignableRoles,
  assignableBranches,
  allowedPermissions,
  canEdit,
  canDeactivate,
  canReactivate,
  isSelf,
}: {
  user: {
    id: string;
    username: string;
    displayName: string;
    role: UserRole;
    isActive: boolean;
    branchIds: string[];
    permissions: string[];
  };
  assignableRoles: UserRole[];
  assignableBranches: BranchOption[];
  allowedPermissions?: string[];
  canEdit: boolean;
  canDeactivate: boolean;
  canReactivate: boolean;
  isSelf: boolean;
}) {
  const t = useTranslations();
  const tAdmin = useTranslations("admin");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [toggling, setToggling] = useState(false);
  const { show } = useToast();
  const router = useRouter();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  const submitEdit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const raw = formDataToObject(formData, { arrays: ["branchIds", "permissions"] });
    const check = validate(
      userUpdateSchema,
      {
        ...raw,
        branchIds: [...new Set((raw.branchIds as string[]) ?? [])],
        permissions: [...new Set((raw.permissions as string[]) ?? [])],
      },
      "Enter valid user details.",
      form,
    );
    if (!check.ok) return;
    formData.set("displayName", check.data.displayName);
    startTransition(async () => {
      try {
        const result = await updateUserAction(user.id, formData);
        if (!result.ok) {
          setErrors(result.message, result.fieldErrors ?? {});
          show(result.message, "error", `user-edit-${user.id}-${Date.now()}`);
          return;
        }
        show(result.message, "success", `user-edit-${user.id}-${Date.now()}`);
        resetErrors();
        setEditing(false);
        router.refresh();
      } catch {
        setErrors("We could not update this user. Please try again.");
      }
    });
  };

  const toggleActive = async (nextActive: boolean) => {
    if (toggling) return;
    setToggling(true);
    try {
      const result = await setUserActiveAction(user.id, nextActive);
      show(result.message, result.ok ? "success" : "error", `user-status-${user.id}`);
      if (result.ok) router.refresh();
    } finally {
      setToggling(false);
    }
  };

  const selectedBranches = new Set(user.branchIds);
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <>
      <div className="flex min-w-max flex-nowrap items-center justify-start gap-2 whitespace-nowrap">
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              resetErrors();
              setEditing(true);
            }}
            className="inline-flex h-9 items-center rounded-lg border border-[#D8B467]/55 bg-[#FDF9F0] px-3 text-xs font-semibold text-[#7A5922] transition hover:border-[#B88A3B] hover:bg-[#F7EEDB]"
          >
            {tCommon("edit")}
          </button>
        )}
        {!isSelf && user.isActive && canDeactivate && (
          <ConfirmDialog
            title={tAdmin("deactivateUserTitle", { name: user.displayName })}
            description={tAdmin("deactivateUserDesc", { username: user.username })}
            confirmLabel={tCommon("deactivate")}
            processingLabel={tCommon("deactivating")}
            pending={toggling}
            onConfirm={() => toggleActive(false)}
            trigger={
              <button
                type="button"
                disabled={toggling}
                className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:opacity-50"
              >
                {tCommon("deactivate")}
              </button>
            }
          />
        )}
        {!isSelf && !user.isActive && canReactivate && (
          <ConfirmDialog
            title={tAdmin("activateUserTitle", { name: user.displayName })}
            description={tAdmin("activateUserDesc", { username: user.username })}
            confirmLabel={tCommon("activate")}
            processingLabel={tCommon("activating")}
            pending={toggling}
            onConfirm={() => toggleActive(true)}
            trigger={
              <button
                type="button"
                disabled={toggling}
                className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-100 disabled:opacity-50"
              >
                {tCommon("activate")}
              </button>
            }
          />
        )}
        {!canEdit && (isSelf || (!canDeactivate && !canReactivate)) && (
          <span className="text-xs text-[var(--muted)]">
            {isSelf ? tAdmin("currentUser") : "—"}
          </span>
        )}
      </div>

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tAdmin("editUserTitle", { name: user.displayName })}
          onMouseDown={() => !pending && setEditing(false)}
          className="fixed inset-0 z-50 grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={submitEdit}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] text-start sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[var(--edge)] bg-[var(--raised)] p-5 sm:p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  {tAdmin("userAccessEyebrow")}
                </p>
                <h2 className="mt-1 text-xl font-semibold">
                  {tAdmin("editUserTitle", { name: user.displayName })}
                </h2>
                <p className="mt-1 font-mono text-xs text-[var(--muted)]">{user.username}</p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={pending}
                onClick={() => setEditing(false)}
                className="min-h-11 px-3 text-lg"
              >
                ×
              </button>
            </header>

            <div className="p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  {tAdmin("displayName")}
                  <input
                    name="displayName"
                    defaultValue={user.displayName}
                    required
                    maxLength={120}
                    onChange={() => clearField("displayName")}
                    aria-invalid={Boolean(fieldErrors.displayName)}
                    aria-describedby={
                      fieldErrors.displayName
                        ? fieldErrorId(`usr-${user.id}`, "displayName")
                        : undefined
                    }
                    className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                  />
                  <FieldError
                    id={fieldErrorId(`usr-${user.id}`, "displayName")}
                    message={fieldErrors.displayName}
                    className="mt-1 text-xs text-red-300"
                  />
                </label>
                <label className="block text-sm">
                  {tAdmin("roleCol")}
                  <select
                    name="role"
                    defaultValue={user.role}
                    onChange={() => {
                      clearField("role");
                      clearField("branchIds");
                    }}
                    aria-invalid={Boolean(fieldErrors.role)}
                    className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                  >
                    {assignableRoles.map((role) => (
                      <option key={role} value={role}>
                        {translateStatus(tStatus, role)}
                      </option>
                    ))}
                  </select>
                  <FieldError
                    id={fieldErrorId(`usr-${user.id}`, "role")}
                    message={fieldErrors.role}
                    className="mt-1 text-xs text-red-300"
                  />
                </label>
              </div>

              <fieldset className="mt-5">
                <legend className="text-sm font-medium">{tAdmin("branchAccess")}</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {assignableBranches.map((branch) => (
                    <label
                      key={branch.id}
                      className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--edge)] bg-black/15 px-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        name="branchIds"
                        value={branch.id}
                        defaultChecked={selectedBranches.has(branch.id)}
                        onChange={() => clearField("branchIds")}
                      />
                      <span className="truncate">
                        {branch.name} · <span className="font-mono text-xs">{branch.code}</span>
                      </span>
                    </label>
                  ))}
                  {!assignableBranches.length && (
                    <p className="text-sm text-[var(--muted)]">{tAdmin("noActiveBranches")}</p>
                  )}
                </div>
                <FieldError
                  id={fieldErrorId(`usr-${user.id}`, "branchIds")}
                  message={fieldErrors.branchIds}
                  className="mt-2 text-xs text-red-300"
                />
              </fieldset>

              <UserPermissionsGrid
                defaultSelected={user.permissions}
                allowedPermissions={allowedPermissions}
                maxHeightClass="max-h-64"
              />
              <FieldError
                id={fieldErrorId(`usr-${user.id}`, "permissions")}
                message={fieldErrors.permissions}
                className="mt-2 text-xs text-red-300"
              />

              {showSummaryError && (
                <p role="alert" className="mt-4 text-sm text-red-300">
                  {translateValidation(t, formError)}
                </p>
              )}
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-[var(--edge)] bg-[var(--raised)] p-5 sm:flex-row sm:justify-end sm:p-6">
              <button
                type="button"
                disabled={pending}
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={pending}
                aria-busy={pending || undefined}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending && <ButtonSpinner />}
                <span>{pending ? tCommon("saving") : tCommon("saveChanges")}</span>
              </button>
            </footer>
          </form>
        </div>
      )}
    </>
  );
}
