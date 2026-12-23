"use client";
import * as Toast from "@radix-ui/react-toast";
import { useTranslations } from "next-intl";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { translateValidation } from "@/lib/i18n-helpers";

type Tone = "success" | "error" | "warning" | "info" | "loading";
type Notice = { text: string; tone: Tone };
type Notifications = {
  show: (text: string, tone?: Tone, key?: string) => void;
  loading: (text: string, key: string) => void;
  complete: (key: string, text: string, tone?: Exclude<Tone, "loading">) => void;
};

const FLASH_TOAST_KEY = "mc_flash_toast";

export function queueFlashToast(text: string, tone: Exclude<Tone, "loading"> = "success") {
  try {
    sessionStorage.setItem(FLASH_TOAST_KEY, JSON.stringify({ text, tone }));
  } catch {
    /* ignore storage errors in restricted environments */
  }
}

const ToastContext = createContext<Notifications>({
  show: () => undefined,
  loading: () => undefined,
  complete: () => undefined,
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const t = useTranslations();
  const [notice, setNotice] = useState<Notice | null>(null);
  const currentKey = useRef("");
  const show = useCallback(
    (text: string, tone: Tone = "success", key = text) => {
      if (currentKey.current === key) return;
      currentKey.current = key;
      setNotice({ text: translateValidation(t, text), tone });
    },
    [t],
  );
  const loading = useCallback(
    (text: string, key: string) => {
      currentKey.current = key;
      setNotice({ text: translateValidation(t, text), tone: "loading" });
    },
    [t],
  );
  const complete = useCallback(
    (key: string, text: string, tone: Exclude<Tone, "loading"> = "success") => {
      if (currentKey.current === key) {
        setNotice({ text: translateValidation(t, text), tone });
      }
    },
    [t],
  );

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(FLASH_TOAST_KEY);
      if (!raw) return;
      sessionStorage.removeItem(FLASH_TOAST_KEY);
      const parsed = JSON.parse(raw) as { text?: string; tone?: Tone };
      if (parsed?.text) {
        show(parsed.text, parsed.tone ?? "success", `flash-${Date.now()}-${parsed.text}`);
      }
    } catch {
      /* ignore malformed flash toast */
    }
  }, [show]);

  const icon =
    notice?.tone === "success"
      ? "✓"
      : notice?.tone === "error"
        ? "!"
        : notice?.tone === "loading"
          ? "◌"
          : "i";
  return (
    <ToastContext.Provider value={{ show, loading, complete }}>
      <Toast.Provider>
        {children}
        <Toast.Root
          data-app-ui
          data-dark-surface
          open={Boolean(notice)}
          duration={notice?.tone === "loading" ? Infinity : 4500}
          onOpenChange={(open) => {
            if (!open) {
              setNotice(null);
              currentKey.current = "";
            }
          }}
          className={`fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[70] flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-2xl sm:inset-x-auto sm:end-4 sm:max-w-md lg:bottom-4 ${
            notice?.tone === "error"
              ? "border-red-400/50 bg-red-950 text-red-100"
              : notice?.tone === "warning"
                ? "border-amber-300/50 bg-amber-950 text-amber-100"
                : notice?.tone === "success"
                  ? "border-emerald-400/50 bg-[#121915] text-[#FAF8F5]"
                  : "border-[#CFA968]/40 bg-[#161513] text-[#FAF8F5]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`grid h-5 w-5 shrink-0 place-items-center rounded-full font-bold ${
              notice?.tone === "success"
                ? "bg-emerald-500/20 text-emerald-300"
                : notice?.tone === "error"
                  ? "bg-red-500/20 text-red-200"
                  : "text-[#CFA968]"
            }`}
          >
            {icon}
          </span>
          <Toast.Title className="text-sm font-medium">{notice?.text}</Toast.Title>
          <Toast.Close
            aria-label={t("common.dismissNotification")}
            className="ms-auto min-h-8 px-1 text-[#D7D1C7] hover:text-white"
          >
            ×
          </Toast.Close>
        </Toast.Root>
        <Toast.Viewport data-app-ui />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

export function useActionToast(state: { status?: string; message?: string; error?: string }) {
  const { show } = useToast();
  const lastStateRef = useRef(state);
  useEffect(() => {
    if (state === lastStateRef.current) return;
    lastStateRef.current = state;
    if (state.status === "success" && state.message) {
      show(state.message, "success", `success-${Date.now()}-${state.message}`);
    } else if (state.status === "error" && state.error) {
      show(state.error, "error", `error-${Date.now()}-${state.error}`);
    }
  }, [show, state]);
}
