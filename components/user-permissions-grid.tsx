"use client";
import { useTranslations } from "next-intl";
import { useRef } from "react";

const MODULES = [
  "dashboard",
  "branches",
  "users",
  "fleet",
  "customers",
  "bookings",
  "rentals",
  "finance",
  "reports",
  "settings",
] as const;

const ACTIONS = [
  "create",
  "read",
  "update",
  "delete",
  "print",
  "export",
  "approve",
  "override_price",
] as const;

export function UserPermissionsGrid({
  defaultSelected = [],
  allowedPermissions,
  maxHeightClass = "max-h-72",
}: {
  defaultSelected?: string[];
  allowedPermissions?: string[];
  maxHeightClass?: string;
}) {
  const tAdmin = useTranslations("admin");
  const tCommon = useTranslations("common");
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedSet = new Set(defaultSelected);
  const allowedSet = allowedPermissions ? new Set(allowedPermissions) : null;

  const toggleAll = (checked: boolean, moduleName?: string) => {
    const root = containerRef.current;
    if (!root) return;
    const selector = moduleName
      ? `input[type="checkbox"][data-module="${moduleName}"]:not(:disabled)`
      : 'input[type="checkbox"][name="permissions"]:not(:disabled)';
    for (const box of root.querySelectorAll<HTMLInputElement>(selector)) {
      box.checked = checked;
    }
  };

  return (
    <fieldset className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className="text-xs font-semibold text-[#334155]">
          {tAdmin("modulePermissions")}
        </legend>
        <div className="flex gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => toggleAll(true)}
            className="min-h-7 rounded-lg border border-[#E5D3AD] bg-[#FDF9F0] px-2.5 font-medium text-[#7A5922] transition hover:bg-[#F7EEDB]"
          >
            {tCommon("selectAll")}
          </button>
          <button
            type="button"
            onClick={() => toggleAll(false)}
            className="min-h-7 rounded-lg border border-[#D8DEE8] bg-white px-2.5 font-medium text-[#64748B] transition hover:bg-[#F8FAFC]"
          >
            {tCommon("clearAll")}
          </button>
        </div>
      </div>
      {allowedSet && <p className="mt-1 text-xs text-[#64748B]">{tAdmin("ownPermissionsOnly")}</p>}
      <div
        ref={containerRef}
        className={`mt-2 ${maxHeightClass} space-y-2.5 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] p-3`}
      >
        {MODULES.map((moduleName) => (
          <div key={moduleName} className="border-b border-[#E2E8F0] pb-2 last:border-b-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#475569]">
                {tAdmin(`modules.${moduleName}`)}
              </p>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => toggleAll(true, moduleName)}
                  className="font-semibold text-[#8A6420] hover:underline"
                >
                  {tCommon("all")}
                </button>
                <button
                  type="button"
                  onClick={() => toggleAll(false, moduleName)}
                  className="text-[#64748B] hover:underline"
                >
                  {tCommon("none")}
                </button>
              </div>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {ACTIONS.map((action) => {
                const value = `${moduleName}:${action}`;
                const disabled = Boolean(allowedSet && !allowedSet.has(value));
                return (
                  <label
                    key={value}
                    className={`flex min-h-8 items-center gap-1.5 text-xs text-[#334155] ${disabled ? "cursor-not-allowed opacity-45" : ""}`}
                  >
                    <input
                      type="checkbox"
                      name="permissions"
                      value={value}
                      data-module={moduleName}
                      disabled={disabled}
                      defaultChecked={selectedSet.has(value)}
                    />
                    <span>{tAdmin(`actions.${action}`)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
