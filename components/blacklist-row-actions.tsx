"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  getCustomerBlacklistHistoryAction,
  updateBlacklistEntryAction,
} from "@/app/[locale]/(protected)/customers/actions";
import { ButtonSpinner } from "@/components/button-spinner";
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
      <div className="flex min-w-max flex-nowrap items-center justify-start gap-2 whitespace-nowrap">
        {canUpdate && entry.isActive && (
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex h-9 items-center rounded-lg border border-[#D8B467]/55 bg-[#FDF9F0] px-3 text-xs font-semibold text-[#7A5922] transition hover:border-[#B88A3B] hover:bg-[#F7EEDB]"
          >
            {tCommon("edit")}
          </button>
        )}
        <button
          type="button"
          onClick={openHistory}
          className="inline-flex h-9 items-center rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#334155] transition hover:border-[#94A3B8] hover:bg-[#F1F5F9]"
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
          className="fixed inset-0 z-[60] grid place-items-end bg-[#0B1523]/70 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              saveEdit(event.currentTarget);
            }}
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-x-hidden overflow-y-auto rounded-t-2xl border border-[#DDE3EC] bg-white text-start shadow-2xl sm:max-h-[90vh] sm:max-w-xl sm:rounded-2xl"
          >
            <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4 sm:px-6 sm:py-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A6420]">
                  {tBl("editEyebrow")}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">{tBl("editTitle")}</h2>
                <p className="mt-1 text-xs text-[#475569]">
                  {entry.customerName} · {entry.customerNumber}
                </p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                disabled={saving}
                onClick={() => setEditing(false)}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-lg text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
              >
                ×
              </button>
            </header>

            <div className="space-y-4 p-5 sm:p-6">
              <label className="grid gap-1.5 text-sm font-medium text-[#334155]">
                <span>{tCommon("reason")}</span>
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
                  className="min-h-11 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A]"
                />
              </label>
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "reason")}
                message={fieldErrors.reason}
                className="text-xs font-medium text-red-600"
              />

              <label className="grid gap-1.5 text-sm font-medium text-[#334155]">
                <span>{tCommon("description")}</span>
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
                  className="min-h-24 w-full rounded-lg border border-[#CBD5E1] bg-white p-3 text-sm text-[#0F172A]"
                />
              </label>
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "description")}
                message={fieldErrors.description}
                className="text-xs font-medium text-red-600"
              />

              <div className="grid gap-4 border-t border-[#E2E8F0] pt-4 sm:grid-cols-2">
                <label
                  htmlFor={`edit-bl-start-${entry.id}`}
                  className="text-sm font-medium text-[#334155]"
                >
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
                <label
                  htmlFor={`edit-bl-end-${entry.id}`}
                  className="text-sm font-medium text-[#334155]"
                >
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
                className="text-xs font-medium text-red-600"
              />
              <FieldError
                id={fieldErrorId(`bledit-${entry.id}`, "endsAt")}
                message={fieldErrors.endsAt}
                className="text-xs font-medium text-red-600"
              />
              {showSummaryError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {translateValidation(t, formError)}
                </p>
              )}
            </div>

            <footer className="sticky bottom-0 flex flex-col-reverse gap-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-lg border border-[#CBD5E1] bg-white px-4 text-sm font-medium text-[#334155] transition hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                {tCommon("cancel")}
              </button>
              <button
                type="submit"
                aria-busy={saving || undefined}
                disabled={saving}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#B88A3B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving && <ButtonSpinner />}
                <span>{saving ? tCommon("saving") : tCommon("saveChanges")}</span>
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
          className="fixed inset-0 z-[60] grid place-items-end bg-[#0B1523]/70 backdrop-blur-[2px] sm:place-items-center sm:p-4"
        >
          <section
            role="document"
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[#DDE3EC] bg-white text-start shadow-2xl sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="sticky top-0 flex items-start justify-between gap-3 border-b border-[#E2E8F0] bg-white px-5 py-4 sm:px-6 sm:py-5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#8A6420]">
                  {tBl("historyEyebrow")}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">{entry.customerName}</h2>
                <p className="mt-0.5 font-mono text-xs text-[#64748B]">
                  {entry.customerNumber}
                  {historyData ? ` · ${historyData.customer.mobile}` : ""}
                </p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={() => setHistoryOpen(false)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-lg text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                ×
              </button>
            </header>

            <div className="space-y-4 p-5 sm:p-6">
              {historyLoading && <p className="text-sm text-[#64748B]">{tBl("loadingHistory")}</p>}
              {historyError && (
                <div className="space-y-3">
                  <p role="alert" className="text-sm text-rose-700">
                    {historyError}
                  </p>
                  <button
                    type="button"
                    onClick={openHistory}
                    className="min-h-10 rounded-xl border border-[#D8DEE8] bg-white px-3 text-sm font-medium text-[#334155]"
                  >
                    {tCommon("retry")}
                  </button>
                </div>
              )}
              {historyData && (
                <>
                  <p className="text-sm font-medium text-[#64748B]">
                    {tBl("totalHistory", { count: historyData.entries.length })}
                  </p>
                  <div className="space-y-3">
                    {historyData.entries.map((item) => (
                      <article
                        key={item.id}
                        className={`rounded-xl border border-s-4 border-[#E2E8F0] bg-[#FAFBFD] p-4 text-sm ${
                          item.isActive ? "border-s-rose-500" : "border-s-slate-300"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="break-words font-semibold text-[#0F172A]">
                            {item.reason}
                          </h3>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                              item.isActive
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : "border-slate-200 bg-slate-100 text-slate-700"
                            }`}
                          >
                            {item.isActive ? tStatus("ACTIVE") : tStatus("REMOVED")}
                          </span>
                        </div>
                        <p className="mt-2 break-words text-[#334155]">{item.description}</p>
                        <dl className="mt-3 grid gap-2 text-xs text-[#64748B] sm:grid-cols-2">
                          <div>
                            <dt>{tBl("effectivePeriodCol")}</dt>
                            <dd className="font-medium text-[#0F172A]">
                              {item.startsAt ?? "—"} – {item.endsAt ?? "—"}
                            </dd>
                          </div>
                          <div>
                            <dt>{tBl("recordedBy")}</dt>
                            <dd className="font-medium text-[#0F172A]">
                              {item.recordedBy ?? tCommon("system")}
                            </dd>
                          </div>
                          <div>
                            <dt>{tBl("createdOman")}</dt>
                            <dd className="font-medium text-[#0F172A]">
                              {formatOmanDateTime(item.createdAt)}
                            </dd>
                          </div>
                          <div>
                            <dt>{tBl("removedOman")}</dt>
                            <dd className="font-medium text-[#0F172A]">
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
