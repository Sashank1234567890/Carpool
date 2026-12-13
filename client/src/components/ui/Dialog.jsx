import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "./utils.js";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({ className, title, description, children }) {
    return (
        <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
            <DialogPrimitive.Content
                className={cn(
                    "fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-elevated)]",
                    className
                )}
            >
                <div className="flex items-start justify-between gap-4">
                    <div>
                        {title && (
                            <DialogPrimitive.Title className="font-display text-lg font-bold text-[var(--text-primary)]">
                                {title}
                            </DialogPrimitive.Title>
                        )}
                        {description && (
                            <DialogPrimitive.Description className="mt-1 text-xs text-[var(--text-secondary)]">
                                {description}
                            </DialogPrimitive.Description>
                        )}
                    </div>
                    <DialogPrimitive.Close
                        aria-label="Close dialog"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </DialogPrimitive.Close>
                </div>
                <div className="mt-4">{children}</div>
            </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
    );
}
