"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { updateBrandAction } from "@/app/[locale]/(protected)/fleet/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { brandSchema } from "@/features/fleet/schemas";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { useToast } from "./toast";

export function BrandEditButton({
  id,
  name,
  models,
}: {
  id: string;
  name: string;
  models: string[];
}) {
  const t = useTranslations();
  const tMaster = useTranslations("fleet.master");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, pending]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const parsedModels = String(formData.get("models") ?? "")
      .split("\n")
      .map((value) => value.trim())
      .filter(Boolean);
    const check = validate(
      brandSchema,
      { name: formData.get("name"), models: parsedModels },
      "Enter a brand name and at least one model.",
      event.currentTarget,
    );
    if (!check.ok) return;
    startTransition(async () => {
      const result = await updateBrandAction(id, {
        name: check.data.name,
        models: check.data.models,
      });
      if (!result.ok) {
        setErrors(result.message, result.fieldErrors ?? {});
      }
      show(result.message, result.ok ? "success" : "error", `brand-update:${id}:${Date.now()}`);
      if (result.ok) {
        resetErrors();
        setOpen(false);
      }
    });
  };

  const modelsError =
    fieldErrors.models ??
    Object.entries(fieldErrors).find(([key]) => key.startsWith("models."))?.[1];
  const showSummaryError = Boolean(
    formError && formError !== fieldErrors.name && formError !== modelsError,
  );

  const inputCls =
    "mt-1.5 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-sm text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20";

  return (
    <>
      <button
        type="button"
        onClick={() => {
          resetErrors();
          setOpen(true);
        }}
        className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#D8B467]/60 bg-[#FAF6EC] px-2.5 text-xs font-semibold text-[#8A6830] transition-colors hover:border-[#C89B4B] hover:bg-[#F3E9D2]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-3.5 w-3.5 shrink-0"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
        </svg>
        <span>{tCommon("edit")}</span>
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tMaster("editBrand")}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !pending) setOpen(false);
            }}
            className="fixed inset-0 z-50 grid place-items-end bg-[#0F1C2E]/45 backdrop-blur-[2px] sm:place-items-center sm:p-4"
          >
            <form
              onSubmit={submit}
              noValidate
              className="max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-start shadow-2xl sm:rounded-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#9A7B4F]">
                    {tMaster("eyebrow")}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-[#0F172A]">
                    {tMaster("editBrand")}
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                  aria-label={tCommon("close")}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] text-[#475569] hover:border-[#C89B4B] hover:text-[#0F172A]"
                >
                  ×
                </button>
              </div>

              <label className="mt-4 block text-xs font-medium text-[#334155]">
                {tMaster("brandName")}
                <input
                  required
                  maxLength={100}
                  name="name"
                  defaultValue={name}
                  onChange={() => clearField("name")}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={
                    fieldErrors.name ? fieldErrorId(`brand-${id}`, "name") : undefined
                  }
                  className={inputCls}
                />
                <FieldError
                  id={fieldErrorId(`brand-${id}`, "name")}
                  message={fieldErrors.name}
                  className="mt-1 text-xs text-red-700"
                />
              </label>

              <label className="mt-4 block text-xs font-medium text-[#334155]">
                {tMaster("modelsOnePerLine")}
                <textarea
                  required
                  name="models"
                  defaultValue={models.join("\n")}
                  onChange={() => clearField("models")}
                  aria-invalid={Boolean(modelsError)}
                  aria-describedby={modelsError ? fieldErrorId(`brand-${id}`, "models") : undefined}
                  className={`${inputCls} min-h-32 py-2.5`}
                />
                <FieldError
                  id={fieldErrorId(`brand-${id}`, "models")}
                  message={modelsError}
                  className="mt-1 text-xs text-red-700"
                />
              </label>

              {showSummaryError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {translateValidation(t, formError)}
                </p>
              )}

              <div className="mt-6 flex flex-col-reverse gap-2 min-[360px]:flex-row min-[360px]:justify-end">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-sm"
                >
                  {tCommon("cancel")}
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  aria-busy={pending || undefined}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                >
                  {pending && <ButtonSpinner />}
                  <span>{pending ? tCommon("updating") : tCommon("update")}</span>
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
