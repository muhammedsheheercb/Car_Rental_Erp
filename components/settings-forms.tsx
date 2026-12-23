"use client";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";
import { settingsAction } from "@/app/[locale]/(protected)/settings/actions";
import { ButtonSpinner } from "@/components/button-spinner";
import { FieldError, fieldErrorId } from "@/components/field-error";
import { useActionToast } from "@/components/toast";
import { DEFAULT_DOCUMENT_TERMS, documentTermsSchema } from "@/features/documents/terms-schema";
import { fleetAlertsSchema } from "@/features/maintenance/schemas";
import { signatureUploadSchema } from "@/features/signatures/schemas";
import { INITIAL_ACTION_STATE } from "@/lib/action-state";
import { translateValidation } from "@/lib/i18n-helpers";
import { compressImageFile } from "@/lib/image-compress";
import { useFormValidation } from "@/lib/use-form-validation";

export function AlertSettingsForm({
  nearServiceKm,
  expirySoonDays,
}: {
  nearServiceKm: number;
  expirySoonDays: number;
}) {
  const t = useTranslations();
  const tSettings = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(settingsAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [kmValue, setKmValue] = useState(String(nearServiceKm));
  const [daysValue, setDaysValue] = useState(String(expirySoonDays));
  const { fieldErrors, formError, clearField, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );

  useEffect(() => {
    setKmValue(String(nearServiceKm));
    setDaysValue(String(expirySoonDays));
  }, [nearServiceKm, expirySoonDays]);

  const validateBeforeSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const check = validate(
      fleetAlertsSchema,
      { nearServiceKm: kmValue, expirySoonDays: daysValue },
      "Check the alert threshold values.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
    }
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <form
      noValidate
      action={action}
      onSubmit={validateBeforeSubmit}
      className="grid gap-4 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5"
    >
      <input type="hidden" name="operation" value="alerts" />
      <div>
        <h2 className="text-lg font-semibold">{tSettings("alertThresholdsTitle")}</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">{tSettings("alertThresholdsSubtitle")}</p>
      </div>
      <label className="block text-sm">
        {tSettings("nearServiceKmLabel")}
        <input
          name="nearServiceKm"
          inputMode="numeric"
          pattern="[0-9]+"
          maxLength={6}
          value={kmValue}
          onChange={(e) => {
            setKmValue(e.target.value);
            clearField("nearServiceKm");
          }}
          aria-invalid={Boolean(fieldErrors.nearServiceKm)}
          aria-describedby={
            fieldErrors.nearServiceKm ? fieldErrorId("alerts", "nearServiceKm") : undefined
          }
          required
          className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
        />
        <FieldError
          id={fieldErrorId("alerts", "nearServiceKm")}
          message={fieldErrors.nearServiceKm}
          className="mt-1 text-xs text-red-300"
        />
      </label>
      <label className="block text-sm">
        {tSettings("expirySoonDaysLabel")}
        <input
          name="expirySoonDays"
          inputMode="numeric"
          pattern="[0-9]+"
          maxLength={4}
          value={daysValue}
          onChange={(e) => {
            setDaysValue(e.target.value);
            clearField("expirySoonDays");
          }}
          aria-invalid={Boolean(fieldErrors.expirySoonDays)}
          aria-describedby={
            fieldErrors.expirySoonDays ? fieldErrorId("alerts", "expirySoonDays") : undefined
          }
          required
          className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
        />
        <FieldError
          id={fieldErrorId("alerts", "expirySoonDays")}
          message={fieldErrors.expirySoonDays}
          className="mt-1 text-xs text-red-300"
        />
      </label>
      {showSummaryError && (
        <p role="alert" className="text-sm text-red-300">
          {translateValidation(t, formError)}
        </p>
      )}
      {!formError && state.message && (
        <p role="status" className="text-sm text-[var(--accent)]">
          {translateValidation(t, state.message)}
        </p>
      )}
      <button
        type="submit"
        aria-busy={pending || undefined}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending}
      >
        {pending && <ButtonSpinner />}
        <span>{pending ? tCommon("saving") : tSettings("saveThresholds")}</span>
      </button>
    </form>
  );
}

