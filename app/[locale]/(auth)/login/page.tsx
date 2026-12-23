"use client";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { LanguageSwitcher } from "@/components/language-switcher";
import { useToast } from "@/components/toast";
import { loginSchema } from "@/features/auth/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { loginAction } from "./actions";
export default function LoginPage() {
  const t = useTranslations();
  const tAuth = useTranslations("auth");
  const [state, action, pending] = useActionState(loginAction, INITIAL_ACTION_STATE);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const attemptRef = useRef(0);
  const { show } = useToast();
  const { fieldErrors, formError, clearField, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );
  useEffect(() => {
    if (state.error) show(state.error, "error", `login-error-${attemptRef.current}`);
  }, [show, state]);
  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));
  return (
    <main
      data-dark-surface
      className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0D0C0B] p-5 text-[#F6F3EC]"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-cover bg-center opacity-55"
        style={{ backgroundImage: "url('/images/login-oman-night.png')" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0D0C0B] via-[#0D0C0B]/88 to-[#0D0C0B]/50"
      />
      <form
        noValidate
        action={action}
        onSubmit={(event) => {
          const check = validate(
            loginSchema,
            { username, password },
            "Enter a valid username and password.",
            event.currentTarget,
          );
          if (!check.ok) {
            event.preventDefault();
            return;
          }
          attemptRef.current += 1;
        }}
        className="relative w-full max-w-sm rounded-3xl border border-[#CFA968]/25 bg-[#12110F]/95 p-7 shadow-2xl backdrop-blur"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold tracking-[.22em] text-[#CFA968]">{t("appName")}</p>
          <LanguageSwitcher className="rounded-full border border-[#CFA968]/35 px-3 py-1 text-xs font-medium text-[#CFA968] hover:bg-[#CFA968]/15" />
        </div>
        <h1 className="mt-4 text-3xl font-semibold">{tAuth("welcomeBack")}</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">{tAuth("signInSubtitle")}</p>
        <label className="mt-7 block text-sm">
          {tAuth("username")}
          <input
            name="username"
            autoComplete="username"
            minLength={3}
            maxLength={64}
            pattern="[A-Za-z0-9._\-]{3,64}"
            value={username}
            onChange={(event) => {
              setUsername(event.target.value);
              clearField("username");
            }}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={fieldErrors.username ? fieldErrorId("login", "username") : undefined}
            required
            className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
          />
          <FieldError id={fieldErrorId("login", "username")} message={fieldErrors.username} />
        </label>
        <label className="mt-4 block text-sm">
          {tAuth("password")}
          <span className="relative mt-2 block">
            <input
              name="password"
              type={passwordVisible ? "text" : "password"}
              autoComplete="current-password"
              maxLength={128}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearField("password");
              }}
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? fieldErrorId("login", "password") : undefined
              }
              required
              className="min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3 pe-12"
            />
            <button
              type="button"
              aria-label={passwordVisible ? tAuth("hidePassword") : tAuth("showPassword")}
              aria-pressed={passwordVisible}
              onClick={() => setPasswordVisible((visible) => !visible)}
              className="absolute inset-y-0 end-0 grid min-h-11 w-11 place-items-center text-[var(--muted)] hover:text-white"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5 fill-none stroke-current stroke-2"
              >
                <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
                <circle cx="12" cy="12" r="2.5" />
                {passwordVisible && <path d="m4 4 16 16" />}
              </svg>
            </button>
          </span>
          <FieldError id={fieldErrorId("login", "password")} message={fieldErrors.password} />
        </label>
        {showSummaryError && (
          <p role="alert" className="mt-4 text-sm text-red-400">
            {translateValidation(t, formError)}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          className="mt-7 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && <ButtonSpinner />}
          <span>{pending ? tAuth("signingIn") : tAuth("signIn")}</span>
        </button>
      </form>
    </main>
  );
}
