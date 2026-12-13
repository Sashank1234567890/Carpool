import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Users, Car, AlertTriangle } from "lucide-react";
import { apiFetch } from "../api/client.js";
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DataTable,
    ErrorState,
    PageHeader,
    Skeleton,
    StatCard,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    toast
} from "../components/ui/index.js";

export function SuperAdminPage() {
    const qc = useQueryClient();

    const overviewQ = useQuery({
        queryKey: ["super-admin", "overview"],
        queryFn: () => apiFetch("/api/super-admin/overview").then((r) => r.data)
    });
    const tenantsQ = useQuery({
        queryKey: ["super-admin", "tenants"],
        queryFn: () => apiFetch("/api/super-admin/tenants").then((r) => r.data)
    });
    const logsQ = useQuery({
        queryKey: ["super-admin", "audit-logs"],
        queryFn: () => apiFetch("/api/super-admin/audit-logs").then((r) => r.data)
    });

    const updateTenant = useMutation({
        mutationFn: ({ id, payload }) =>
            apiFetch(`/api/super-admin/tenants/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
        onSuccess: () => {
            toast.success("Tenant updated");
            qc.invalidateQueries({ queryKey: ["super-admin", "tenants"] });
            qc.invalidateQueries({ queryKey: ["super-admin", "overview"] });
        },
        onError: (e) => toast.error(e.message)
    });

    if (overviewQ.isLoading) {
        return <Skeleton className="h-64 w-full" />;
    }
    if (overviewQ.isError) {
        return <ErrorState message={overviewQ.error.message} onRetry={() => overviewQ.refetch()} />;
    }

    const m = overviewQ.data;
    const tenantCols = [
        { accessorKey: "name", header: "Organization" },
        { accessorKey: "slug", header: "Slug" },
        { accessorKey: "plan", header: "Plan" },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => (
                <Badge variant={row.original.status === "suspended" ? "cancelled" : "open"}>
                    {row.original.status}
                </Badge>
            )
        },
        {
            id: "actions",
            header: "Actions",
            cell: ({ row }) => (
                <div className="flex gap-1.5">
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateTenant.mutate({ id: row.original._id, payload: { plan: "PRO" } })}
                    >
                        Set PRO
                    </Button>
                    <Button
                        size="sm"
                        variant={row.original.status === "suspended" ? "primary" : "danger"}
                        onClick={() =>
                            updateTenant.mutate({
                                id: row.original._id,
                                payload: { status: row.original.status === "suspended" ? "active" : "suspended" }
                            })
                        }
                    >
                        {row.original.status === "suspended" ? "Activate" : "Suspend"}
                    </Button>
                </div>
            )
        }
    ];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Platform Super Admin"
                description="Multi-tenant governance, plan overrides, abuse reports, and audit logs."
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Total Tenants" value={m.tenantsCount} hint={`${m.activeTenants} active`} icon={Building2} />
                <StatCard label="Total Users" value={m.totalUsers} icon={Users} />
                <StatCard label="Total Trips" value={m.totalTrips} icon={Car} />
                <StatCard label="Open Reports" value={m.openReports} icon={AlertTriangle} />
            </div>

            <Tabs defaultValue="tenants">
                <TabsList>
                    <TabsTrigger value="tenants">Organizations</TabsTrigger>
                    <TabsTrigger value="audit">Audit Log</TabsTrigger>
                </TabsList>

                <TabsContent value="tenants">
                    <Card>
                        <CardHeader><CardTitle>All Workspaces</CardTitle></CardHeader>
                        <CardContent>
                            <DataTable data={tenantsQ.data || []} columns={tenantCols} searchPlaceholder="Filter tenants..." />
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="audit">
                    <Card>
                        <CardHeader><CardTitle>Recent Admin Audit Trail</CardTitle></CardHeader>
                        <CardContent>
                            <ul className="divide-y divide-[var(--border)] text-xs">
                                {(logsQ.data || []).map((log) => (
                                    <li key={log._id} className="flex items-center justify-between py-2">
                                        <div>
                                            <span className="font-semibold text-[var(--primary)]">{log.action}</span>
                                            <span className="ml-2 text-[var(--text-secondary)]">{log.targetType}</span>
                                        </div>
                                        <span className="text-[var(--text-muted)]">
                                            {new Date(log.createdAt).toLocaleString()}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
