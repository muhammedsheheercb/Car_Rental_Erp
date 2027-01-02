"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createBrandAction } from "@/app/[locale]/(protected)/fleet/actions";
import { TrimmedForm, TrimmedSubmitButton } from "@/components/trimmed-form";

function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="h-4 w-4 shrink-0"
    >
      <path d="M10 4v12M4 10h12" />
    </svg>
  );
}

function TagIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#8A6830]"
    >
      <path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z" />
      <circle cx="7" cy="7" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function AddBrandDrawerButton({ latestBrandKey }: { latestBrandKey: string }) {
  const tMaster = useTranslations("fleet.master");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [prevKey, setPrevKey] = useState(latestBrandKey);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Auto-close after a new brand is created and the server list refreshes.
  useEffect(() => {
    if (prevKey !== latestBrandKey) {
      setPrevKey(latestBrandKey);
      setOpen(false);
    }
  }, [latestBrandKey, prevKey]);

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
        className="inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] lg:hidden"
      >
        <PlusIcon />
        <span>{tMaster("addBrand")}</span>
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tMaster("addBrand")}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
            className="fixed inset-0 z-50 grid place-items-end bg-[#0F1C2E]/45 backdrop-blur-[2px] sm:place-items-center sm:p-4 lg:hidden"
          >
            <TrimmedForm
              action={createBrandAction}
              schemaName="brandCreate"
              className="max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-start shadow-2xl sm:rounded-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                    <TagIcon />
                  </span>
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#9A7B4F]">
                      {tMaster("eyebrow")}
                    </p>
                    <h2 className="text-base font-semibold text-[#0F172A]">
                      {tMaster("addBrand")}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={tCommon("close")}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--edge)] text-[#475569] hover:border-[#C89B4B] hover:text-[#0F172A]"
                >
                  ×
                </button>
              </div>

              <div className="mt-4 space-y-4">
                <label className="block text-xs font-medium text-[#334155]">
                  {tMaster("brandName")}
                  <input
                    required
                    maxLength={100}
                    name="name"
                    placeholder="Toyota"
                    className="mt-1.5 min-h-10 w-full rounded-xl border border-[var(--edge)] bg-white px-3 text-sm text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20"
                  />
                </label>

                <label className="block text-xs font-medium text-[#334155]">
                  {tMaster("modelsOnePerLine")}
                  <textarea
                    required
                    name="models"
                    placeholder="Camry&#10;Corolla"
                    className="mt-1.5 min-h-32 w-full rounded-xl border border-[var(--edge)] bg-white p-3 text-sm text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20"
                  />
                </label>

                <div className="flex flex-col-reverse gap-2 pt-1 min-[360px]:flex-row min-[360px]:justify-end">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--edge)] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#0F172A]"
                  >
                    {tCommon("cancel")}
                  </button>
                  <TrimmedSubmitButton
                    data-keep-light-text
                    className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224]"
                  >
                    <PlusIcon />
                    <span>{tMaster("saveBrand")}</span>
                  </TrimmedSubmitButton>
                </div>
              </div>
            </TrimmedForm>
          </div>,
          document.body,
        )}
    </>
  );
}