export function DocumentTermsForm({ initialTerms }: { initialTerms: string }) {
  const t = useTranslations();
  const tSettings = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(settingsAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [termsText, setTermsText] = useState(initialTerms);
  const { fieldErrors, formError, clearField, validate } = useFormValidation(
    state.fieldErrors,
    state.error,
  );

  useEffect(() => {
    setTermsText(initialTerms);
  }, [initialTerms]);

  const validateBeforeSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const check = validate(
      documentTermsSchema,
      { termsText },
      "Enter valid Terms & Conditions.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
    }
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <form
      noValidate
      action={action}
      onSubmit={validateBeforeSubmit}
      className="grid gap-4 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5"
    >
      <input type="hidden" name="operation" value="document_terms" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{tSettings("documentTermsTitle")}</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">{tSettings("documentTermsSubtitle")}</p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setTermsText(DEFAULT_DOCUMENT_TERMS);
            clearField("termsText");
          }}
          className="min-h-9 rounded-lg border border-[var(--edge)] px-3 text-xs font-medium text-[var(--muted)] transition hover:border-[var(--accent)]/60 hover:text-white disabled:opacity-50"
        >
          {tSettings("resetDefaultTerms")}
        </button>
      </div>
      <label className="block text-sm">
        {tSettings("documentTermsLabel")}
        <textarea
          name="termsText"
          rows={6}
          maxLength={2500}
          value={termsText}
          onChange={(e) => {
            setTermsText(e.target.value);
            clearField("termsText");
          }}
          aria-invalid={Boolean(fieldErrors.termsText)}
          aria-describedby={fieldErrors.termsText ? fieldErrorId("terms", "termsText") : undefined}
          required
          className="mt-2 w-full rounded-lg border border-[var(--edge)] bg-black/20 p-3 text-sm leading-relaxed"
        />
        <span className="mt-1 flex items-center justify-between text-xs text-[var(--muted)]">
          <span>{tSettings("documentTermsHint")}</span>
          <span className="tabular-nums">{termsText.length} / 2500</span>
        </span>
        <FieldError
          id={fieldErrorId("terms", "termsText")}
          message={fieldErrors.termsText}
          className="mt-1 text-xs text-red-300"
        />
      </label>
      {showSummaryError && (
        <p role="alert" className="text-sm text-red-300">
          {translateValidation(t, formError)}
        </p>
      )}
      {!formError && state.message && (
        <p role="status" className="text-sm text-[var(--accent)]">
          {translateValidation(t, state.message)}
        </p>
      )}
      <button
        type="submit"
        aria-busy={pending || undefined}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60 sm:w-fit"
        disabled={pending}
      >
        {pending && <ButtonSpinner />}
        <span>{pending ? tCommon("saving") : tSettings("saveDocumentTerms")}</span>
      </button>
    </form>
  );
}

