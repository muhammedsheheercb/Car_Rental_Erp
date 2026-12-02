"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  getCustomerBlacklistHistoryAction,
  updateBlacklistEntryAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { blacklistUpdateSchema } from "@/features/customers/schemas";
import { translateValidation } from "@/lib/i18n-helpers";
import { useFormValidation } from "@/lib/use-form-validation";
import { CalendarInput } from "./calendar-input";
import { useToast } from "./toast";
import { UnblacklistButton } from "./unblacklist-button";

type HistoryPayload = Awaited<ReturnType<typeof getCustomerBlacklistHistoryAction>>;

const formatOmanDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Muscat",
    dateStyle: "medium",
    timeStyle: "short",
  });

export function BlacklistRowActions({
  entry,
  canUpdate,
}: {
  entry: {
    id: string;
    customerId: string;
    customerName: string;
    customerNumber: string;
    reason: string;
    description: string;
    startsAt: string | null;
    endsAt: string | null;
    isActive: boolean;
  };
  canUpdate: boolean;
}) {
  const t = useTranslations();
  const tBl = useTranslations("customers.blacklistPage");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reason, setReason] = useState(entry.reason);
  const [description, setDescription] = useState(entry.description);
  const [startsAt, setStartsAt] = useState(entry.startsAt ?? "");
  const [endsAt, setEndsAt] = useState(entry.endsAt ?? "");
  const [saving, startSave] = useTransition();
  const [historyLoading, startHistory] = useTransition();
  const [historyError, setHistoryError] = useState("");
  const [historyData, setHistoryData] = useState<HistoryPayload | null>(null);
  const { show } = useToast();
  const router = useRouter();
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation();

  const openEdit = () => {
    setReason(entry.reason);
    setDescription(entry.description);
    setStartsAt(entry.startsAt ?? "");
    setEndsAt(entry.endsAt ?? "");
    resetErrors();
    setEditing(true);
  };

  const saveEdit = (form: HTMLFormElement) => {
    const check = validate(
      blacklistUpdateSchema,
      { id: entry.id, reason, description, startsAt, endsAt },
      "Check the blacklist details.",
      form,
    );
    if (!check.ok) return;
    startSave(async () => {
      try {
        const result = await updateBlacklistEntryAction({
          id: entry.id,
          reason,
          description,
          startsAt,
          endsAt,
        });
        if (!result.ok) {
          setErrors(result.message, result.fieldErrors ?? {});
          show(result.message, "error", `blacklist-edit-${entry.id}-${Date.now()}`);
          return;
        }
        show(result.message, "success", `blacklist-edit-${entry.id}-${Date.now()}`);
        setEditing(false);
        router.refresh();
      } catch {
        setErrors("We could not update this blacklist record. Please retry.");
      }
    });
  };

  const openHistory = () => {
    setHistoryOpen(true);
    setHistoryError("");
    setHistoryData(null);
    startHistory(async () => {
      try {
        setHistoryData(await getCustomerBlacklistHistoryAction(entry.customerId));
      } catch (cause) {
        const raw = cause instanceof Error ? cause.message : "Could not load blacklist history.";
        setHistoryError(translateValidation(t, raw));
      }
    });
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        {canUpdate && entry.isActive && (
          <button
            type="button"
            onClick={openEdit}
            className="min-h-10 rounded-lg px-2 text-sm font-medium text-[var(--accent)]"
          >
            {tCommon("edit")}
          </button>
        )}
        <button
          type="button"
          onClick={openHistory}
          className="min-h-10 rounded-lg border border-[var(--edge)] px-2.5 text-sm"
        >
          {tBl("history")}
        </button>
        {canUpdate && entry.isActive && (
          <UnblacklistButton
            id={entry.id}
            name={entry.customerName}
            customerNumber={entry.customerNumber}
            reason={entry.reason}
          />
        )}
      </div>

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tBl("editTitle")}
          onMouseDown={() => !saving && setEditing(false)}
          className="fixed inset-0 z-[60] grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              saveEdit(event.currentTarget);
            }}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] text-start sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-[var(--edge)] bg-[var(--raised)] p-5 sm:p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  {tBl("editEyebrow")}
                </p>
                <h2 className="mt-1 text-xl font-semibold">{tBl("editTitle")}</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  {entry.customerName} · {entry.customerNumber}
                </p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={saving}
                onClick={() => setEditing(false)}
                className="min-h-11 px-3 text-lg"
              >
                ×
              </button>
            </header>

            <div className="space-y-4 p-5 sm:p-6">
              <label className="block text-sm">
                {tCommon("reason")}
                <input
                  name="reason"
                  required
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    clearField("reason");
                  }}
                  aria-invalid={Boolean(fieldErrors.reason)}
                  aria-describedby={
                    fieldErrors.reason ? fieldErrorId(`bledit-${entry.id}`, "reason") : undefined
                  }
                  maxLength={300}
                  className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
                />
              </label>
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "reason")}
                message={fieldErrors.reason}
                className="text-sm text-red-400"
              />

              <label className="block text-sm">
                {tCommon("description")}
                <textarea
                  name="description"
                  required
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    clearField("description");
                  }}
                  aria-invalid={Boolean(fieldErrors.description)}
                  aria-describedby={
                    fieldErrors.description
                      ? fieldErrorId(`bledit-${entry.id}`, "description")
                      : undefined
                  }
                  maxLength={2000}
                  className="mt-2 min-h-28 w-full rounded-lg border border-[var(--edge)] bg-black/20 p-3"
                />
              </label>
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "description")}
                message={fieldErrors.description}
                className="text-sm text-red-400"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <label htmlFor={`edit-bl-start-${entry.id}`} className="text-sm">
                  {tBl("startDateOptional")}
                  <CalendarInput
                    id={`edit-bl-start-${entry.id}`}
                    value={startsAt}
                    ariaInvalid={Boolean(fieldErrors.startsAt)}
                    onChange={(val) => {
                      setStartsAt(val);
                      clearField("startsAt");
                      clearField("endsAt");
                    }}
                  />
                </label>
                <label htmlFor={`edit-bl-end-${entry.id}`} className="text-sm">
                  {tBl("endDateOptional")}
                  <CalendarInput
                    id={`edit-bl-end-${entry.id}`}
                    value={endsAt}
                    min={startsAt || undefined}
                    ariaInvalid={Boolean(fieldErrors.endsAt)}
                    onChange={(val) => {
                      setEndsAt(val);
                      clearField("endsAt");
                    }}
                  />
                </label>
              </div>
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "startsAt")}
                message={fieldErrors.startsAt}
                className="text-sm text-red-400"
              />
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "endsAt")}
                message={fieldErrors.endsAt}
                className="text-sm text-red-400"
              />
              {showSummaryError && (
                <p role="alert" className="text-sm text-red-400">
                  {translateValidation(t, formError)}
                </p>
              )}
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-[var(--edge)] bg-[var(--raised)] p-5 sm:flex-row sm:justify-end sm:p-6">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:opacity-60"
              >
                {saving ? tCommon("saving") : tCommon("saveChanges")}
              </button>
            </footer>
          </form>
        </div>
      )}

      {historyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tBl("historyEyebrow")}
          onMouseDown={() => setHistoryOpen(false)}
          className="fixed inset-0 z-[60] grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
        >
          <section
            role="document"
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] text-start sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-[var(--edge)] bg-[var(--raised)] p-5 sm:p-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent)]">
                  {tBl("historyEyebrow")}
                </p>
                <h2 className="mt-1 text-xl font-semibold">{entry.customerName}</h2>
                <p className="mt-1 font-mono text-xs text-[var(--muted)]">
                  {entry.customerNumber}
                  {historyData ? ` · ${historyData.customer.mobile}` : ""}
                </p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={() => setHistoryOpen(false)}
                className="min-h-11 px-3 text-lg"
              >
                ×
              </button>
            </header>

            <div className="space-y-4 p-5 sm:p-6">
              {historyLoading && (
                <p className="text-sm text-[var(--muted)]">{tBl("loadingHistory")}</p>
              )}
              {historyError && (
                <div className="space-y-3">
                  <p role="alert" className="text-sm text-red-300">
                    {historyError}
                  </p>
                  <button
                    type="button"
                    onClick={openHistory}
                    className="min-h-10 rounded-lg border border-[var(--edge)] px-3 text-sm"
                  >
                    {tCommon("retry")}
                  </button>
                </div>
              )}
              {historyData && (
                <>
                  <p className="text-sm text-[var(--muted)]">
                    {tBl("totalHistory", { count: historyData.entries.length })}
                  </p>
                  <div className="space-y-3">
                    {historyData.entries.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-xl border border-[var(--edge)] bg-[var(--surface)] p-4 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="break-words font-semibold">{item.reason}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs ${item.isActive ? "bg-red-400/20 text-red-200" : "bg-white/10 text-[var(--muted)]"}`}
                          >
                            {item.isActive ? tStatus("ACTIVE") : tStatus("REMOVED")}
                          </span>
                        </div>
                        <p className="mt-2 break-words text-[var(--ink)]">{item.description}</p>
                        <dl className="mt-3 grid gap-2 text-xs text-[var(--muted)] sm:grid-cols-2">
                          <div>
                            <dt>{tBl("effectivePeriodCol")}</dt>
                            <dd className="text-[var(--ink)]">
                              {item.startsAt ?? "—"} – {item.endsAt ?? "—"}
                            </dd>
                          </div>
                          <div>
                            <dt>{tBl("recordedBy")}</dt>
                            <dd className="text-[var(--ink)]">
                              {item.recordedBy ?? tCommon("system")}
                            </dd>
                          </div>
                          <div>
                            <dt>{tBl("createdOman")}</dt>
                            <dd className="text-[var(--ink)]">
                              {formatOmanDateTime(item.createdAt)}
                            </dd>
                          </div>
                          <div>
                            <dt>{tBl("removedOman")}</dt>
                            <dd className="text-[var(--ink)]">
                              {item.deactivatedAt ? formatOmanDateTime(item.deactivatedAt) : "—"}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
