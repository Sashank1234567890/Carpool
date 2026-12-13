import { useState } from "react";
import { useNavigate } from "react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, CheckCircle2, Palette, MapPin } from "lucide-react";
import { apiFetch, setActiveTenantSlug } from "../api/client.js";
import {
    Button,
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    Input,
    PageHeader,
    toast
} from "../components/ui/index.js";

const schema = z.object({
    name: z.string().min(2, "Organization name is required"),
    slug: z.string().min(2).regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers, and hyphens only"),
    adminName: z.string().min(2, "Admin name is required"),
    adminEmail: z.string().email("Valid admin email is required"),
    adminPassword: z.string().min(8, "Password must be at least 8 characters"),
    domains: z.string().optional(),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #4F46E5"),
    initialPlaces: z.string().optional()
});

export function OnboardTenantPage() {
    const navigate = useNavigate();
    const [createdSlug, setCreatedSlug] = useState(null);

    const {
        register,
        handleSubmit,
        watch,
        formState: { errors, isSubmitting }
    } = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            name: "",
            slug: "",
            adminName: "",
            adminEmail: "",
            adminPassword: "",
            domains: "",
            primaryColor: "#4F46E5",
            initialPlaces: "Main Gate, Hostel Block A, Metro Station"
        }
    });

    const primaryColor = watch("primaryColor");

    const onSubmit = async (values) => {
        try {
            const verifiedEmailDomains = (values.domains || "")
                .split(",")
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean);
            const places = (values.initialPlaces || "")
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .map((name) => ({ name, category: "OTHER" }));

            const res = await apiFetch("/api/tenants/onboard", {
                method: "POST",
                body: JSON.stringify({
                    name: values.name,
                    slug: values.slug,
                    adminName: values.adminName,
                    adminEmail: values.adminEmail,
                    adminPassword: values.adminPassword,
                    verifiedEmailDomains,
                    primaryColor: values.primaryColor,
                    places
                })
            });

            if (!res.data.brandContrastValid) {
                toast.warning("Selected color had low contrast for WCAG AA; default Indigo applied.");
            } else {
                toast.success("Workspace created on a 14-day free trial!");
            }
            setCreatedSlug(res.data.tenant.slug);
            setActiveTenantSlug(res.data.tenant.slug);
        } catch (err) {
            toast.error(err.message || "Failed to onboard workspace");
        }
    };

    if (createdSlug) {
        return (
            <div className="mx-auto max-w-lg py-8">
                <Card>
                    <CardContent className="pt-6 text-center space-y-4">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
                            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                        </div>
                        <h1 className="font-display text-xl font-bold">Workspace Ready</h1>
                        <p className="text-sm text-[var(--text-secondary)]">
                            Your organization portal is live at <code className="font-mono font-semibold">/t/{createdSlug}</code>.
                            Sign in with your admin email to manage branding, places, and billing.
                        </p>
                        <div className="flex justify-center gap-3 pt-2">
                            <Button onClick={() => navigate("/auth")}>Sign in to Workspace</Button>
                            <Button variant="outline" onClick={() => navigate(`/t/${createdSlug}`)}>Open Portal</Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-2xl">
            <PageHeader
                title="Create Organization Workspace"
                description="Launch an isolated carpooling community for your college, company, or society on a 14-day trial."
            />

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Building2 className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                        Workspace Setup Wizard
                    </CardTitle>
                    <CardDescription>All fields are validated before provisioning your tenant.</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                label="Organization Name"
                                placeholder="NIT Delhi Carpool"
                                error={errors.name?.message}
                                {...register("name")}
                            />
                            <Input
                                label="Workspace URL Slug"
                                placeholder="nit-delhi"
                                hint="Used in /t/nit-delhi"
                                error={errors.slug?.message}
                                {...register("slug")}
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                            <Input
                                label="Admin Name"
                                placeholder="Priya Sharma"
                                error={errors.adminName?.message}
                                {...register("adminName")}
                            />
                            <Input
                                label="Admin Email"
                                type="email"
                                placeholder="admin@nitdelhi.ac.in"
                                error={errors.adminEmail?.message}
                                {...register("adminEmail")}
                            />
                            <Input
                                label="Admin Password"
                                type="password"
                                placeholder="Min 8 characters"
                                error={errors.adminPassword?.message}
                                {...register("adminPassword")}
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                label="Verified Email Domains (comma-separated)"
                                placeholder="nitdelhi.ac.in, alumni.nitdelhi.ac.in"
                                {...register("domains")}
                            />
                            <div className="flex items-end gap-2">
                                <Input
                                    label="Primary Brand Color"
                                    placeholder="#4F46E5"
                                    error={errors.primaryColor?.message}
                                    {...register("primaryColor")}
                                />
                                <span
                                    role="img"
                                    aria-label="Color preview"
                                    className="mb-1 h-9 w-9 shrink-0 rounded-lg border border-[var(--border)] flex items-center justify-center text-white"
                                    style={{ backgroundColor: primaryColor || "#4F46E5" }}
                                >
                                    <Palette className="h-4 w-4" aria-hidden="true" />
                                </span>
                            </div>
                        </div>

                        <Input
                            label="Initial Pickup Places (comma-separated)"
                            placeholder="Main Gate, Boys Hostel, Metro Station"
                            hint="Admins can refine coordinates and categories later."
                            {...register("initialPlaces")}
                        />

                        <div className="flex justify-end gap-2 pt-2">
                            <Button type="button" variant="outline" onClick={() => navigate(-1)}>
                                Cancel
                            </Button>
                            <Button type="submit" loading={isSubmitting}>
                                <MapPin className="h-4 w-4" aria-hidden="true" />
                                Launch Workspace
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
