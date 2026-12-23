"use client";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

const CANVAS_WIDTH = 720;
const CANVAS_HEIGHT = 280;

export function SignaturePadModal({
  open,
  label,
  onClose,
  onSave,
}: {
  open: boolean;
  label: string;
  onClose: () => void;
  onSave: (file: File) => void;
}) {
  const tCommon = useTranslations("common");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [saving, setSaving] = useState(false);

  const resetCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#111827";
    drawingRef.current = false;
    lastPointRef.current = null;
    setHasInk(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    resetCanvas();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose, resetCanvas]);

  if (!open) return null;

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(rect.width, 1);
    const scaleY = canvas.height / Math.max(rect.height, 1);
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const pt = getPoint(event);
    drawingRef.current = true;
    lastPointRef.current = pt;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#111827";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.5, 0, Math.PI * 2);
    ctx.fillStyle = "#111827";
    ctx.fill();
    setHasInk(true);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !lastPointRef.current) return;
    event.preventDefault();
    const pt = getPoint(event);
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const endStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture was already released.
    }
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk || saving) return;
    setSaving(true);
    canvas.toBlob((blob) => {
      setSaving(false);
      if (!blob) return;
      const file = new File([blob], "customer-signature.png", { type: "image/png" });
      onSave(file);
    }, "image/png");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${label} — ${tCommon("signaturePadTitle")}`}
      onMouseDown={() => !saving && onClose()}
      className="fixed inset-0 z-[80] grid place-items-end bg-black/75 sm:place-items-center sm:p-4"
    >
      <div
        role="document"
        onMouseDown={(event) => event.stopPropagation()}
        className="max-h-[calc(100dvh-1rem)] w-full overflow-y-auto rounded-t-2xl border border-[var(--edge)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-2xl sm:max-w-2xl sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">{tCommon("signaturePadTitle")}</h3>
            <p className="mt-1 text-xs text-[var(--muted)]">{tCommon("signaturePadHint")}</p>
          </div>
          <button
            type="button"
            aria-label={tCommon("close")}
            disabled={saving}
            onClick={onClose}
            className="min-h-10 min-w-10 rounded-lg border border-[var(--edge)] px-2 text-lg"
          >
            ×
          </button>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border-2 border-dashed border-[var(--edge)] bg-white">
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            aria-label={tCommon("signaturePadTitle")}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            className="block h-48 w-full cursor-crosshair touch-none sm:h-60"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={!hasInk || saving}
            onClick={resetCanvas}
            className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm disabled:opacity-50"
          >
            {tCommon("clear")}
          </button>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-11 rounded-lg border border-[var(--edge)] px-4 text-sm"
            >
              {tCommon("cancel")}
            </button>
            <button
              type="button"
              disabled={!hasInk || saving}
              onClick={handleSave}
              className="min-h-11 rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-black disabled:opacity-50"
            >
              {saving ? tCommon("saving") : tCommon("useSignature")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