export function SignatureForm({
  users,
  initialUser,
  existing,
}: {
  users: { id: string; name: string }[];
  initialUser: string;
  existing: { id: string; userId: string }[];
}) {
  const t = useTranslations();
  const tSettings = useTranslations("settings");
  const tCommon = useTranslations("common");
  const [state, action, pending] = useActionState(settingsAction, INITIAL_ACTION_STATE);
  useActionToast(state);
  const [userId, setUserId] = useState(initialUser);
  const [file, setFile] = useState<File | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [preview, setPreview] = useState("");
  const [compressing, setCompressing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const submitted = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const canvasRectRef = useRef<DOMRect | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const pendingPointsRef = useRef<{ x: number; y: number }[]>([]);
  const rafIdRef = useRef<number | null>(null);
  const { fieldErrors, formError, clearField, resetErrors, setErrors, validate } =
    useFormValidation(state.fieldErrors, state.error);

  const cancelPendingFrame = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const src = URL.createObjectURL(file);
    setPreview(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);

  useEffect(() => {
    if (state.status !== "success" || !state.message) return;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingPointsRef.current = [];
    drawingRef.current = false;
    activePointerIdRef.current = null;
    canvasRectRef.current = null;
    lastPointRef.current = null;
    setFile(null);
    setDimensions(null);
    resetErrors();
    setHasStrokes(false);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (submitted.current) submitted.current.value = "";
  }, [resetErrors, state.message, state.status]);

  const current = existing.find((s) => s.userId === userId);

  const attachFile = (nextFile: File, width?: number, height?: number) => {
    const transfer = new DataTransfer();
    transfer.items.add(nextFile);
    if (submitted.current) submitted.current.files = transfer.files;
    setFile(nextFile);
    setDimensions(width && height ? { width, height } : null);
    clearField("signature");
  };

  const selectFile = async (value: File | null) => {
    clearField("signature");
    if (!value) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(value.type) ||
      value.size < 1 ||
      value.size > 10 * 1024 * 1024
    ) {
      const msg = "Use a PNG, JPEG or WebP image up to 5 MB.";
      setErrors(msg, { signature: msg });
      return;
    }
    setCompressing(true);
    try {
      const compressed = await compressImageFile(value, {
        maxDimension: 1400,
        quality: 0.85,
        maxInputBytes: 10 * 1024 * 1024,
        maxOutputBytes: 5 * 1024 * 1024,
        preserveTransparency: true,
      });
      attachFile(compressed.file, compressed.width, compressed.height);
    } catch (cause) {
      const raw =
        cause instanceof Error ? cause.message : "Use a PNG, JPEG or WebP image up to 5 MB.";
      setErrors(raw, { signature: raw });
    } finally {
      setCompressing(false);
    }
  };

  const toCanvasPoint = (clientX: number, clientY: number, rect?: DOMRect | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const resolvedRect = rect ?? canvasRectRef.current ?? canvas.getBoundingClientRect();
    if (!resolvedRect.width || !resolvedRect.height) return null;
    return {
      x: ((clientX - resolvedRect.left) / resolvedRect.width) * canvas.width,
      y: ((clientY - resolvedRect.top) / resolvedRect.height) * canvas.height,
    };
  };

  const flushPendingStrokes = () => {
    cancelPendingFrame();
    const queue = pendingPointsRef.current;
    if (!queue.length) return;
    pendingPointsRef.current = [];
    const ctx = canvasRef.current?.getContext("2d");
    const start = lastPointRef.current;
    if (!ctx || !start) return;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    for (const point of queue) {
      ctx.lineTo(point.x, point.y);
    }
    ctx.stroke();
    lastPointRef.current = queue[queue.length - 1] ?? start;
  };

  const scheduleStrokeFlush = () => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      flushPendingStrokes();
    });
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const point = toCanvasPoint(event.clientX, event.clientY, rect);
    if (!point) return;
    canvasRectRef.current = rect;
    activePointerIdRef.current = event.pointerId;
    pendingPointsRef.current = [];
    cancelPendingFrame();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic pointer events without an active browser pointer ID.
    }
    drawingRef.current = true;
    lastPointRef.current = point;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.arc(point.x, point.y, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = "#111827";
    ctx.fill();
    setHasStrokes(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    if (activePointerIdRef.current !== null && event.pointerId !== activePointerIdRef.current) {
      return;
    }
    const native = event.nativeEvent as PointerEvent;
    const coalesced =
      typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [native];
    for (const sample of samples) {
      const point = toCanvasPoint(sample.clientX, sample.clientY);
      if (point) pendingPointsRef.current.push(point);
    }
    if (pendingPointsRef.current.length > 0) {
      scheduleStrokeFlush();
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    if (activePointerIdRef.current !== null && event.pointerId !== activePointerIdRef.current) {
      return;
    }
    const finalPoint = toCanvasPoint(event.clientX, event.clientY);
    if (finalPoint) pendingPointsRef.current.push(finalPoint);
    flushPendingStrokes();
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture may already have been released.
    }
    drawingRef.current = false;
    activePointerIdRef.current = null;
    canvasRectRef.current = null;
    lastPointRef.current = null;
  };

  const clearPad = () => {
    cancelPendingFrame();
    pendingPointsRef.current = [];
    drawingRef.current = false;
    activePointerIdRef.current = null;
    canvasRectRef.current = null;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  const applyDrawing = () => {
    flushPendingStrokes();
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes) return;
    clearField("signature");
    canvas.toBlob((blob) => {
      if (!blob) {
        const msg = "Could not capture drawn signature. Please try again.";
        setErrors(msg, { signature: msg });
        return;
      }
      const drawn = new File([blob], "drawn-signature.png", {
        type: "image/png",
        lastModified: Date.now(),
      });
      attachFile(drawn, canvas.width, canvas.height);
    }, "image/png");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    const check = validate(
      signatureUploadSchema,
      { userId },
      "Select an active user.",
      event.currentTarget,
    );
    if (!check.ok) {
      event.preventDefault();
      return;
    }
    if (!file) {
      event.preventDefault();
      const msg = "Draw a signature, take a photo, or upload a signature image.";
      setErrors(msg, { signature: msg });
    }
  };

  const showSummaryError = Boolean(formError && !Object.values(fieldErrors).includes(formError));

  return (
    <form
      noValidate
      action={action}
      onSubmit={handleSubmit}
      className="grid gap-5 rounded-2xl border border-[var(--edge)] bg-[var(--surface)] p-5"
    >
      <input type="hidden" name="operation" value="signature" />
      <div>
        <h2 className="text-lg font-semibold">{tSettings("userSignature")}</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">{tSettings("userSignatureHint")}</p>
      </div>

      <label className="block text-sm">
        {tSettings("selectUser")}
        <select
          name="userId"
          required
          aria-invalid={Boolean(fieldErrors.userId)}
          aria-describedby={fieldErrors.userId ? fieldErrorId("sig", "userId") : undefined}
          className="mt-2 min-h-11 w-full rounded-lg border border-[var(--edge)] bg-black/20 px-3"
          value={userId}
          onChange={(e) => {
            setUserId(e.target.value);
            setFile(null);
            setDimensions(null);
            resetErrors();
            clearPad();
            if (submitted.current) submitted.current.value = "";
          }}
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <FieldError
          id={fieldErrorId("sig", "userId")}
          message={fieldErrors.userId}
          className="mt-1 text-xs text-red-300"
        />
      </label>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">{tSettings("drawSignature")}</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={clearPad}
              disabled={!hasStrokes}
              className="min-h-9 rounded-lg border border-[var(--edge)] px-3 text-xs disabled:opacity-50"
            >
              {tSettings("clearPad")}
            </button>
            <button
              type="button"
              onClick={applyDrawing}
              disabled={!hasStrokes}
              className="min-h-9 rounded-lg border border-[var(--accent)] px-3 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
            >
              {tSettings("useDrawing")}
            </button>
          </div>
        </div>
        <canvas
          ref={canvasRef}
          width={640}
          height={180}
          aria-label={tSettings("drawSignature")}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          className="h-36 w-full touch-none rounded-xl border border-[var(--edge)] bg-white"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="min-h-11 cursor-pointer content-center rounded-lg border border-[var(--edge)] px-4 text-sm font-medium hover:bg-white/5">
          {tCommon("takePhoto")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              void selectFile(e.target.files?.[0] ?? null);
              e.currentTarget.value = "";
            }}
          />
        </label>
        <label className="min-h-11 cursor-pointer content-center rounded-lg border border-[var(--edge)] px-4 text-sm font-medium hover:bg-white/5">
          {tSettings("uploadSignature")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              void selectFile(e.target.files?.[0] ?? null);
              e.currentTarget.value = "";
            }}
          />
        </label>
        <input
          ref={submitted}
          type="file"
          name="signature"
          required
          className="sr-only"
          tabIndex={-1}
          aria-label={tSettings("userSignature")}
        />
      </div>
      <FieldError
        id={fieldErrorId("sig", "signature")}
        message={fieldErrors.signature}
        className="text-xs text-red-300"
      />

      {compressing && (
        <p className="text-xs text-[var(--muted)]" role="status">
          {tSettings("optimisingSignature")}
        </p>
      )}

      {(preview || current) && (
        <div className="space-y-2">
          <p className="text-xs text-[var(--muted)]">
            {preview
              ? `${tSettings("readyToSaveSignature", {
                  name: file?.name ?? "",
                  kb: ((file?.size ?? 0) / 1024).toFixed(1),
                })}${dimensions ? ` · ${dimensions.width}×${dimensions.height}` : ""}`
              : tSettings("currentlySavedSignature")}
          </p>
          <div className="rounded-xl bg-white p-3">
            {/* biome-ignore lint/performance/noImgElement: uploaded/private authenticated signature image. */}
            <img
              src={preview || `/api/user-signatures/${current?.id}`}
              alt={tSettings("userSignature")}
              className="h-28 w-full object-contain"
            />
          </div>
        </div>
      )}

      <p className="text-xs text-[var(--muted)]">{tSettings("signatureStorageNote")}</p>

      {showSummaryError && (
        <p role="alert" className="text-sm text-red-300">
          {translateValidation(t, formError)}
        </p>
      )}
      {state.message && !formError && (
        <p role="status" className="text-sm text-[var(--accent)]">
          {translateValidation(t, state.message)}
        </p>
      )}
      <button
        type="submit"
        aria-busy={pending || undefined}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-60"
        disabled={pending || compressing || !file || Boolean(fieldErrors.signature)}
      >
        {pending && <ButtonSpinner />}
        <span>{pending ? tCommon("saving") : tSettings("saveSignature")}</span>
      </button>
    </form>
  );
}
