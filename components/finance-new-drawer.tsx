"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      className="h-4 w-4"
    >
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}

export function FinanceDrawerButton({
  label,
  title,
  subtitle,
  variant = "primary",
  closeLabel = "Close",
  children,
}: {
  label: string;
  title: string;
  subtitle?: string;
  variant?: "primary" | "secondary";
  closeLabel?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.documentElement.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        data-keep-light-text={variant === "primary" ? "" : undefined}
        onClick={() => setOpen(true)}
        className={
          variant === "primary"
            ? "inline-flex min-h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:text-sm"
            : "inline-flex min-h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A] sm:text-sm"
        }
      >
        {label}
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex justify-end"
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label={closeLabel}
              onClick={() => setOpen(false)}
              className="flex-1 bg-[#0F1C2E]/40 backdrop-blur-[2px]"
            />

            <div className="relative z-10 flex h-dvh w-full max-w-[600px] flex-col border-s border-[var(--edge)] bg-[#F7F8FA] shadow-[-12px_0_40px_rgba(15,28,46,0.18)] rtl:shadow-[12px_0_40px_rgba(15,28,46,0.18)]">
              <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--edge)] bg-white px-4 py-4 sm:px-6">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-[#0F172A] sm:text-lg">
                    {title}
                  </h2>
                  {subtitle && <p className="mt-0.5 text-xs text-[var(--muted)]">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={closeLabel}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] bg-white text-[#475569] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
                >
                  <CloseIcon />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
                <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
                  {children}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
