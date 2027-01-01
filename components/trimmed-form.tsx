"use client";

import { useTranslations } from "next-intl";
import { createContext, useContext, useRef, useTransition } from "react";
import { ButtonSpinner } from "@/components/button-spinner";
import { branchCreateSchema, userSchema } from "@/features/admin/schemas";
import { brandSchema } from "@/features/fleet/schemas";
import { formDataToObject, type MutationResult } from "@/lib/action-state";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { useToast } from "./toast";

type SchemaName = "branchCreate" | "userCreate" | "brandCreate";
type Action = (formData: FormData) => MutationResult | Promise<MutationResult>;

const TrimmedFormContext = createContext<{ pending: boolean }>({ pending: false });

export function TrimmedSubmitButton({
  children,
  pendingLabel,
  className = "",
  "data-keep-light-text": keepLightText,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  className?: string;
  "data-keep-light-text"?: boolean | "";
}) {
  const { pending } = useContext(TrimmedFormContext);
  const tCommon = useTranslations("common");
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      data-keep-light-text={keepLightText !== undefined && keepLightText !== false ? "" : undefined}
      className={`inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    >
      {pending && <ButtonSpinner />}
      <span className="inline-flex items-center justify-center gap-1.5">
        {pending ? (pendingLabel ?? tCommon("saving")) : children}
      </span>
    </button>
  );
}

export function TrimmedForm({
  action,
  schemaName,
  className,
  children,
}: {
  action: Action;
  schemaName?: SchemaName;
  className?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations();
  const formRef = useRef<HTMLFormElement>(null);
  const submittingRef = useRef(false);
  const [pending, startTransition] = useTransition();
  const { complete, loading } = useToast();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  function handleFieldChange(event: React.FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) {
      if (target.name) {
        clearField(target.name);
        if (target.name === "role") clearField("branchIds");
      }
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || submittingRef.current) return;
    const form = event.currentTarget;
    const rawFormData = new FormData(form);

    if (schemaName === "branchCreate") {
      const check = validate(
        branchCreateSchema,
        formDataToObject(rawFormData),
        "Enter valid branch details.",
        form,
      );
      if (!check.ok) return;
    } else if (schemaName === "userCreate") {
      const raw = formDataToObject(rawFormData, { arrays: ["branchIds", "permissions"] });
      const check = validate(
        userSchema,
        {
          ...raw,
          branchIds: [...new Set((raw.branchIds as string[]) ?? [])],
          permissions: [...new Set((raw.permissions as string[]) ?? [])],
        },
        "Enter valid user details.",
        form,
      );
      if (!check.ok) return;
    } else if (schemaName === "brandCreate") {
      const models = String(rawFormData.get("models") ?? "")
        .split("\n")
        .map((value) => value.trim())
        .filter(Boolean);
      const check = validate(
        brandSchema,
        { name: rawFormData.get("name"), models },
        "Enter a brand name and at least one model.",
        form,
      );
      if (!check.ok) return;
    }

    const cleanedFormData = new FormData();
    for (const [key, value] of rawFormData.entries()) {
      if (typeof value === "string") {
        const matched = form.elements.namedItem(key);
        const isPassword = matched instanceof HTMLInputElement && matched.type === "password";
        cleanedFormData.append(key, isPassword ? value : value.trim());
      } else {
        cleanedFormData.append(key, value);
      }
    }

    submittingRef.current = true;
    startTransition(async () => {
      const key = `form:${schemaName ?? "mutation"}`;
      loading("Saving…", key);
      try {
        const result = await action(cleanedFormData);
        complete(key, result.message, result.ok ? "success" : "error");
        if (result.ok) {
          resetErrors();
          form.reset();
        } else {
          setErrors(result.message, result.fieldErrors ?? {});
          const firstField = Object.keys(result.fieldErrors ?? {})[0];
          if (firstField) {
            form.querySelector<HTMLElement>(`[name="${CSS.escape(firstField)}"]`)?.focus();
          }
        }
      } catch {
        const msg = "We could not save your changes. Please try again.";
        setErrors(msg);
        complete(key, msg, "error");
      } finally {
        submittingRef.current = false;
      }
    });
  }

  const uniqueErrors = [
    ...new Set(
      Object.values(fieldErrors)
        .filter((msg): msg is string => Boolean(msg))
        .concat(formError && !Object.values(fieldErrors).includes(formError) ? [formError] : []),
    ),
  ];

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onInput={handleFieldChange}
      onChange={handleFieldChange}
      noValidate
      className={className}
      aria-busy={pending}
    >
      <TrimmedFormContext.Provider value={{ pending }}>
        <fieldset disabled={pending} className="contents">
          {children}
        </fieldset>
      </TrimmedFormContext.Provider>
      {uniqueErrors.length > 0 && (
        <div
          role="alert"
          className="mt-4 space-y-1 rounded-lg border border-red-500/35 bg-red-950/30 p-3 text-sm text-red-300"
        >
          {uniqueErrors.map((msg) => (
            <p key={msg}>{translateValidation(t, msg)}</p>
          ))}
        </div>
      )}
    </form>
  );
}
