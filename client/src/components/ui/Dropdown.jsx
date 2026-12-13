import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { cn } from "./utils.js";

export const Dropdown = DropdownPrimitive.Root;
export const DropdownTrigger = DropdownPrimitive.Trigger;

export function DropdownContent({ className, align = "end", children }) {
    return (
        <DropdownPrimitive.Portal>
            <DropdownPrimitive.Content
                align={align}
                sideOffset={6}
                className={cn(
                    "z-50 min-w-[180px] rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-elevated)]",
                    className
                )}
            >
                {children}
            </DropdownPrimitive.Content>
        </DropdownPrimitive.Portal>
    );
}

export function DropdownItem({ className, onSelect, children, destructive = false }) {
    return (
        <DropdownPrimitive.Item
            onSelect={onSelect}
            className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium outline-none transition-colors",
                destructive
                    ? "text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]",
                className
            )}
        >
            {children}
        </DropdownPrimitive.Item>
    );
}
