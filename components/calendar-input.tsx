"use client";
import { useTranslations } from "next-intl";
import { useRef } from "react";

export function CalendarInput({
  id,
  name,
  type = "date",
  value,
  onChange,
  min,
  max,
  required = false,
  disabled = false,
  readOnly = false,
  ariaInvalid,
  ariaDescribedBy,
  className = "",
  wrapperClassName = "mt-2",
}: {
  id: string;
  name?: string;
  type?: "date" | "datetime-local";
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  className?: string;
  wrapperClassName?: string;
}) {
  const tCommon = useTranslations("common");
  const input = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    if (disabled || readOnly) return;
    const native = input.current;
    if (!native) return;
    native.focus();
    try {
      if (typeof native.showPicker === "function") {
        native.showPicker();
        return;
      }
    } catch {
      /* Fallback to click if showPicker is restricted */
    }
    native.click();
  };
  return (
    <span className={`relative block w-full ${wrapperClassName}`}>
      <input
        id={id}
        name={name}
        ref={input}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        type={type}
        min={min}
        max={max}
        aria-invalid={ariaInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`calendar-input min-h-11 w-full rounded-lg border border-[var(--edge)] bg-white px-3 pe-11 text-[var(--ink)] ${className}`}
      />
      <button
        type="button"
        aria-label={tCommon("openCalendarFor", { label: tCommon("date") })}
        disabled={disabled || readOnly}
        onClick={openPicker}
        className="absolute inset-y-0 end-0 flex w-10 items-center justify-center rounded-e-lg text-[#475569] transition hover:text-[var(--accent-ink)] focus-visible:text-[var(--accent-ink)] disabled:opacity-45"
        tabIndex={disabled || readOnly ? -1 : 0}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px] fill-none stroke-current"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
          <path d="M7.5 3v4M16.5 3v4M3.5 9.5h17" />
        </svg>
      </button>
    </span>
  );
}
