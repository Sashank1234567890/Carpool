import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip as ChartTooltip,
    CartesianGrid
} from "recharts";
import {
    Users,
    Car,
    Megaphone,
    MapPin,
    CreditCard,
    Download,
    Trash2,
    AlertTriangle
} from "lucide-react";
import { apiFetch } from "../api/client.js";
import {
    Badge,
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    DataTable,
    ErrorState,
    Input,
    PageHeader,
    Skeleton,
    StatCard,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    toast
} from "../components/ui/index.js";

export function TenantAdminPage() {
    const qc = useQueryClient();
    const [placeName, setPlaceName] = useState("");
    const [annTitle, setAnnTitle] = useState("");
    const [annBody, setAnnBody] = useState("");

    const overviewQ = useQuery({
        queryKey: ["tenant-admin", "overview"],
        queryFn: () => apiFetch("/api/tenant-admin/overview").then((r) => r.data)
    });
    const membersQ = useQuery({
        queryKey: ["tenant-admin", "members"],
        queryFn: () => apiFetch("/api/tenant-admin/members").then((r) => r.data)
    });
    const placesQ = useQuery({
        queryKey: ["tenant-admin", "places"],
        queryFn: () => apiFetch("/api/tenant-admin/places").then((r) => r.data)
    });
    const announcementsQ = useQuery({
        queryKey: ["tenant-admin", "announcements"],
        queryFn: () => apiFetch("/api/tenant-admin/announcements").then((r) => r.data)
    });
    const invoicesQ = useQuery({
        queryKey: ["billing", "invoices"],
        queryFn: () => apiFetch("/api/billing/invoices").then((r) => r.data)
    });

    const addPlace = useMutation({
        mutationFn: (name) => apiFetch("/api/tenant-admin/places", { method: "POST", body: JSON.stringify({ name }) }),
        onSuccess: () => {
            setPlaceName("");
            toast.success("Pickup place added");
            qc.invalidateQueries({ queryKey: ["tenant-admin", "places"] });
        },
        onError: (e) => toast.error(e.message)
    });

    const addAnnouncement = useMutation({
        mutationFn: (payload) => apiFetch("/api/tenant-admin/announcements", { method: "POST", body: JSON.stringify(payload) }),
        onSuccess: () => {
            setAnnTitle("");
            setAnnBody("");
            toast.success("Announcement published");
            qc.invalidateQueries({ queryKey: ["tenant-admin", "announcements"] });
            qc.invalidateQueries({ queryKey: ["tenant-admin", "overview"] });
        },
        onError: (e) => toast.error(e.message)
    });

    const startCheckout = async (plan) => {
        try {
            const res = await apiFetch("/api/billing/checkout", {
                method: "POST",
                body: JSON.stringify({ plan })
            });
            toast.success(`Test-mode checkout created (${res.data.orderId}) for ${plan} plan.`);
        } catch (e) {
            toast.error(e.message);
        }
    };

    const requestDeletion = async () => {
        try {
            const res = await apiFetch("/api/tenant-admin/request-deletion", { method: "POST" });
            toast.success(res.message);
            qc.invalidateQueries({ queryKey: ["tenant-admin", "overview"] });
        } catch (e) {
            toast.error(e.message);
        }
    };

    if (overviewQ.isLoading) {
        return (
            <div className="space-y-4">
                <Skeleton className="h-10 w-64" />
                <div className="grid gap-4 sm:grid-cols-4">
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                    <Skeleton className="h-24" />
                </div>
            </div>
        );
    }

    if (overviewQ.isError) {
        return <ErrorState message={overviewQ.error.message} onRetry={() => overviewQ.refetch()} />;
    }

    const { tenant, planConfig, usage, metrics } = overviewQ.data;
    const chartData = [
        { name: "Members", Used: usage.activeMembers, Limit: planConfig.limits.maxActiveMembers },
        { name: "Trips/mo", Used: usage.tripsThisMonth, Limit: planConfig.limits.maxTripsPerMonth },
        { name: "Groups", Used: usage.groupsCount, Limit: planConfig.limits.maxGroups },
        { name: "Notices", Used: usage.announcementsCount, Limit: planConfig.limits.maxAnnouncements }
    ];

    const memberCols = [
        { accessorKey: "name", header: "Name" },
        { accessorKey: "email", header: "Email" },
        {
            accessorKey: "roles",
            header: "Roles",
            cell: ({ row }) => row.original.roles.join(", ")
        },
        {
            accessorKey: "isVerifiedStudent",
            header: "Student",
            cell: ({ row }) =>
                row.original.isVerifiedStudent ? <Badge variant="verified">Verified</Badge> : <Badge>Public</Badge>
        }
    ];

    return (
        <div className="space-y-6">
            <PageHeader
                title={`${tenant.name} Workspace`}
                description={`Slug: /t/${tenant.slug} · Plan: ${tenant.plan}`}
                badge={<Badge variant={tenant.status === "suspended" ? "cancelled" : "open"}>{tenant.status}</Badge>}
                actions={
                    <a href="/api/tenant-admin/export.csv" download>
                        <Button variant="outline" size="sm">
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Export Trips CSV
                        </Button>
                    </a>
                }
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Active Members" value={`${usage.activeMembers} / ${planConfig.limits.maxActiveMembers}`} icon={Users} />
                <StatCard label="Monthly Trips" value={`${usage.tripsThisMonth} / ${planConfig.limits.maxTripsPerMonth}`} icon={Car} />
                <StatCard label="Open Trips" value={metrics.openTrips} icon={MapPin} />
                <StatCard label="Open Reports" value={metrics.openReports} icon={AlertTriangle} />
            </div>

            <Tabs defaultValue="usage">
                <TabsList>
                    <TabsTrigger value="usage">Usage & Analytics</TabsTrigger>
                    <TabsTrigger value="members">Members</TabsTrigger>
                    <TabsTrigger value="places">Places & Notices</TabsTrigger>
                    <TabsTrigger value="billing">Billing & Data Rights</TabsTrigger>
                </TabsList>

                <TabsContent value="usage">
                    <Card>
                        <CardHeader>
                            <CardTitle>Plan Quota Utilization</CardTitle>
                            <CardDescription>Current usage across your {planConfig.name} plan limits.</CardDescription>
                        </CardHeader>
                        <CardContent className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartData}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                                    <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                                    <YAxis stroke="var(--text-muted)" fontSize={12} />
                                    <ChartTooltip />
                                    <Bar dataKey="Used" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="members">
                    <Card>
                        <CardHeader>
                            <CardTitle>Workspace Members</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <DataTable data={membersQ.data || []} columns={memberCols} searchPlaceholder="Search members..." />
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="places">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><MapPin className="h-4 w-4 text-[var(--primary)]" /> Pickup Places</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex gap-2">
                                    <Input
                                        placeholder="e.g. Main Gate"
                                        value={placeName}
                                        onChange={(e) => setPlaceName(e.target.value)}
                                        aria-label="New place name"
                                    />
                                    <Button onClick={() => placeName.trim() && addPlace.mutate(placeName.trim())} loading={addPlace.isPending}>
                                        Add
                                    </Button>
                                </div>
                                <ul className="divide-y divide-[var(--border)] text-sm">
                                    {(placesQ.data || []).map((p) => (
                                        <li key={p._id} className="flex items-center justify-between py-2">
                                            <span>{p.name}</span>
                                            <Badge>{p.category}</Badge>
                                        </li>
                                    ))}
                                </ul>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-[var(--primary)]" /> Announcements</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <Input placeholder="Notice title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} aria-label="Notice title" />
                                <Input placeholder="Notice details" value={annBody} onChange={(e) => setAnnBody(e.target.value)} aria-label="Notice details" />
                                <Button
                                    onClick={() => annTitle.trim() && annBody.trim() && addAnnouncement.mutate({ title: annTitle, body: annBody })}
                                    loading={addAnnouncement.isPending}
                                >
                                    Publish Notice
                                </Button>
                                <ul className="divide-y divide-[var(--border)] text-xs">
                                    {(announcementsQ.data || []).map((a) => (
                                        <li key={a._id} className="py-2">
                                            <p className="font-semibold text-[var(--text-primary)]">{a.title}</p>
                                            <p className="text-[var(--text-secondary)]">{a.body}</p>
                                        </li>
                                    ))}
                                </ul>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="billing">
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-[var(--primary)]" /> Subscription (Razorpay Test Mode)</CardTitle>
                                <CardDescription>Current plan: <strong>{tenant.plan}</strong></CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex flex-wrap gap-2">
                                    <Button size="sm" onClick={() => startCheckout("PRO")}>Upgrade to Pro (₹2,499/mo)</Button>
                                    <Button size="sm" variant="outline" onClick={() => startCheckout("ENTERPRISE")}>Enterprise (₹9,999/mo)</Button>
                                </div>
                                <div className="pt-2">
                                    <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1">Invoices</p>
                                    {(invoicesQ.data || []).length === 0 ? (
                                        <p className="text-xs text-[var(--text-muted)]">No invoices yet.</p>
                                    ) : (
                                        <ul className="divide-y divide-[var(--border)] text-xs">
                                            {invoicesQ.data.map((inv) => (
                                                <li key={inv._id} className="flex justify-between py-1.5">
                                                    <span>{inv.plan} · {inv.razorpayPaymentId}</span>
                                                    <span className="font-semibold">₹{inv.amountInr}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle>Data Rights & Workspace Retention</CardTitle>
                                <CardDescription>Export all workspace data or schedule deletion (30-day retention).</CardDescription>
                            </CardHeader>
                            <CardContent className="flex flex-wrap gap-2">
                                <a href="/api/tenant-admin/data-export" download="workspace-export.json">
                                    <Button variant="outline" size="sm">
                                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                        Download JSON Export
                                    </Button>
                                </a>
                                <Button variant="danger" size="sm" onClick={requestDeletion}>
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    Schedule Deletion
                                </Button>
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
