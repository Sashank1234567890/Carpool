import { Drawer } from "vaul";

export const Sheet = Drawer.Root;
export const SheetTrigger = Drawer.Trigger;
export const SheetClose = Drawer.Close;

export function SheetContent({ title, description, children }) {
    return (
        <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs" />
            <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 mt-24 flex max-h-[85vh] flex-col rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-elevated)]">
                <div className="mx-auto mb-4 h-1.5 w-12 shrink-0 rounded-full bg-[var(--border)]" />
                {title && (
                    <Drawer.Title className="font-display text-lg font-bold text-[var(--text-primary)]">
                        {title}
                    </Drawer.Title>
                )}
                {description && (
                    <Drawer.Description className="mt-1 text-xs text-[var(--text-secondary)]">
                        {description}
                    </Drawer.Description>
                )}
                <div className="mt-4 overflow-y-auto">{children}</div>
            </Drawer.Content>
        </Drawer.Portal>
    );
}
