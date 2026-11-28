"use client";

import React, { useState } from "react";
import { Button } from "./button";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "warning" | "info";
  loading?: boolean;
  /** Conteúdo extra abaixo da mensagem — ex.: o campo de motivo de uma ação
   * que exige justificativa. */
  children?: React.ReactNode;
  /** Trava o botão de confirmar (ex.: motivo ainda não preenchido). */
  confirmDisabled?: boolean;
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  variant = "danger",
  loading = false,
  children,
  confirmDisabled = false,
}: ConfirmDialogProps) {
  const titleId = React.useId();
  const messageId = React.useId();
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const latest = React.useRef({ onClose, loading });
  React.useEffect(() => {
    latest.current = { onClose, loading };
  });

  // Acessibilidade: ao abrir, foco em "Cancelar" (a opção segura); Esc fecha
  // (exceto durante o processamento). FQ-010: trava scroll do body.
  React.useEffect(() => {
    if (!isOpen) return;
    cancelRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !latest.current.loading) {
        latest.current.onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const variantStyles = {
    danger: {
      icon: "text-white",
      iconBg: "bg-danger",
      button: "danger" as const,
    },
    warning: {
      icon: "text-yellow-600",
      iconBg: "bg-yellow-100",
      button: "primary" as const,
    },
    info: {
      icon: "text-blue-600",
      iconBg: "bg-blue-100",
      button: "primary" as const,
    },
  };

  const styles = variantStyles[variant];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto p-4 sm:items-center"
      data-overlay="modal"
    >
      <div
        aria-hidden
        className="fixed inset-0 bg-gray-900/60 transition-opacity"
        onClick={() => {
          if (!loading) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="relative z-[1] my-auto w-full max-w-lg overflow-hidden rounded-lg bg-white text-left shadow-xl"
      >
        <div className="max-h-[min(80dvh,36rem)] overflow-y-auto overscroll-contain bg-white px-4 pb-4 pt-5 sm:p-6 sm:pb-4">
          <div className="sm:flex sm:items-start">
            <div
              aria-hidden
              className={`mx-auto flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full ${styles.iconBg} sm:mx-0 sm:h-10 sm:w-10`}
            >
              <ExclamationTriangleIcon className={`h-6 w-6 ${styles.icon}`} />
            </div>
            <div className="mt-3 min-w-0 text-center sm:ml-4 sm:mt-0 sm:text-left">
              <h3
                id={titleId}
                className="text-lg font-medium leading-6 text-gray-900"
              >
                {title}
              </h3>
              <div className="mt-2">
                <p
                  id={messageId}
                  className="whitespace-pre-line text-sm text-gray-600"
                >
                  {message}
                </p>
                {children}
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 bg-gray-50 px-4 py-3 sm:flex-row sm:flex-row-reverse sm:gap-0 sm:px-6">
          <Button
            variant={styles.button}
            onClick={onConfirm}
            loading={loading}
            disabled={loading || confirmDisabled}
            className="w-full sm:ml-3 sm:w-auto"
          >
            {confirmText}
          </Button>
          <Button
            ref={cancelRef}
            variant="secondary"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:mt-0 sm:w-auto"
          >
            {cancelText}
          </Button>
        </div>
      </div>
    </div>
  );
}

// Hook para usar o dialog de confirmação
export function useConfirmDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const [config, setConfig] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    variant?: "danger" | "warning" | "info";
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const confirm = (options: {
    title: string;
    message: string;
    onConfirm: () => void | Promise<void>;
    confirmText?: string;
    cancelText?: string;
    variant?: "danger" | "warning" | "info";
  }) => {
    setConfig({
      ...options,
      onConfirm: async () => {
        try {
          setLoading(true);
          await options.onConfirm();
          setIsOpen(false);
        } catch (error) {
          console.error("Error in confirm action:", error);
        } finally {
          setLoading(false);
        }
      },
    });
    setIsOpen(true);
  };

  const close = () => {
    if (!loading) {
      setIsOpen(false);
      setConfig(null);
    }
  };

  const ConfirmDialogComponent = config ? (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={close}
      onConfirm={config.onConfirm}
      title={config.title}
      message={config.message}
      confirmText={config.confirmText}
      cancelText={config.cancelText}
      variant={config.variant}
      loading={loading}
    />
  ) : null;

  return {
    confirm,
    ConfirmDialog: ConfirmDialogComponent,
  };
}
