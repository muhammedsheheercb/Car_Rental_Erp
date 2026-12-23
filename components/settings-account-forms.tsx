"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { settingsAction } from "@/app/[locale]/(protected)/settings/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { settingsPasswordSchema, userPreferencesSchema } from "@/features/auth/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";

export function ChangePasswordForm() {
  const t = useTranslations();
  const tSettings = useTranslations("settings");
  const tAuth = useTranslations("auth");
  const tAdmin = useTranslations("admin");
  const [state, action, pending] = useActionState(settingsAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [showPasswords, setShowPasswords] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const lastSuccessRef = useRef("");
  const { fieldErrors, formError, clearField, resetErrors, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );

  useEffect(() => {
    if (state.status === "success" && state.message && state.message !== lastSuccessRef.current) {
      lastSuccessRef.current = state.message;
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      resetErrors();
    }
  }, [resetErrors, state.message, state.status]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const check = validate(
      settingsPasswordSchema,
      { currentPassword, newPassword, confirmPassword },
      "Password must be at least 12 characters.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
    }
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <form
      noValidate
      action={action}
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5"
    >
      <input type="hidden" name="operation" value="password" />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{tSettings("changePasswordTitle")}</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">{tSettings("changePasswordNote")}</p>
        </div>
        <button
          type="button"
          aria-pressed={showPasswords}
          onClick={() => setShowPasswords((v) => !v)}
          className="min-h-9 rounded-lg border border-[var(--edge)] px-3 text-xs text-[var(--muted)]"
        >
          {showPasswords ? tSettings("hidePasswords") : tSettings("showPasswords")}
        </button>
      </div>

      <label className="block text-sm">
        {tAuth("currentPassword")}
        <input
          name="currentPassword"
          type={showPasswords ? "text" : "password"}
          autoComplete="current-password"
          maxLength={128}
          value={currentPassword}
          onChange={(e) => {
            setCurrentPassword(e.target.value);
            clearField("currentPassword");
          }}
          aria-required="true"
          aria-invalid={Boolean(fieldErrors.currentPassword)}
          aria-describedby={
            fieldErrors.currentPassword ? fieldErrorId("pw", "currentPassword") : undefined
          }
          required
          className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
        />
        <FieldError
          id={fieldErrorId("pw", "currentPassword")}
          message={fieldErrors.currentPassword}
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          {tAuth("newPassword")}
          <input
            name="newPassword"
            type={showPasswords ? "text" : "password"}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              clearField("newPassword");
            }}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.newPassword)}
            aria-describedby={
              fieldErrors.newPassword ? fieldErrorId("pw", "newPassword") : undefined
            }
            required
            placeholder={tAdmin("minPasswordPlaceholder")}
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
          />
          <FieldError id={fieldErrorId("pw", "newPassword")} message={fieldErrors.newPassword} />
        </label>
        <label className="block text-sm">
          {tAuth("confirmPassword")}
          <input
            name="confirmPassword"
            type={showPasswords ? "text" : "password"}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              clearField("confirmPassword");
            }}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword ? fieldErrorId("pw", "confirmPassword") : undefined
            }
            required
            placeholder={tSettings("repeatPasswordPlaceholder")}
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
          />
          <FieldError
            id={fieldErrorId("pw", "confirmPassword")}
            message={fieldErrors.confirmPassword}
          />
        </label>
      </div>

      {showSummaryError && (
        <p role="alert" className="text-sm text-red-400">
          {translateValidation(t, formError)}
        </p>
      )}
      {state.message && !formError && (
        <p role="status" className="text-sm text-[var(--accent)]">
          {translateValidation(t, state.message)}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending && <ButtonSpinner />}
        <span>{pending ? tSettings("updatingPassword") : tSettings("updatePassword")}</span>
      </button>
    </form>
  );
}

export function PreferencesForm({
  locale,
  initialPreferences,
}: {
  locale: string;
  initialPreferences: {
    tableDensity: "comfortable" | "compact";
    dateFormat: "DMY" | "YMD";
  };
}) {
  const t = useTranslations();
  const tSettings = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(settingsAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [tableDensity, setTableDensity] = useState(initialPreferences.tableDensity);
  const [dateFormat, setDateFormat] = useState(initialPreferences.dateFormat);
  const { fieldErrors, formError, clearField, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const check = validate(
      userPreferencesSchema,
      { tableDensity, dateFormat },
      "Select valid preference options.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
    }
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <section className="grid gap-5 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5">
      <div>
        <h2 className="text-lg font-semibold">{tSettings("languagePrefsTitle")}</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">{tSettings("languagePrefsSubtitle")}</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{tSettings("interfaceLanguage")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href={"/en/settings" as never}
            aria-current={locale === "en" ? "page" : undefined}
            className={`min-h-11 rounded-xl border p-3 text-sm ${locale === "en" ? "border-[var(--accent)] bg-[var(--accent)]/10 text-white" : "border-[var(--edge)] text-[var(--muted)] hover:text-white"}`}
          >
            <p className="font-semibold">English</p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{tSettings("ltrLabel")}</p>
          </Link>
          <Link
            href={"/ar/settings" as never}
            aria-current={locale === "ar" ? "page" : undefined}
            className={`min-h-11 rounded-xl border p-3 text-sm ${locale === "ar" ? "border-[var(--accent)] bg-[var(--accent)]/10 text-white" : "border-[var(--edge)] text-[var(--muted)] hover:text-white"}`}
          >
            <p className="font-semibold">العربية</p>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{tSettings("rtlLabel")}</p>
          </Link>
        </div>
      </div>

      <form
        noValidate
        action={action}
        onSubmit={handleSubmit}
        className="grid gap-4 border-t border-[var(--edge)] pt-4"
      >
        <input type="hidden" name="operation" value="preferences" />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            {tSettings("tableDensity")}
            <select
              name="tableDensity"
              value={tableDensity}
              onChange={(e) => {
                setTableDensity(e.target.value as "comfortable" | "compact");
                clearField("tableDensity");
              }}
              aria-invalid={Boolean(fieldErrors.tableDensity)}
              className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
            >
              <option value="comfortable">{tSettings("comfortable")}</option>
              <option value="compact">{tSettings("compact")}</option>
            </select>
            <FieldError
              id={fieldErrorId("prefs", "tableDensity")}
              message={fieldErrors.tableDensity}
            />
          </label>
          <label className="block text-sm">
            {tSettings("dateDisplay")}
            <select
              name="dateFormat"
              value={dateFormat}
              onChange={(e) => {
                setDateFormat(e.target.value as "DMY" | "YMD");
                clearField("dateFormat");
              }}
              aria-invalid={Boolean(fieldErrors.dateFormat)}
              className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
            >
              <option value="DMY">{tSettings("dmyLabel")}</option>
              <option value="YMD">{tSettings("ymdLabel")}</option>
            </select>
            <FieldError id={fieldErrorId("prefs", "dateFormat")} message={fieldErrors.dateFormat} />
          </label>
        </div>
        <p className="text-xs text-[var(--muted)]">{tSettings("timezoneCurrencyNote")}</p>
        {showSummaryError && (
          <p role="alert" className="text-sm text-red-300">
            {translateValidation(t, formError)}
          </p>
        )}
        {state.message && !formError && (
          <p role="status" className="text-sm text-[var(--accent)]">
            {translateValidation(t, state.message)}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-4 text-sm font-medium hover:border-[var(--accent)] disabled:opacity-50"
        >
          {pending ? tCommon("saving") : tSettings("savePreferences")}
        </button>
      </form>
    </section>
  );
}
