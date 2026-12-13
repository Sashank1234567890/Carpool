import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { useId } from "react";
import { cn } from "./utils.js";

export function Checkbox({ label, checked, onCheckedChange, disabled, className, id }) {
    const generatedId = useId();
    const boxId = id || generatedId;

    return (
        <div className={cn("inline-flex items-center gap-2", className)}>
            <CheckboxPrimitive.Root
                id={boxId}
                checked={checked}
                onCheckedChange={onCheckedChange}
                disabled={disabled}
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--surface)] data-[state=checked]:border-[var(--primary)] data-[state=checked]:bg-[var(--primary)] data-[state=checked]:text-white disabled:opacity-50"
            >
                <CheckboxPrimitive.Indicator>
                    <Check className="h-3 w-3" aria-hidden="true" />
                </CheckboxPrimitive.Indicator>
            </CheckboxPrimitive.Root>
            {label && (
                <label htmlFor={boxId} className="text-sm text-[var(--text-primary)] cursor-pointer select-none">
                    {label}
                </label>
            )}
        </div>
    );
}
