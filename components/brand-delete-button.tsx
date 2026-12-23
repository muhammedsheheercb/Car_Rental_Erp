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
          className="inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-red-300 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending && <ButtonSpinner className="h-3.5 w-3.5" />}
          <span>{pending ? tCommon("deleting") : tCommon("delete")}</span>
        </button>
      }
    />
  );
}
