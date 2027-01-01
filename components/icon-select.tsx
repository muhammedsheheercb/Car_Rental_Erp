"use client";

import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";

export type IconSelectOption = {
  value: string;
  label: string;
  sublabel?: string;
  icon: ReactNode;
  badge?: string;
  badgeTone?: "danger" | "default";
  searchText?: string;
};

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

export function IconSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  placeholderIcon,
  searchPlaceholder,
  searchable = false,
  ariaInvalid,
  ariaDescribedBy,
  ariaLabel,
}: {
  id?: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  options: IconSelectOption[];
  placeholder: string;
  placeholderIcon?: ReactNode;
  searchPlaceholder?: string;
  searchable?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const selected = options.find((opt) => opt.value === value) ?? null;

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter((opt) => {
      const hay = `${opt.label} ${opt.sublabel ?? ""} ${opt.searchText ?? ""}`.toLowerCase();
      return hay.includes(trimmed);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (searchable && options.length > 5) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, options.length, searchable]);

  return (
    <div ref={containerRef} className="relative min-w-0 w-full">
      <input type="hidden" name={name} value={value} />
      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel}
        className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-white px-3 py-1.5 text-start text-sm shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C89B4B]/25 ${
          ariaInvalid
            ? "border-red-400 focus-visible:border-red-500"
            : open
              ? "border-[#C89B4B] ring-2 ring-[#C89B4B]/20"
              : "border-[var(--edge)] hover:border-[#C89B4B]"
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-[#64748B]">
            {selected ? selected.icon : placeholderIcon}
          </span>
          <span className={`truncate ${selected ? "text-[#161513]" : "text-[#64748B]"}`}>
            {selected
              ? selected.sublabel
                ? `${selected.label} · ${selected.sublabel}`
                : selected.label
              : placeholder}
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
          className="absolute start-0 end-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-[var(--edge)] bg-white shadow-[0_14px_34px_rgba(15,23,42,0.16)]"
        >
          {searchable && options.length > 5 && (
            <div className="border-b border-[var(--edge)] p-2">
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder ?? placeholder}
                className="min-h-9 w-full rounded-lg border border-[var(--edge)] bg-[var(--raised)] px-2.5 text-xs text-[#0F172A] focus:border-[#C89B4B] focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1.5">
            {filtered.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs transition-colors sm:text-sm ${
                    isSelected
                      ? "bg-[#FAF6EC] font-semibold text-[#161513]"
                      : "text-[#334155] hover:bg-[var(--raised)]"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                        opt.badgeTone === "danger"
                          ? "border-red-200 bg-red-50 text-red-600"
                          : isSelected
                            ? "border-[#D8B467] bg-[#FBF4E4] text-[#8A6830]"
                            : "border-[var(--edge)] bg-[var(--raised)] text-[#475569]"
                      }`}
                    >
                      {opt.icon}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium leading-tight text-[#0F172A]">
                          {opt.label}
                        </span>
                        {opt.badge && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                              opt.badgeTone === "danger"
                                ? "bg-red-100 text-red-700"
                                : "bg-[var(--raised)] text-[var(--muted)]"
                            }`}
                          >
                            {opt.badge}
                          </span>
                        )}
                      </span>
                      {opt.sublabel && (
                        <span className="truncate text-[11px] leading-tight text-[var(--muted)]">
                          {opt.sublabel}
                        </span>
                      )}
                    </span>
                  </span>
                  {isSelected && <CheckIcon />}
                </button>
              );
            })}
            {!filtered.length && (
              <p className="px-3 py-4 text-center text-xs text-[var(--muted)]">—</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
