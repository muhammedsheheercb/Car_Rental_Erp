"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createBranchAction } from "@/app/[locale]/(protected)/admin/actions";
import { BranchCodePreview } from "@/components/branch-code-preview";
import { Building2, Plus } from "@/components/erp-icons";
import { TrimmedForm, TrimmedSubmitButton } from "@/components/trimmed-form";

export function AddBranchDrawerButton({ latestBranchKey }: { latestBranchKey: string }) {
  const tAdmin = useTranslations("admin");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [prevKey, setPrevKey] = useState(latestBranchKey);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (prevKey !== latestBranchKey) {
      setPrevKey(latestBranchKey);
      setOpen(false);
    }
  }, [latestBranchKey, prevKey]);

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
        className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#9A742E] px-4 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224] lg:hidden"
      >
        <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span>{tAdmin("newBranch")}</span>
      </button>

      {mounted &&
        open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tAdmin("newBranch")}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
            className="fixed inset-0 z-50 grid place-items-end bg-[#0F1C2E]/45 backdrop-blur-[2px] sm:place-items-center sm:p-4 lg:hidden"
          >
            <TrimmedForm
              action={createBranchAction}
              schemaName="branchCreate"
              className="max-h-[calc(100dvh-1rem)] w-full max-w-md overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-start shadow-2xl sm:rounded-2xl sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E5D3AD] bg-[#FAF4E6]">
                    <Building2 aria-hidden="true" className="h-4 w-4 text-[#8A6830]" />
                  </span>
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#9A7B4F]">
                      {tAdmin("eyebrow")}
                    </p>
                    <h2 className="text-base font-semibold text-[#0F172A]">
                      {tAdmin("newBranch")}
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

              <BranchCodePreview />
              <label className="mt-4 block text-xs font-medium text-[#334155]">
                {tAdmin("locationCol")}
                <input
                  name="location"
                  required
                  minLength={2}
                  maxLength={120}
                  className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] transition-colors focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
                />
              </label>
              <div className="mt-5 flex flex-col-reverse gap-2 min-[360px]:flex-row min-[360px]:justify-end">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[#D8DEE8] bg-white px-4 text-xs font-semibold text-[#334155] transition-colors hover:bg-[#F8FAFC]"
                >
                  {tCommon("cancel")}
                </button>
                <TrimmedSubmitButton
                  data-keep-light-text
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#9A742E] px-5 text-xs font-semibold text-white shadow-[0_3px_10px_rgba(154,116,46,0.28)] transition-colors hover:bg-[#846224]"
                >
                  <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
                  <span>{tAdmin("createBranch")}</span>
                </TrimmedSubmitButton>
              </div>
            </TrimmedForm>
          </div>,
          document.body,
        )}
    </>
  );
}
