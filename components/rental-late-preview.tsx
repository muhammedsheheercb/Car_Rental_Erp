"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { formatOMR } from "@/features/rentals/calculations";
import { calculateLateCharges, type LateChargePolicy } from "@/features/rentals/late-charges";

export function RentalLatePreview({
  expectedReturnAt,
  initialNow,
  policy,
}: {
  expectedReturnAt: string;
  initialNow: string;
  policy: LateChargePolicy;
}) {
  const tRentals = useTranslations("rentals");
  const tStatus = useTranslations("status");
  const [now, setNow] = useState(new Date(initialNow));
  useEffect(() => {
    const anchor = performance.now();
    const time = new Date(initialNow).getTime();
    setNow(new Date(time));
    const timer = setInterval(() => setNow(new Date(time + performance.now() - anchor)), 15000);
    return () => clearInterval(timer);
  }, [initialNow]);
  const quote = calculateLateCharges({
    expectedReturnAt: new Date(expectedReturnAt),
    assessedAt: now,
    policy,
  });
  return (
    <section className="rounded-2xl border border-[#E5D3AD] bg-[#FDF9F0] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
      <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-[#8A6420]">
        {tRentals("overdueEstimateTitle")}
      </h2>
      <div className="mt-3 grid grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-xl border border-[#E5D3AD]/60 bg-white p-3">
          <p className="text-[10.5px] font-medium text-[#64748B]">{tRentals("additionalRent")}</p>
          <p className="mt-1 font-mono text-sm font-bold tabular-nums text-[#0F172A]">
            {formatOMR(quote.additionalRentalBaisa)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5D3AD]/60 bg-white p-3">
          <p className="text-[10.5px] font-medium text-[#64748B]">{tRentals("hourlyLateFee")}</p>
          <p className="mt-1 font-mono text-sm font-bold tabular-nums text-[#0F172A]">
            {formatOMR(quote.lateFeeBaisa)}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
          <p className="text-[10.5px] font-medium text-rose-700">{tStatus("OVERDUE")}</p>
          <p className="mt-1 font-mono text-sm font-bold tabular-nums text-rose-700">
            {formatOMR(quote.overdueFineBaisa)}
          </p>
        </div>
      </div>
    </section>
  );
}
