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

const fields = [
  ["registration", "registrationNumber"],
  ["branch", "branch"],
  ["user", "user"],
  ["brand", "brand"],
  ["model", "model"],
] as const;

export function OperationalFilters({ direction = "down" }: { direction?: "down" | "up" }) {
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

  return (
    <details
      ref={containerRef}
      open={open}
      onToggle={(event) => setOpen((event.target as HTMLDetailsElement).open)}
      className="relative"
    >
      <summary className="min-h-11 cursor-pointer list-none content-center rounded-lg px-2 text-xs text-[var(--muted)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--ink)] sm:text-sm">
        {tNav("filters")}
      </summary>
      <div
        className={`z-50 rounded-2xl border border-[var(--edge)] bg-[var(--raised)] p-3.5 text-[var(--ink)] shadow-2xl ${
          direction === "up"
            ? "fixed inset-x-3 bottom-20 mx-auto max-w-sm sm:absolute sm:inset-x-auto sm:bottom-12 sm:start-0 sm:w-80"
            : "fixed inset-x-3 top-16 mx-auto max-w-sm sm:absolute sm:inset-x-auto sm:end-0 sm:top-12 sm:w-80"
        }`}
      >
        <p className="mb-2 text-xs text-[var(--muted)]">{tFilters("operationalHint")}</p>
        <div className="grid gap-2">
          {fields.map(([name, labelKey]) => (
            <label key={name} className="grid gap-1 text-xs">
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
                className="min-h-10 border border-[var(--edge)] bg-[var(--surface)] px-2 text-sm"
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
              className="min-h-10 px-2 text-sm text-[var(--accent-ink)]"
            >
              {tCommon("clearFilters")}
            </button>
            {pending && <span className="text-xs text-[var(--muted)]">{tCommon("updating")}</span>}
          </div>
          <InlineLoadingBar pending={pending} />
        </div>
      </div>
    </details>
  );
}
