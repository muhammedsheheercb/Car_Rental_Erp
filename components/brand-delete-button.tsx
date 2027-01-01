"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { deleteBrandAction } from "@/app/[locale]/(protected)/fleet/actions";
import { ButtonSpinner } from "./button-spinner";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";

export function BrandDeleteButton({ id }: { id: string }) {
  const tMaster = useTranslations("fleet.master");
  const tCommon = useTranslations("common");
  const [pending, startTransition] = useTransition();
  const { show } = useToast();
  return (
    <ConfirmDialog
      title={tMaster("deleteBrandTitle")}
      description={tMaster("deleteBrandDesc")}
      confirmLabel={tCommon("delete")}
      processingLabel={tCommon("deleting")}
      pending={pending}
      onConfirm={() =>
        startTransition(async () => {
          const result = await deleteBrandAction(id);
          show(result.message, result.ok ? "success" : "error", `brand-delete:${id}`);
        })
      }
      trigger={
        <button
          type="button"
          disabled={pending}
          aria-busy={pending || undefined}
          className="inline-flex min-h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100/80 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <ButtonSpinner className="h-3.5 w-3.5" />
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5 shrink-0"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4h8v2" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            </svg>
          )}
          <span>{pending ? tCommon("deleting") : tCommon("delete")}</span>
        </button>
      }
    />
  );
}
