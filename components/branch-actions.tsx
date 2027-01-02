"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  deactivateBranchAction,
  deleteBranchAction,
  updateBranchAction,
} from "@/app/[locale]/(protected)/admin/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { branchCreateSchema } from "@/features/admin/schemas";
import type { MutationResult } from "@/lib/action-state";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";

type Branch = { id: string; name: string; location: string; code: string };
export function BranchActions({ branch }: { branch: Branch }) {
  const t = useTranslations();
  const tAdmin = useTranslations("admin");
  const tCommon = useTranslations("common");
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(branch.name);
  const [location, setLocation] = useState(branch.location);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  const openEdit = () => {
    setName(branch.name);
    setLocation(branch.location);
    resetErrors();
    setEditing(true);
  };
  const run = (operation: () => Promise<MutationResult>) =>
    startTransition(async () => {
      const result = await operation();
      show(result.message, result.ok ? "success" : "error", `branch:${branch.id}:${Date.now()}`);
      if (result.ok) {
        resetErrors();
        setEditing(false);
      } else {
        setErrors(result.message, result.fieldErrors ?? {});
      }
    });
  const submitEdit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const check = validate(
      branchCreateSchema,
      { name, location },
      "Enter valid branch details.",
      event.currentTarget,
    );
    if (!check.ok) return;
    const formData = new FormData();
    formData.set("name", check.data.name);
    formData.set("location", check.data.location);
    formData.set("code", branch.code);
    run(() => updateBranchAction(branch.id, formData));
  };
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  return (
    <div className="flex min-w-max flex-nowrap items-center justify-start gap-2 whitespace-nowrap">
      <button
        type="button"
        disabled={pending}
        onClick={openEdit}
        className="inline-flex h-9 items-center rounded-lg border border-[#D8B467]/55 bg-[#FDF9F0] px-3 text-xs font-semibold text-[#7A5922] transition hover:border-[#B88A3B] hover:bg-[#F7EEDB] disabled:opacity-50"
      >
        {tCommon("edit")}
      </button>
      <ConfirmDialog
        title={tAdmin("deleteBranchTitle", { name: branch.name })}
        description={tAdmin("deleteBranchDesc")}
        confirmLabel={tCommon("delete")}
        processingLabel={tCommon("deleting")}
        pending={pending}
        onConfirm={() => run(() => deleteBranchAction(branch.id))}
        trigger={
          <button
            type="button"
            disabled={pending}
            className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:opacity-50"
          >
            {pending ? tCommon("deleting") : tCommon("delete")}
          </button>
        }
      />
      <ConfirmDialog
        title={tAdmin("deactivateBranchTitle", { name: branch.name })}
        description={tAdmin("deactivateBranchDesc")}
        confirmLabel={tCommon("deactivate")}
        processingLabel={tCommon("deactivating")}
        pending={pending}
        onConfirm={() => run(() => deactivateBranchAction(branch.id))}
        trigger={
          <button
            type="button"
            disabled={pending}
            className="inline-flex h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F1F5F9] disabled:opacity-50"
          >
            {tCommon("deactivate")}
          </button>
        }
      />
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tAdmin("editBranch")}
          onMouseDown={() => !pending && setEditing(false)}
          className="fixed inset-0 z-40 grid place-items-end bg-[#0F1C2E]/45 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={submitEdit}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[#DDE3EC] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-start shadow-2xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#9A7B4F]">
                  {tAdmin("eyebrow")}
                </p>
                <h2 className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                  {tAdmin("editBranch")}
                </h2>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={pending}
                onClick={() => setEditing(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                ×
              </button>
            </div>
            <label className="mt-4 block text-xs font-medium text-[#334155]">
              {tAdmin("branchName")}
              <input
                required
                minLength={2}
                name="name"
                maxLength={120}
                value={name}
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={
                  fieldErrors.name ? fieldErrorId(`br-${branch.id}`, "name") : undefined
                }
                onChange={(event) => {
                  setName(event.target.value);
                  clearField("name");
                }}
                className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              />
              <FieldError
                id={fieldErrorId(`br-${branch.id}`, "name")}
                message={fieldErrors.name}
                className="mt-1 text-xs font-medium text-rose-600"
              />
            </label>
            <label className="mt-4 block text-xs font-medium text-[#334155]">
              {tAdmin("locationCol")}
              <input
                required
                minLength={2}
                name="location"
                maxLength={120}
                value={location}
                aria-invalid={Boolean(fieldErrors.location)}
                aria-describedby={
                  fieldErrors.location ? fieldErrorId(`br-${branch.id}`, "location") : undefined
                }
                onChange={(event) => {
                  setLocation(event.target.value);
                  clearField("location");
                }}
                className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              />
              <FieldError
                id={fieldErrorId(`br-${branch.id}`, "location")}
                message={fieldErrors.location}
                className="mt-1 text-xs font-medium text-rose-600"
              />
            </label>
            <label className="mt-4 block text-xs font-medium text-[#334155]">
              {tAdmin("branchCode")}
              <input
                value={branch.code}
                disabled
                className="mt-1.5 min-h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#64748B]"
              />
            </label>
            {showSummaryError && (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
              >
                {translateValidation(t, formError)}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2.5 min-[360px]:flex-row min-[360px]:justify-end">
              <button
                type="button"
                disabled={pending}
                onClick={() => setEditing(false)}
                className="min-h-10 rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC]"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={pending}
                data-keep-light-text
                aria-busy={pending || undefined}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white transition hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending && <ButtonSpinner />}
                <span>{pending ? tCommon("updating") : tCommon("update")}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
