"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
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
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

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

  return (
    <>
      <button
        type="button"
        onClick={() => {
          resetErrors();
          setOpen(true);
        }}
        className="min-h-11 px-3 text-[var(--accent)]"
      >
        {tCommon("edit")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tMaster("editBrand")}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !pending) setOpen(false);
          }}
          className="fixed inset-0 z-40 grid place-items-end bg-black/70 sm:place-items-center sm:p-4"
        >
          <form
            onSubmit={submit}
            noValidate
            className="max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl bg-[var(--raised)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-start sm:rounded-2xl sm:p-6"
          >
            <h2 className="text-lg font-semibold">{tMaster("editBrand")}</h2>
            <label className="mt-4 block text-sm">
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
                className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
              />
              <FieldError
                id={fieldErrorId(`brand-${id}`, "name")}
                message={fieldErrors.name}
                className="mt-1 text-xs text-red-300"
              />
            </label>
            <label className="mt-4 block text-sm">
              {tMaster("modelsOnePerLine")}
              <textarea
                required
                name="models"
                defaultValue={models.join("\n")}
                onChange={() => clearField("models")}
                aria-invalid={Boolean(modelsError)}
                aria-describedby={modelsError ? fieldErrorId(`brand-${id}`, "models") : undefined}
                className="mt-2 min-h-28 w-full rounded-lg border border-[var(--edge)] bg-black/20 p-3"
              />
              <FieldError
                id={fieldErrorId(`brand-${id}`, "models")}
                message={modelsError}
                className="mt-1 text-xs text-red-300"
              />
            </label>
            {showSummaryError && (
              <p role="alert" className="mt-3 text-sm text-red-300">
                {translateValidation(t, formError)}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 min-[360px]:flex-row min-[360px]:justify-end">
              <button
                type="button"
                disabled={pending}
                onClick={() => setOpen(false)}
                className="min-h-11 px-4"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={pending}
                aria-busy={pending || undefined}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending && <ButtonSpinner />}
                <span>{pending ? tCommon("updating") : tCommon("update")}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
