"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { logoutAction } from "@/app/[locale]/(protected)/actions";
import { LogOut } from "@/components/erp-icons";
import { ConfirmDialog } from "./confirm-dialog";

export function LogoutButton({
  variant = "topbar",
}: {
  variant?: "sidebar" | "drawer" | "topbar";
}) {
  const tAuth = useTranslations("auth");
  const tNav = useTranslations("nav");
  const [pending, startTransition] = useTransition();

  const triggerClass =
    variant === "sidebar"
      ? "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#E2E8F0] transition-colors hover:border-rose-400/50 hover:bg-rose-500/20 hover:text-rose-200"
      : variant === "drawer"
        ? "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-400/35 bg-rose-500/15 px-3 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/25"
        : "inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#334155] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700";

  return (
    <ConfirmDialog
      title={tAuth("logoutTitle")}
      description={tAuth("logoutDescription")}
      confirmLabel={tNav("logout")}
      processingLabel={tAuth("loggingOut")}
      pending={pending}
      onConfirm={() => {
        startTransition(async () => {
          await logoutAction();
        });
      }}
      trigger={
        <button
          type="button"
          aria-label={tNav("logout")}
          title={tNav("logout")}
          className={triggerClass}
        >
          <LogOut className="h-4 w-4 shrink-0 rtl:scale-x-[-1]" />
          {variant !== "sidebar" && <span>{tNav("logout")}</span>}
        </button>
      }
    />
  );
}
