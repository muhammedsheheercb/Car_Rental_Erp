"use client";

import { useTranslations } from "next-intl";
import { translateValidation } from "@/lib/i18n-helpers";

export function fieldErrorId(prefix: string, field: string) {
  return `${prefix}-${field.replace(/[^a-zA-Z0-9_-]/g, "-")}-error`;
}

export function FieldError({
  id,
  message,
  className = "mt-1 text-xs text-red-400",
}: {
  id?: string;
  message?: string;
  className?: string;
}) {
  const t = useTranslations();
  if (!message) return null;
  return (
    <p id={id} role="alert" className={className}>
      {translateValidation(t, message)}
    </p>
  );
}
