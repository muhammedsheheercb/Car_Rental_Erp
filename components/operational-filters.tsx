"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { SlidersHorizontal } from "@/components/erp-icons";
import { InlineLoadingBar } from "@/components/loading-ui";
import {
  canonicalQuery,
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

const fields = [
  ["registration", "registrationNumber"],
  ["branch", "branch"],
  ["user", "user"],
  ["brand", "brand"],
  ["model", "model"],
] as const;

export function OperationalFilters({
  direction = "down",
  variant = "topbar",
}: {
  direction?: "down" | "up";
  variant?: "sidebar" | "mobileHeader" | "topbar";
}) {
  const tNav = useTranslations("nav");
  const tFilters = useTranslations("filters");
  const tCommon = useTranslations("common");
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const valuesRef = useRef<Record<string, string>>({});
  const activeParamsRef = useRef(new URLSearchParams(searchParams.toString()));
  const [syncGuard] = useState(createUrlSyncGuard);
  const containerRef = useRef<HTMLDetailsElement>(null);

  const activeCount = fields.filter(([name]) => Boolean(searchParams.get(name)?.trim())).length;

  const commitApply = (next: Record<string, string>) => {
    const base = activeParamsRef.current;
    const normalizedUpdates = Object.fromEntries(fields.map(([name]) => [name, next[name] ?? ""]));
    if (!hasSearchParamChanges(base, normalizedUpdates)) return;
    const params = new URLSearchParams(base.toString());
    for (const [name] of fields)
      normalizedUpdates[name]?.trim()
        ? params.set(name, normalizedUpdates[name].trim())
        : params.delete(name);
    params.delete("page");
    activeParamsRef.current = params;
    syncGuard.markDispatched(canonicalQuery(params));
    startTransition(() => router.replace(`${pathname}${params.size ? `?${params}` : ""}`));
  };

  const debouncedApply = useDebouncedCallback(
    (next: Record<string, string>) => commitApply(next),
    SEARCH_DEBOUNCE_MS,
  );

  const apply = (next: Record<string, string>) => {
    debouncedApply.cancel();
    commitApply(next);
  };

  useEffect(() => {
    const urlParams = new URLSearchParams(searchParams.toString());
    if (!syncGuard.shouldSyncFromUrl(canonicalQuery(urlParams), debouncedApply.isPending())) {
      return;
    }
    activeParamsRef.current = urlParams;
    const fromUrl = Object.fromEntries(fields.map(([name]) => [name, urlParams.get(name) ?? ""]));
    setValues(fromUrl);
    valuesRef.current = fromUrl;
  }, [debouncedApply, searchParams, syncGuard]);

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

  const summaryClass =
    variant === "mobileHeader"
      ? "relative inline-flex h-9 w-9 shrink-0 cursor-pointer list-none items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#F8FAFC] transition-colors hover:border-[#D8B467]/50 hover:bg-white/12 hover:text-[#F0D394]"
      : variant === "sidebar"
        ? "relative inline-flex h-8 w-8 shrink-0 cursor-pointer list-none items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#E2E8F0] transition-colors hover:border-[#D8B467]/50 hover:bg-[#D8B467]/15 hover:text-[#F0D394]"
        : "relative inline-flex h-9 shrink-0 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-[#D8DEE8] bg-white px-3 text-xs font-semibold text-[#334155] transition-colors hover:border-[#C89B4B] hover:text-[#8A6420]";

  return (
    <details
      ref={containerRef}
      open={open}
      onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}
      className="relative"
    >
      <summary aria-label={tNav("filters")} title={tNav("filters")} className={summaryClass}>
        <SlidersHorizontal className="h-4 w-4 shrink-0" />
        {variant === "topbar" && <span>{tNav("filters")}</span>}
        {activeCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -end-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C89B4B] px-1 font-mono text-[9px] font-bold leading-none text-[#0F1C2E]"
          >
            {activeCount}
          </span>
        )}
      </summary>
      <div
        className={`z-50 rounded-2xl border border-[var(--edge)] bg-white p-3.5 text-[#0F172A] shadow-2xl ${
          direction === "up"
            ? "fixed inset-x-3 bottom-20 mx-auto max-w-sm sm:absolute sm:inset-x-auto sm:bottom-11 sm:end-0 sm:w-80"
            : "fixed inset-x-3 top-[4.15rem] mx-auto max-w-sm sm:absolute sm:inset-x-auto sm:end-0 sm:top-11 sm:w-80"
        }`}
      >
        <p className="mb-2.5 text-xs text-[#64748B]">{tFilters("operationalHint")}</p>
        <div className="grid gap-2">
          {fields.map(([name, labelKey]) => (
            <label key={name} className="grid gap-1 text-xs font-medium text-[#334155]">
              {tFilters(labelKey)}
              <input
                value={values[name] ?? ""}
                maxLength={120}
                onChange={(event) => {
                  const next = { ...valuesRef.current, [name]: event.target.value };
                  setValues(next);
                  valuesRef.current = next;
                  debouncedApply.run(next);
                }}
                className="min-h-9 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
              />
            </label>
          ))}
        </div>
        <div className="mt-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                const next: Record<string, string> = {};
                setValues(next);
                valuesRef.current = next;
                apply(next);
              }}
              className="min-h-9 px-2 text-xs font-semibold text-[#8A6420] hover:underline"
            >
              {tCommon("clearFilters")}
            </button>
            {pending && <span className="text-xs text-[#64748B]">{tCommon("updating")}</span>}
          </div>
          <InlineLoadingBar pending={pending} />
        </div>
      </div>
    </details>
  );
}
