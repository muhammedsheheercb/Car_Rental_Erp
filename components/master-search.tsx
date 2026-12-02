"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";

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
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pending, start] = useTransition();
  function update(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (next.trim()) params.set("q", next.trim());
      else params.delete("q");
      params.delete("page");
      start(() => router.replace(`${pathname}${params.size ? `?${params}` : ""}`));
    }, 280);
  }
  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <div className="flex w-full min-w-0 max-w-xl flex-col gap-2 min-[360px]:flex-row">
      <input
        value={value}
        maxLength={120}
        aria-label={placeholder ?? tMaster("searchPlaceholder")}
        onChange={(event) => update(event.target.value)}
        placeholder={placeholder ?? tMaster("searchPlaceholder")}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-3"
      />
      {value && (
        <button
          type="button"
          onClick={() => update("")}
          className="min-h-11 shrink-0 rounded-lg border border-[var(--edge)] px-4"
        >
          {tCommon("clear")}
        </button>
      )}
      {pending && (
        <span className="self-center text-xs text-[var(--muted)]">{tCommon("searching")}</span>
      )}
    </div>
  );
}
