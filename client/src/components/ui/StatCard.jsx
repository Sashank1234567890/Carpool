import { Card, CardContent } from "./Card.jsx";
import { cn } from "./utils.js";

export function StatCard({ label, value, hint, icon: Icon, trend, className }) {
    return (
        <Card className={cn("overflow-hidden", className)}>
            <CardContent className="pt-5">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <p className="text-xs font-medium text-[var(--text-muted)]">{label}</p>
                        <p className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)]">{value}</p>
                        {(hint || trend) && (
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                {trend && <span className="font-semibold text-[var(--success)] mr-1">{trend}</span>}
                                {hint}
                            </p>
                        )}
                    </div>
                    {Icon && (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
