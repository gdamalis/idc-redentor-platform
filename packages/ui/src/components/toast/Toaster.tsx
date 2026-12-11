"use client";

import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "./Toast";
import { useToast } from "./use-toast";

export interface ToasterProps {
  /** Accessible name of each toast's close button. */
  readonly closeLabel?: string;
  /** Accessible name of the notifications region. */
  readonly label?: string;
}

export function Toaster({ closeLabel, label }: ToasterProps = {}) {
  const { toasts } = useToast();

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose aria-label={closeLabel} />
          </Toast>
        );
      })}
      <ToastViewport label={label} />
    </ToastProvider>
  );
}
