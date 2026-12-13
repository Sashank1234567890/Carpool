export function PageHeader({ title, description, badge, actions }) {
    return (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                        {title}
                    </h1>
                    {badge}
                </div>
                {description && (
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{description}</p>
                )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}
