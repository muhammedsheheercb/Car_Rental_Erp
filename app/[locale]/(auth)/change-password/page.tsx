"use client";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { settingsPasswordSchema } from "@/features/auth/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { changePasswordAction } from "./actions";

export default function ChangePasswordPage() {
  const t = useTranslations();
  const tAuth = useTranslations("auth");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(changePasswordAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const { fieldErrors, formError, clearField, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );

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
    <main className="grid min-h-screen place-items-center p-5">
      <form
        noValidate
        action={action}
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-3xl border border-[var(--edge)] bg-[var(--surface)] p-7"
      >
        <p className="text-xs font-semibold tracking-[.2em] text-[var(--accent-ink)]">
          {tAuth("securityRequired")}
        </p>
        <h1 className="mt-4 text-3xl font-semibold">{tAuth("setPasswordTitle")}</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">{tAuth("setPasswordSubtitle")}</p>
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            aria-pressed={showPasswords}
            onClick={() => setShowPasswords((v) => !v)}
            className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
          >
            {showPasswords ? tAuth("hidePassword") : tAuth("showPassword")}
          </button>
        </div>
        <label className="mt-2 block text-sm">
          {tAuth("currentPassword")}
          <input
            required
            aria-required="true"
            name="currentPassword"
            type={showPasswords ? "text" : "password"}
            autoComplete="current-password"
            maxLength={128}
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              clearField("currentPassword");
            }}
            aria-invalid={Boolean(fieldErrors.currentPassword)}
            aria-describedby={
              fieldErrors.currentPassword ? fieldErrorId("chpw", "currentPassword") : undefined
            }
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] px-3"
          />
          <FieldError
            id={fieldErrorId("chpw", "currentPassword")}
            message={fieldErrors.currentPassword}
            className="mt-1 text-xs text-red-700"
          />
        </label>
        <label className="mt-4 block text-sm">
          {tAuth("newPassword")}
          <input
            required
            aria-required="true"
            name="newPassword"
            minLength={12}
            maxLength={128}
            type={showPasswords ? "text" : "password"}
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              clearField("newPassword");
            }}
            aria-invalid={Boolean(fieldErrors.newPassword)}
            aria-describedby={
              fieldErrors.newPassword ? fieldErrorId("chpw", "newPassword") : undefined
            }
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] px-3"
          />
          <FieldError
            id={fieldErrorId("chpw", "newPassword")}
            message={fieldErrors.newPassword}
            className="mt-1 text-xs text-red-700"
          />
        </label>
        <label className="mt-4 block text-sm">
          {tAuth("confirmPassword")}
          <input
            required
            aria-required="true"
            name="confirmPassword"
            minLength={12}
            maxLength={128}
            type={showPasswords ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              clearField("confirmPassword");
            }}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword ? fieldErrorId("chpw", "confirmPassword") : undefined
            }
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] px-3"
          />
          <FieldError
            id={fieldErrorId("chpw", "confirmPassword")}
            message={fieldErrors.confirmPassword}
            className="mt-1 text-xs text-red-700"
          />
        </label>
        {showSummaryError && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {translateValidation(t, formError)}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && <ButtonSpinner />}
          <span>{pending ? tCommon("saving") : tAuth("secureAccount")}</span>
        </button>
      </form>
    </main>
  );
}
