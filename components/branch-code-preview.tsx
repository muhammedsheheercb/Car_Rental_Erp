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
      <label className="mt-4 block text-sm">
        {tAdmin("branchName")}
        <input
          ref={inputRef}
          required
          minLength={2}
          maxLength={120}
          name="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
        />
      </label>
      <label className="mt-4 block text-sm">
        {tAdmin("branchCode")}
        <input
          value={code}
          readOnly
          aria-readonly="true"
          className="mt-2 min-h-11 w-full cursor-not-allowed rounded-lg border border-[var(--edge)] bg-black/40 px-3 font-mono text-[var(--muted)]"
        />
      </label>
    </>
  );
}
