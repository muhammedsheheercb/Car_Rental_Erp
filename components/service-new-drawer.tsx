"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ServiceForm } from "@/components/service-form";

function WrenchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2-2 2.3-2.3Z" />
    </svg>
  );
}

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

export function ServiceNewDrawer({
  latestServiceKey,
  formProps,
}: {
  latestServiceKey: string;
  formProps: ComponentProps<typeof ServiceForm>;
}) {
  const tService = useTranslations("service");
  const hasPreselect = Boolean(formProps.initialVehicleId);
  const [open, setOpen] = useState(hasPreselect);
  const [mounted, setMounted] = useState(false);
  const [prevKey, setPrevKey] = useState(latestServiceKey);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (prevKey !== latestServiceKey) {
      setPrevKey(latestServiceKey);
      setOpen(false);
    }
  }, [latestServiceKey, prevKey]);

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

  const drawer = (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={tService("newService")}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={tService("closeDrawer")}
        onClick={() => setOpen(false)}
        className="flex-1 bg-[#0F1C2E]/40 backdrop-blur-[2px]"
      />

      <div className="relative z-10 flex h-dvh w-full max-w-[600px] flex-col border-s border-[var(--edge)] bg-[#F7F8FA] shadow-[-12px_0_40px_rgba(15,28,46,0.18)] rtl:shadow-[12px_0_40px_rgba(15,28,46,0.18)]">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--edge)] bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-[#0F172A] sm:text-lg">
              {tService("newService")}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">{tService("newServiceHint")}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={tService("closeDrawer")}
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] bg-white text-[#475569] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
          >
            <CloseIcon />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          <div className="rounded-2xl border border-[var(--edge)] bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] sm:p-5">
            <ServiceForm {...formProps} drawerMode onCancel={() => setOpen(false)} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        data-keep-light-text
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:w-auto sm:text-sm"
      >
        <WrenchIcon />
        <span>{tService("newServiceButton")}</span>
      </button>
      {mounted && open ? createPortal(drawer, document.body) : null}
    </>
  );
}
