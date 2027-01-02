"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { settingsAction } from "@/app/[locale]/(protected)/settings/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { Globe, Lock } from "@/components/erp-icons";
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
      className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]"
    >
      <input type="hidden" name="operation" value="password" />
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
            <Lock className="h-4 w-4 text-[#8A6830]" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              {tSettings("changePasswordTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">{tSettings("changePasswordNote")}</p>
          </div>
        </div>
        <button
          type="button"
          aria-pressed={showPasswords}
          onClick={() => setShowPasswords((v) => !v)}
          className="min-h-8 rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-medium text-[#475569] transition hover:bg-[#F1F5F9]"
        >
          {showPasswords ? tSettings("hidePasswords") : tSettings("showPasswords")}
        </button>
      </div>

      <div className="space-y-4 p-5">
        <label className="block text-xs font-medium text-[#334155]">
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
            className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
          />
          <FieldError
            id={fieldErrorId("pw", "currentPassword")}
            message={fieldErrors.currentPassword}
            className="mt-1 text-xs font-medium text-rose-600"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[#334155]">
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
              className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
            />
            <FieldError
              id={fieldErrorId("pw", "newPassword")}
              message={fieldErrors.newPassword}
              className="mt-1 text-xs font-medium text-rose-600"
            />
          </label>
          <label className="block text-xs font-medium text-[#334155]">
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
              className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
            />
            <FieldError
              id={fieldErrorId("pw", "confirmPassword")}
              message={fieldErrors.confirmPassword}
              className="mt-1 text-xs font-medium text-rose-600"
            />
          </label>
        </div>

        {showSummaryError && (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {translateValidation(t, formError)}
          </p>
        )}
        {state.message && !formError && (
          <p
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
          >
            {translateValidation(t, state.message)}
          </p>
        )}
      </div>

      <div className="flex justify-end border-t border-[var(--edge)] bg-[#FAFBFD] px-5 py-3.5">
        <button
          type="submit"
          disabled={pending}
          data-keep-light-text
          aria-busy={pending || undefined}
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_2px_8px_rgba(154,116,46,0.25)] transition hover:bg-[#846224] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:text-sm"
        >
          {pending && <ButtonSpinner />}
          <span>{pending ? tSettings("updatingPassword") : tSettings("updatePassword")}</span>
        </button>
      </div>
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
    <section className="overflow-hidden rounded-2xl border border-[var(--edge)] bg-white shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
      <div className="flex items-start gap-3 border-b border-[var(--edge)] bg-[#FAFBFD] px-5 py-4">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
          <Globe className="h-4 w-4 text-[#8A6830]" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            {tSettings("languagePrefsTitle")}
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">{tSettings("languagePrefsSubtitle")}</p>
        </div>
      </div>

      <div className="space-y-5 p-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#334155]">{tSettings("interfaceLanguage")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href={"/en/settings" as never}
              aria-current={locale === "en" ? "page" : undefined}
              className={`min-h-11 rounded-xl border p-3.5 text-sm transition ${
                locale === "en"
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-sm"
                  : "border-[#D8DEE8] bg-[#FAFBFD] text-[#334155] hover:border-[#9A742E]/50"
              }`}
              data-keep-light-text={locale === "en" ? "" : undefined}
            >
              <p className="font-semibold">English</p>
              <p
                className={`mt-0.5 text-xs ${locale === "en" ? "text-slate-300" : "text-[#64748B]"}`}
              >
                {tSettings("ltrLabel")}
              </p>
            </Link>
            <Link
              href={"/ar/settings" as never}
              aria-current={locale === "ar" ? "page" : undefined}
              className={`min-h-11 rounded-xl border p-3.5 text-sm transition ${
                locale === "ar"
                  ? "border-[#0F1C2E] bg-[#0F1C2E] text-white shadow-sm"
                  : "border-[#D8DEE8] bg-[#FAFBFD] text-[#334155] hover:border-[#9A742E]/50"
              }`}
              data-keep-light-text={locale === "ar" ? "" : undefined}
            >
              <p className="font-semibold">العربية</p>
              <p
                className={`mt-0.5 text-xs ${locale === "ar" ? "text-slate-300" : "text-[#64748B]"}`}
              >
                {tSettings("rtlLabel")}
              </p>
            </Link>
          </div>
        </div>

        <form
          noValidate
          action={action}
          onSubmit={handleSubmit}
          className="space-y-4 border-t border-[var(--edge)] pt-5"
        >
          <input type="hidden" name="operation" value="preferences" />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#334155]">
              {tSettings("tableDensity")}
              <select
                name="tableDensity"
                value={tableDensity}
                onChange={(e) => {
                  setTableDensity(e.target.value as "comfortable" | "compact");
                  clearField("tableDensity");
                }}
                aria-invalid={Boolean(fieldErrors.tableDensity)}
                className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              >
                <option value="comfortable">{tSettings("comfortable")}</option>
                <option value="compact">{tSettings("compact")}</option>
              </select>
              <FieldError
                id={fieldErrorId("prefs", "tableDensity")}
                message={fieldErrors.tableDensity}
                className="mt-1 text-xs font-medium text-rose-600"
              />
            </label>
            <label className="block text-xs font-medium text-[#334155]">
              {tSettings("dateDisplay")}
              <select
                name="dateFormat"
                value={dateFormat}
                onChange={(e) => {
                  setDateFormat(e.target.value as "DMY" | "YMD");
                  clearField("dateFormat");
                }}
                aria-invalid={Boolean(fieldErrors.dateFormat)}
                className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              >
                <option value="DMY">{tSettings("dmyLabel")}</option>
                <option value="YMD">{tSettings("ymdLabel")}</option>
              </select>
              <FieldError
                id={fieldErrorId("prefs", "dateFormat")}
                message={fieldErrors.dateFormat}
                className="mt-1 text-xs font-medium text-rose-600"
              />
            </label>
          </div>
          <p className="text-xs text-[#64748B]">{tSettings("timezoneCurrencyNote")}</p>
          {showSummaryError && (
            <p
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {translateValidation(t, formError)}
            </p>
          )}
          {state.message && !formError && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
            >
              {translateValidation(t, state.message)}
            </p>
          )}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-[#0F1C2E] bg-[#0F1C2E] px-5 text-xs font-semibold text-white transition hover:bg-[#1C324E] disabled:opacity-50 sm:w-auto sm:text-sm"
              data-keep-light-text
            >
              {pending ? tCommon("saving") : tSettings("savePreferences")}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
