"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { ButtonSpinner } from "@/components/button-spinner";

export type BranchFilterOption = {
  id: string;
  name: string;
  code: string;
};

function BranchIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4 20V6l8-3 8 3v14" />
      <path d="M9 10h2M13 10h2M9 14h2M13 14h2" />
      <path d="M10 20v-3h4v3" />
    </svg>
  );
}

function AllBranchesIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="3" y="4" width="7" height="16" rx="1" />
      <rect x="14" y="8" width="7" height="12" rx="1" />
      <path d="M6.5 8h.01M6.5 12h.01M6.5 16h.01M17.5 12h.01M17.5 16h.01" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#8A6830]"
    >
      <path d="m4.5 10.5 3.5 3.5 7.5-7.5" />
    </svg>
  );
}

export function DashboardBranchFilter({
  branches,
  selectedBranchId,
}: {
  branches: BranchFilterOption[];
  selectedBranchId: string;
}) {
  const tCommon = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = branches.find((b) => b.id === selectedBranchId) ?? null;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function selectBranch(branchId: string) {
    setOpen(false);
    if (branchId === selectedBranchId) return;
    const params = new URLSearchParams(searchParams.toString());
    if (branchId) params.set("branch", branchId);
    else params.delete("branch");
    const nextHref = `${pathname}${params.size ? `?${params.toString()}` : ""}`;
    startTransition(() => {
      router.replace(nextHref as never, { scroll: false });
    });
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-auto">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={tCommon("branch")}
        className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--surface)] px-3.5 py-2 text-start text-xs font-medium text-[#161513] shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-colors hover:border-[#C89B4B] focus-visible:border-[#C89B4B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89B4B]/30 sm:min-w-[215px] sm:max-w-[280px] sm:text-sm"
      >
        <span className="flex min-w-0 items-center gap-2">
          {pending ? (
            <ButtonSpinner className="h-4 w-4 text-[#8A6830]" />
          ) : selected ? (
            <BranchIcon className="h-4 w-4 shrink-0 text-[#8A6830]" />
          ) : (
            <AllBranchesIcon className="h-4 w-4 shrink-0 text-[#64748B]" />
          )}
          <span className="truncate">
            {selected ? selected.name : tCommon("allPermittedBranches")}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="m6 8 4 4 4-4" />
        </svg>
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={tCommon("branch")}
          className="absolute start-0 end-0 top-[calc(100%+6px)] z-40 max-h-72 overflow-y-auto rounded-xl border border-[var(--edge)] bg-[var(--surface)] p-1.5 shadow-[0_12px_32px_rgba(15,23,42,0.14)] sm:start-auto sm:end-0 sm:min-w-[260px] sm:max-w-[320px]"
        >
          <button
            type="button"
            role="option"
            aria-selected={!selectedBranchId}
            onClick={() => selectBranch("")}
            className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs transition-colors sm:text-sm ${
              !selectedBranchId
                ? "bg-[#FAF6EC] font-semibold text-[#161513]"
                : "text-[#334155] hover:bg-[var(--raised)]"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--edge)] bg-[var(--raised)] text-[#475569]">
                <AllBranchesIcon className="h-3.5 w-3.5" />
              </span>
              <span className="truncate">{tCommon("allPermittedBranches")}</span>
            </span>
            {!selectedBranchId && <CheckIcon />}
          </button>

          <div className="my-1 border-t border-[var(--edge)]" />

          {branches.map((branch) => {
            const isSelected = branch.id === selectedBranchId;
            return (
              <button
                key={branch.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => selectBranch(branch.id)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs transition-colors sm:text-sm ${
                  isSelected
                    ? "bg-[#FAF6EC] font-semibold text-[#161513]"
                    : "text-[#334155] hover:bg-[var(--raised)]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      isSelected
                        ? "border-[#D8B467] bg-[#FBF4E4] text-[#8A6830]"
                        : "border-[var(--edge)] bg-[var(--raised)] text-[#475569]"
                    }`}
                  >
                    <BranchIcon className="h-3.5 w-3.5" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium leading-tight">{branch.name}</span>
                    <span className="truncate font-mono text-[10.5px] leading-tight text-[var(--muted)]">
                      {branch.code}
                    </span>
                  </span>
                </span>
                {isSelected && <CheckIcon />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
