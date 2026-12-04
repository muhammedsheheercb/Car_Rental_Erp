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
    <div className="w-full min-w-0 max-w-xl space-y-1.5" aria-busy={pending}>
      <div className="flex w-full min-w-0 flex-col gap-2 min-[360px]:flex-row">
        <input
          value={value}
          maxLength={120}
          aria-label={placeholder ?? tMaster("searchPlaceholder")}
          onChange={(event) => handleChange(event.target.value)}
          placeholder={placeholder ?? tMaster("searchPlaceholder")}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3"
        />
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-11 shrink-0 rounded-lg border border-[var(--edge)] px-4"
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
