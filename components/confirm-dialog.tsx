"use client";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { ButtonSpinner } from "./button-spinner";
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  onConfirm,
  pending = false,
  processingLabel,
  alternativeLabel,
  onAlternative,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: {
  trigger?: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  pending?: boolean;
  processingLabel?: string;
  alternativeLabel?: string;
  onAlternative?: () => void | Promise<void>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useTranslations("common");
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      controlledOnOpenChange?.(next);
    },
    [controlledOnOpenChange, isControlled],
  );
  const [working, setWorking] = useState(false);
  const awaitingPending = useRef(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (pending) {
      wasPending.current = true;
    } else if (wasPending.current && awaitingPending.current) {
      wasPending.current = false;
      awaitingPending.current = false;
      setOpen(false);
    }
  }, [pending, setOpen]);

  const run = async (action: () => void | Promise<void>) => {
    setWorking(true);
    try {
      const result = action();
      if (result && typeof (result as Promise<void>).then === "function") {
        await result;
        if (!pending) setOpen(false);
        else awaitingPending.current = true;
      } else {
        awaitingPending.current = true;
        // If the caller does not flip `pending` to true synchronously/next tick, close gracefully
        setTimeout(() => {
          if (awaitingPending.current && !wasPending.current) {
            awaitingPending.current = false;
            setOpen(false);
          }
        }, 60);
      }
    } finally {
      setWorking(false);
    }
  };
  const busy = pending || working;
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
    >
      {trigger && <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(calc(100vw-1.5rem),28rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-2xl sm:p-6">
          <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-[var(--muted)]">
            {description}
          </AlertDialog.Description>
          <div className="mt-6 flex flex-col-reverse gap-3 min-[360px]:flex-row min-[360px]:justify-end">
            <AlertDialog.Cancel
              disabled={busy}
              className="min-h-11 rounded-full border border-[var(--edge)] px-4 text-sm font-medium text-[var(--ink)] hover:bg-[var(--raised)]"
            >
              {t("cancel")}
            </AlertDialog.Cancel>
            {alternativeLabel && onAlternative && (
              <AlertDialog.Action
                onClick={(event) => {
                  event.preventDefault();
                  void run(onAlternative);
                }}
                disabled={busy}
                aria-busy={busy || undefined}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--edge)] px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy && <ButtonSpinner />}
                <span>{busy ? (processingLabel ?? t("working")) : alternativeLabel}</span>
              </AlertDialog.Action>
            )}
            <AlertDialog.Action
              onClick={(event) => {
                event.preventDefault();
                void run(onConfirm);
              }}
              disabled={busy}
              aria-busy={busy || undefined}
              data-keep-light-text
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#161513] px-5 text-sm font-semibold text-[#FAF8F5] hover:bg-[#292623] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy && <ButtonSpinner />}
              <span>{busy ? (processingLabel ?? confirmLabel) : confirmLabel}</span>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
