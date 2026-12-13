import * as SwitchPrimitive from "@radix-ui/react-switch";
import { useId } from "react";
import { cn } from "./utils.js";

export function Switch({ label, checked, onCheckedChange, disabled, className, id }) {
    const generatedId = useId();
    const switchId = id || generatedId;

    return (
        <div className={cn("inline-flex items-center gap-2.5", className)}>
            <SwitchPrimitive.Root
                id={switchId}
                checked={checked}
                onCheckedChange={onCheckedChange}
                disabled={disabled}
                className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] transition-colors data-[state=checked]:bg-[var(--primary)] data-[state=checked]:border-[var(--primary)] disabled:opacity-50"
            >
                <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[22px]" />
            </SwitchPrimitive.Root>
            {label && (
                <label htmlFor={switchId} className="text-sm font-medium text-[var(--text-primary)] cursor-pointer select-none">
                    {label}
                </label>
            )}
        </div>
    );
}
