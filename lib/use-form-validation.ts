"use client";

import { useCallback, useMemo, useState } from "react";
import type { z } from "zod";
import { type FieldErrors, validateWithSchema } from "./action-state";

export function useFormValidation<TField extends string = string>(
  serverFieldErrors?: FieldErrors<TField>,
  serverError?: string,
) {
  const [clientFieldErrors, setClientFieldErrors] = useState<FieldErrors<TField>>({});
  const [clientError, setClientError] = useState("");
  const [dismissedServerFields, setDismissedServerFields] = useState<Set<string>>(() => new Set());
  const [serverErrorDismissed, setServerErrorDismissed] = useState(false);
  const [prevServer, setPrevServer] = useState({
    fieldErrors: serverFieldErrors,
    error: serverError,
  });

  if (prevServer.fieldErrors !== serverFieldErrors || prevServer.error !== serverError) {
    setPrevServer({ fieldErrors: serverFieldErrors, error: serverError });
    setDismissedServerFields(new Set());
    setServerErrorDismissed(false);
  }

  const fieldErrors = useMemo(() => {
    const merged: FieldErrors<TField> = {};
    if (serverFieldErrors) {
      for (const [key, value] of Object.entries(serverFieldErrors) as [
        TField,
        string | undefined,
      ][]) {
        if (value && !dismissedServerFields.has(key)) {
          merged[key] = value;
        }
      }
    }
    for (const [key, value] of Object.entries(clientFieldErrors) as [
      TField,
      string | undefined,
    ][]) {
      if (value) {
        merged[key] = value;
      }
    }
    return merged;
  }, [clientFieldErrors, dismissedServerFields, serverFieldErrors]);

  const formError = clientError || (serverErrorDismissed ? "" : (serverError ?? ""));

  const clearField = useCallback((field: string) => {
    setClientError("");
    setServerErrorDismissed(true);
    setClientFieldErrors((prev) => {
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field as TField];
      return next;
    });
    setDismissedServerFields((prev) => {
      if (prev.has(field)) return prev;
      const next = new Set(prev);
      next.add(field);
      return next;
    });
  }, []);

  const resetErrors = useCallback(() => {
    setClientFieldErrors({});
    setClientError("");
    setDismissedServerFields(new Set());
    setServerErrorDismissed(true);
  }, []);

  const setErrors = useCallback((message: string, fields: FieldErrors<TField> = {}) => {
    setClientError(message);
    setClientFieldErrors(fields);
  }, []);

  const validate = useCallback(
    <TSchema extends z.ZodType>(
      schema: TSchema,
      raw: unknown,
      fallback: string,
      form?: HTMLFormElement | null,
    ): { ok: true; data: z.output<TSchema> } | { ok: false } => {
      const result = validateWithSchema(schema, raw, fallback);
      if (result.ok) {
        setClientFieldErrors({});
        setClientError("");
        return result;
      }
      setClientFieldErrors(result.fieldErrors as FieldErrors<TField>);
      setClientError(result.message);
      if (form) {
        const firstKey = Object.keys(result.fieldErrors)[0];
        if (firstKey) {
          const control =
            form.querySelector<HTMLElement>(`[name="${CSS.escape(firstKey)}"]`) ??
            form.querySelector<HTMLElement>(`#${CSS.escape(firstKey)}`);
          control?.focus();
        }
      }
      return { ok: false };
    },
    [],
  );

  return {
    fieldErrors,
    formError,
    clearField,
    resetErrors,
    setErrors,
    validate,
  };
}
