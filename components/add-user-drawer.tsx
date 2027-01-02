"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, UserPlus } from "@/components/erp-icons";

export function AddUserDrawerButton({
  latestUserKey,
  children,
}: {
  latestUserKey: string;
  children: ReactNode;
}) {
  const tAdmin = useTranslations("admin");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [prevKey, setPrevKey] = useState(latestUserKey);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (prevKey !== latestUserKey) {
      setPrevKey(latestUserKey);
      setOpen(false);
    }
  }, [latestUserKey, prevKey]);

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
        data-keep-light-text
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] sm:text-sm"
      >
        <Plus className="h-4 w-4 shrink-0" />
        <span>{tAdmin("newUser")}</span>
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tAdmin("newUser")}
            className="fixed inset-0 z-50 flex justify-end"
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label={tCommon("close")}
              onClick={() => setOpen(false)}
              className="flex-1 bg-[#0F1C2E]/45 backdrop-blur-[2px]"
            />

            <div className="relative z-10 flex h-dvh w-full max-w-[560px] flex-col border-s border-[var(--edge)] bg-[#F7F8FA] text-start shadow-[-12px_0_40px_rgba(15,28,46,0.18)] rtl:shadow-[12px_0_40px_rgba(15,28,46,0.18)]">
              <header className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--edge)] bg-white px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                    <UserPlus className="h-4 w-4 text-[#8A6830]" />
                  </span>
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#9A7B4F]">
                      {tAdmin("eyebrow")}
                    </p>
                    <h2 className="text-base font-semibold text-[#0F172A] sm:text-lg">
                      {tAdmin("newUser")}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={tCommon("close")}
                  className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] bg-white text-lg text-[#475569] transition hover:border-[#C89B4B] hover:text-[#0F172A]"
                >
                  ×
                </button>
              </header>

              <div className="flex-1 overflow-y-auto px-5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6">
                {children}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
