"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import {
  deleteVehicleAction,
  getVehicleDetailsAction,
  setVehicleActiveAction,
} from "@/app/[locale]/(protected)/fleet/actions";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useToast } from "@/components/toast";
import { VehicleWizard } from "@/components/vehicle-wizard";
import { omrInput } from "@/features/invoices/calculations";
import { translateStatus, translateValidation } from "@/lib/i18n-helpers";

type Details = Awaited<ReturnType<typeof getVehicleDetailsAction>>;
const date = (value: unknown) => (value ? String(value).slice(0, 10) : "");
function formValues(data: NonNullable<Details>) {
  const rate = (
    period: string,
    key: "listRentBaisa" | "minimumRentBaisa" | "includedKm" | "excessKmChargeBaisa",
  ) => {
    const val = data.pricing.find((price) => price.period === period)?.[key];
    if (val === undefined || val === null) return "";
    return key === "includedKm" ? String(val) : omrInput(val);
  };
  return {
    vehicleNumber: data.number,
    brandId: data.brandId,
    modelId: data.modelId,
    branchId: data.branchId,
    year: String(data.year),
    cylinderCount: String(data.cylinderCount),
    color: data.color,
    registrationNumber: data.registration,
    fuelType: data.fuelType,
    capacity: data.capacity,
    gearbox: data.gearbox,
    seatCount: String(data.seatCount),
    engineNumber: data.engine,
    chassisNumber: data.chassis,
    purchaseDate: date(data.purchaseDate),
    currentOdometerKm: String(data.odometer),
    insuranceCompany: data.insuranceCompany ?? "",
    insuranceNumber: data.insuranceNumber ?? "",
    insuranceValidUntil: date(data.insuranceUntil),
    lastEngineServiceKm: String(data.lastEngineServiceKm ?? ""),
    lastGearOilChangeKm: String(data.lastGearOilChangeKm ?? ""),
    engineServiceIntervalKm: String(data.engineInterval ?? ""),
    gearOilIntervalKm: String(data.gearInterval ?? ""),
    mulkiyaExpiryDate: date(data.mulkiyaUntil),
    mulkiyaIssuingDetail: data.issuingDetail ?? "",
    lateFeeBaisa:
      data.pricing[0]?.lateFeeBaisa !== undefined ? omrInput(data.pricing[0].lateFeeBaisa) : "",
    lateGraceMinutes: String(data.pricing[0]?.lateGraceMinutes ?? 60),
    lateWindowHours: String(data.pricing[0]?.lateWindowHours ?? 4),
    overdueFineBaisa: omrInput(data.pricing[0]?.overdueFineBaisa ?? 5000),
    ...Object.fromEntries(
      ["DAILY", "WEEKLY", "MONTHLY"].flatMap((period) => [
        [`${period.toLowerCase()}_listRentBaisa`, rate(period, "listRentBaisa")],
        [`${period.toLowerCase()}_minimumRentBaisa`, rate(period, "minimumRentBaisa")],
        [`${period.toLowerCase()}_includedKm`, rate(period, "includedKm")],
        [`${period.toLowerCase()}_excessKmChargeBaisa`, rate(period, "excessKmChargeBaisa")],
      ]),
    ),
  };
}
export function VehicleActions({
  id,
  name,
  registration,
  active,
  canUpdate = true,
  canDelete = true,
}: {
  id: string;
  name: string;
  registration: string;
  active: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
}) {
  const t = useTranslations();
  const tFleet = useTranslations("fleet");
  const tWizard = useTranslations("fleet.wizard");
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("status");
  const [mode, setMode] = useState<"view" | "edit" | null>(null);
  const [data, setData] = useState<Details | null>(null);
  const [error, setError] = useState("");
  const [loading, startLoad] = useTransition();
  const [deleting, setDeleting] = useState(false);
  const [isActive, setIsActive] = useState(active);
  useEffect(() => {
    setIsActive(active);
  }, [active]);
  const [changingStatus, setChangingStatus] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { show } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (!menuOpen) return;
    const positionMenu = () => {
      const rect = moreBtnRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuWidth = 172;
      const estimatedHeight = 148;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
      const rawLeft = rect.right - menuWidth;
      const clampedLeft = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));
      setMenuCoords({
        top: openUp ? rect.top - 6 : rect.bottom + 6,
        left: clampedLeft,
        openUp,
      });
    };
    positionMenu();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        moreBtnRef.current &&
        !moreBtnRef.current.contains(target)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onScrollOrResize = () => positionMenu();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [menuOpen]);
  const open = (next: "view" | "edit") =>
    startLoad(async () => {
      setError("");
      setData(null);
      setMode(next);
      try {
        setData(await getVehicleDetailsAction(id));
      } catch (cause) {
        const raw =
          cause instanceof Error ? cause.message : "We could not load this vehicle. Please retry.";
        setError(translateValidation(t, raw));
      }
    });
  const remove = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      const result = await deleteVehicleAction(id);
      if (!result.ok) {
        show(result.message, "error", `vehicle-${id}`);
        return;
      }
      show(result.message, "success", `vehicle-${id}`);
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };
  const changeStatus = async () => {
    if (changingStatus) return;
    setChangingStatus(true);
    const nextActive = !isActive;
    try {
      const result = await setVehicleActiveAction(id, nextActive);
      if (!result.ok) {
        show(result.message, "error", `vehicle-status-${id}`);
        return;
      }
      setIsActive(nextActive);
      show(result.message, "success", `vehicle-status-${id}`);
      router.refresh();
    } finally {
      setChangingStatus(false);
    }
  };
  const hasOverflow = canUpdate || canDelete;
  return (
    <>
      <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
        <button
          type="button"
          aria-label={`${tCommon("view")} ${name}`}
          title={tCommon("view")}
          onClick={() => open("view")}
          className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[var(--edge)] bg-white px-3 text-xs font-medium text-[#1E293B] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-[#C89B4B] hover:text-[#0F172A]"
        >
          {tCommon("view")}
        </button>

        {hasOverflow && (
          <button
            ref={moreBtnRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={tCommon("actions")}
            title={tCommon("actions")}
            className={`inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
              menuOpen
                ? "border-[#C89B4B] bg-[#FAF6EC] text-[#8A6830]"
                : "border-transparent text-[#475569] hover:border-[var(--edge)] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
            }`}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
              <circle cx="10" cy="4.5" r="1.4" />
              <circle cx="10" cy="10" r="1.4" />
              <circle cx="10" cy="15.5" r="1.4" />
            </svg>
          </button>
        )}
      </div>

      {menuOpen &&
        menuCoords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: "fixed",
              top: menuCoords.top,
              left: menuCoords.left,
              transform: menuCoords.openUp ? "translateY(-100%)" : undefined,
            }}
            className="z-50 w-[172px] rounded-xl border border-[var(--edge)] bg-white p-1.5 text-xs shadow-[0_12px_32px_rgba(15,23,42,0.16)]"
          >
            {canUpdate && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    open("edit");
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-start font-medium text-[#8A6830] transition-colors hover:bg-[#FAF6EC]"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5 shrink-0"
                  >
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
                  </svg>
                  <span>{tCommon("edit")}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={changingStatus}
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmToggleOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-start font-medium text-[#334155] transition-colors hover:bg-[var(--raised)] disabled:opacity-50"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                  >
                    <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
                    <path d="M12 2v10" />
                  </svg>
                  <span>
                    {changingStatus
                      ? isActive
                        ? tCommon("deactivating")
                        : tCommon("activating")
                      : isActive
                        ? tCommon("deactivate")
                        : tCommon("activate")}
                  </span>
                </button>
              </>
            )}
            {canDelete && (
              <>
                {canUpdate && <div className="my-1 border-t border-[var(--edge)]" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={deleting}
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmDeleteOpen(true);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-start font-medium text-red-700 transition-colors hover:bg-red-50 disabled:opacity-50"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5 shrink-0"
                  >
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  </svg>
                  <span>{tCommon("delete")}</span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}

      {canUpdate && (
        <ConfirmDialog
          open={confirmToggleOpen}
          onOpenChange={setConfirmToggleOpen}
          title={
            isActive
              ? tFleet("deactivateVehicleTitle", { name })
              : tFleet("activateVehicleTitle", { name })
          }
          description={
            isActive
              ? tFleet("deactivateVehicleDesc", { reg: registration })
              : tFleet("activateVehicleDesc", { reg: registration })
          }
          confirmLabel={isActive ? tCommon("deactivate") : tCommon("activate")}
          processingLabel={isActive ? tCommon("deactivating") : tCommon("activating")}
          pending={changingStatus}
          onConfirm={changeStatus}
        />
      )}

      {canDelete && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          onOpenChange={setConfirmDeleteOpen}
          title={tFleet("deleteVehicleTitle", { name })}
          description={tFleet("deleteVehicleDesc", { reg: registration })}
          confirmLabel={deleting ? tCommon("deleting") : tCommon("delete")}
          pending={deleting}
          processingLabel={tCommon("deleting")}
          onConfirm={remove}
        />
      )}
      {mode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={name}
          onMouseDown={() => !loading && setMode(null)}
          className="fixed inset-0 z-50 grid place-items-end bg-black/70 sm:place-items-center sm:p-4"
        >
          <section
            role="document"
            onMouseDown={(event) => event.stopPropagation()}
            className="max-h-[calc(100dvh-.5rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--raised)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-start sm:max-h-[90vh] sm:max-w-4xl sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-[var(--accent)]">
                  {mode === "edit" ? tFleet("vehicleEditEyebrow") : tFleet("vehicleDetailsEyebrow")}
                </p>
                <h2 className="break-words text-xl font-semibold">{name}</h2>
                <p className="text-sm text-[var(--muted)]">{registration}</p>
              </div>
              <button
                type="button"
                aria-label={tCommon("close")}
                onClick={() => setMode(null)}
                className="min-h-11 px-3"
              >
                ×
              </button>
            </div>
            {loading && <p className="mt-8 text-[var(--muted)]">{tFleet("loadingVehicle")}</p>}
            {error && (
              <div className="mt-6">
                <p role="alert" className="text-red-300">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => open(mode)}
                  className="mt-3 min-h-11 rounded-lg border border-[var(--edge)] px-4"
                >
                  {tCommon("retry")}
                </button>
              </div>
            )}
            {data && mode === "edit" && (
              <VehicleWizard
                vehicleId={id}
                initialData={formValues(data)}
                existingImage={data.primaryImage}
                {...data.formOptions}
                onSuccess={(message) => {
                  setMode(null);
                  show(message, "success", `vehicle-${id}`);
                  router.refresh();
                }}
              />
            )}
            {data && mode === "view" && (
              <div className="mt-6 space-y-5">
                {data.primaryImage && (
                  <div className="overflow-hidden rounded-xl border border-[var(--edge)] bg-black/30">
                    {/* biome-ignore lint/performance/noImgElement: authenticated private vehicle photo */}
                    <img
                      src={`/api/vehicle-images/${data.primaryImage.id}`}
                      alt={`${data.brand} ${data.model}`}
                      className="max-h-56 w-full object-contain"
                    />
                  </div>
                )}
                <div className="grid gap-5 sm:grid-cols-2">
                  {[
                    [tWizard("vehicleNumber"), data.number],
                    [`${tWizard("brand")} / ${tWizard("model")}`, `${data.brand} ${data.model}`],
                    [tCommon("registration"), data.registration],
                    [tWizard("chassisNumber"), data.chassis],
                    [tWizard("engineNumber"), data.engine],
                    [tCommon("branch"), data.branch],
                    [tCommon("status"), translateStatus(tStatus, data.status)],
                    [
                      tWizard("currentOdometerKm"),
                      `${data.odometer.toLocaleString()} ${tCommon("km")}`,
                    ],
                    [
                      tFleet("insurance"),
                      `${data.insuranceCompany ?? "—"} · ${data.insuranceUntil ?? "—"}`,
                    ],
                    [tFleet("mulkiya"), data.mulkiyaUntil ?? "—"],
                    [
                      tWizard("engineServiceIntervalKm"),
                      data.engineInterval ? `${data.engineInterval} ${tCommon("km")}` : "—",
                    ],
                    [
                      tWizard("gearOilIntervalKm"),
                      data.gearInterval ? `${data.gearInterval} ${tCommon("km")}` : "—",
                    ],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="border-b border-[var(--edge)] pb-3">
                      <p className="text-xs text-[var(--muted)]">{label}</p>
                      <p className="mt-1 break-words">{value}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
