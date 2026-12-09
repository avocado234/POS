"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface ModalSheetProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  maxWidth?: "md" | "lg";
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function ModalSheet({
  title,
  subtitle,
  badge,
  icon,
  maxWidth = "lg",
  onClose,
  footer,
  children,
}: ModalSheetProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const widthClass = maxWidth === "md" ? "max-w-md" : "max-w-lg";

  const content = (
    <div
      className="animate-fade-in fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className={`animate-sheet-up flex max-h-[92dvh] w-full ${widthClass} flex-col rounded-t-2xl bg-[var(--color-card)] pb-[env(safe-area-inset-bottom)] shadow-xl sm:rounded-2xl sm:pb-0`}
      >
        <div
          className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-slate-200 sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {icon ? <span className="shrink-0">{icon}</span> : null}
              <h2 className="truncate text-base font-bold text-[var(--color-foreground)]">
                {title}
              </h2>
              {badge ? (
                <span className="shrink-0 rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted-foreground)]">
                  {badge}
                </span>
              ) : null}
            </div>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-[var(--color-muted-foreground)]">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--color-muted-foreground)] transition-all duration-150 hover:bg-[var(--color-muted)] active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">{children}</div>

        {footer ? (
          <div className="border-t border-[var(--color-border)] p-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );

  if (typeof document === "undefined") {
    return content;
  }

  return createPortal(content, document.body);
}
