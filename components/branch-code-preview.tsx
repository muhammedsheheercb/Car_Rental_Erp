"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { formatBranchBaseCode } from "@/lib/validation";

export function BranchCodePreview() {
  const tAdmin = useTranslations("admin");
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = inputRef.current?.form;
    if (!form) return;
    const onReset = () => setName("");
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const code = formatBranchBaseCode(name);

  return (
    <>
      <label className="mt-4 block text-xs font-medium text-[#334155]">
        {tAdmin("branchName")}
        <input
          ref={inputRef}
          required
          minLength={2}
          maxLength={120}
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-1.5 min-h-10 w-full rounded-xl border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] transition-colors focus:border-[#9A742E] focus:outline-none focus:ring-2 focus:ring-[#9A742E]/15"
        />
      </label>
      <label className="mt-4 block text-xs font-medium text-[#334155]">
        {tAdmin("branchCode")}
        <input
          value={code}
          readOnly
          aria-readonly="true"
          className="mt-1.5 min-h-10 w-full cursor-not-allowed rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm text-[#64748B]"
        />
      </label>
    </>
  );
}
