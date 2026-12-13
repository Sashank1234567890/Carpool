import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "./utils.js";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, children }) {
    return (
        <TabsPrimitive.List
            className={cn(
                "inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1",
                className
            )}
        >
            {children}
        </TabsPrimitive.List>
    );
}

export function TabsTrigger({ className, value, children }) {
    return (
        <TabsPrimitive.Trigger
            value={value}
            className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors cursor-pointer",
                "data-[state=active]:bg-[var(--surface)] data-[state=active]:text-[var(--text-primary)] data-[state=active]:shadow-xs",
                className
            )}
        >
            {children}
        </TabsPrimitive.Trigger>
    );
}

export function TabsContent({ className, value, children }) {
    return (
        <TabsPrimitive.Content value={value} className={cn("mt-4 focus-visible:outline-none", className)}>
            {children}
        </TabsPrimitive.Content>
    );
}
