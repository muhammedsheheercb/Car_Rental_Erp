"use client";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ButtonSpinner } from "@/components/button-spinner";

export function PrintButton() {
  const tCommon = useTranslations("common");
  const tDoc = useTranslations("documents");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const print = async () => {
    setPending(true);
    setError("");
    try {
      await document.fonts.ready;
      const images = [...document.querySelectorAll<HTMLImageElement>(".print-document img")];
      await Promise.all(images.map((img) => img.decode()));
      window.print();
    } catch {
      setError(tDoc("signatureUnavailableError"));
    } finally {
      setPending(false);
    }
  };
  return (
    <div className="print:hidden">
      <button
        type="button"
        data-keep-light-text
        aria-busy={pending || undefined}
        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#183953] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1f4868] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
        onClick={print}
      >
        {pending ? (
          <ButtonSpinner />
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4"
          >
            <path d="M6 9V3h12v6" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="7" rx="1" />
          </svg>
        )}
        <span>{pending ? tCommon("preparing") : tCommon("printA4")}</span>
      </button>
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
