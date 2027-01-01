"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { InlineLoadingBar } from "@/components/loading-ui";
import {
  canonicalQuery,
  createUrlSyncGuard,
  hasSearchParamChanges,
  SEARCH_DEBOUNCE_MS,
  useDebouncedCallback,
} from "@/lib/use-debounced-callback";

function SearchIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 shrink-0 text-[#94A3B8]"
    >
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.5 13.5 3.5 3.5" />
    </svg>
  );
}

export function MasterSearch({
  initialValue,
  placeholder,
}: {
  initialValue: string;
  placeholder?: string;
}) {
  const tCommon = useTranslations("common");
  const tMaster = useTranslations("fleet.master");
  const [value, setValue] = useState(initialValue);
  const [syncGuard] = useState(createUrlSyncGuard);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeParamsRef = useRef(new URLSearchParams(searchParams.toString()));
  const [pending, start] = useTransition();

  function commitSearch(next: string) {
    const base = activeParamsRef.current;
    if (!hasSearchParamChanges(base, { q: next })) return;
    const params = new URLSearchParams(base.toString());
    const trimmed = next.trim();
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    params.delete("page");
    activeParamsRef.current = params;
    syncGuard.markDispatched(canonicalQuery(params));
    start(() => router.replace(`${pathname}${params.size ? `?${params}` : ""}`));
  }

  const debouncedSearch = useDebouncedCallback(
    (next: string) => commitSearch(next),
    SEARCH_DEBOUNCE_MS,
  );

  function handleChange(next: string) {
    setValue(next);
    debouncedSearch.run(next);
  }

  function handleClear() {
    debouncedSearch.cancel();
    setValue("");
    commitSearch("");
  }

  useEffect(() => {
    const urlParams = new URLSearchParams(searchParams.toString());
    if (!syncGuard.shouldSyncFromUrl(canonicalQuery(urlParams), debouncedSearch.isPending())) {
      return;
    }
    activeParamsRef.current = urlParams;
    setValue(urlParams.get("q") ?? "");
  }, [debouncedSearch, searchParams, syncGuard]);

  return (
    <div className="w-full min-w-0 space-y-2" aria-busy={pending}>
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center">
            <SearchIcon />
          </span>
          <input
            value={value}
            maxLength={120}
            aria-label={placeholder ?? tMaster("searchPlaceholder")}
            onChange={(event) => handleChange(event.target.value)}
            placeholder={placeholder ?? tMaster("searchPlaceholder")}
            className="min-h-10 w-full min-w-0 rounded-xl border border-[var(--edge)] bg-white pe-3 ps-9 text-xs text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus:border-[#C89B4B] focus:outline-none focus:ring-2 focus:ring-[#C89B4B]/20 sm:text-sm"
          />
        </div>
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex min-h-10 shrink-0 cursor-pointer items-center rounded-xl border border-[var(--edge)] bg-white px-3.5 text-xs font-semibold text-[#8A6830] transition-colors hover:border-[#C89B4B] hover:bg-[#FAF6EC]"
          >
            {tCommon("clear")}
          </button>
        )}
        {pending && (
          <span className="self-center text-xs text-[var(--muted)]">{tCommon("searching")}</span>
        )}
      </div>
      <InlineLoadingBar pending={pending} />
    </div>
  );
}
