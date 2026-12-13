import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { axe } from "jest-axe";
import { Car } from "lucide-react";

import {
    Badge,
    Button,
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    DataTable,
    EmptyState,
    ErrorState,
    Input,
    PageHeader,
    StatCard
} from "../src/components/ui/index.js";
import { OnboardTenantPage } from "../src/pages/OnboardTenantPage.jsx";
import { PrivacyPage, TermsPage } from "../src/pages/LegalPages.jsx";

function wrap(ui) {
    const qc = new QueryClient();
    return (
        <QueryClientProvider client={qc}>
            <MemoryRouter>{ui}</MemoryRouter>
        </QueryClientProvider>
    );
}

describe("Part 3: Shared UI Library & Accessibility (jest-axe)", () => {
    it("renders shared UI primitives with zero accessibility violations", async () => {
        const rows = [
            { id: "1", route: "IIT Delhi → IGI Airport", status: "OPEN" },
            { id: "2", route: "Hauz Khas → Gurgaon", status: "FULL" }
        ];
        const cols = [
            { accessorKey: "route", header: "Route" },
            { accessorKey: "status", header: "Status" }
        ];

        const { container } = render(
            wrap(
                <div>
                    <PageHeader
                        title="CabPool Dashboard"
                        badge={<Badge variant="open">OPEN</Badge>}
                        actions={<Button>Create Ride</Button>}
                    />
                    <StatCard label="Active Rides" value={12} icon={Car} hint="Updated now" />
                    <Card>
                        <CardHeader>
                            <CardTitle>Search Filter</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <Input label="Origin" placeholder="IIT Delhi" />
                            <DataTable data={rows} columns={cols} />
                        </CardContent>
                    </Card>
                    <EmptyState title="No alerts" description="You are all caught up." />
                    <ErrorState message="Sample error" onRetry={() => {}} />
                </div>
            )
        );

        expect(screen.getByText("CabPool Dashboard")).toBeInTheDocument();
        expect(screen.getByText("IIT Delhi → IGI Airport")).toBeInTheDocument();

        const results = await axe(container);
        expect(results).toHaveNoViolations();
    });

    it("renders OnboardTenantPage, PrivacyPage, and TermsPage with zero axe violations", async () => {
        const onboard = render(wrap(<OnboardTenantPage />));
        expect(screen.getByText("Create Organization Workspace")).toBeInTheDocument();
        expect(await axe(onboard.container)).toHaveNoViolations();

        const privacy = render(wrap(<PrivacyPage />));
        expect(screen.getByText("Privacy Policy")).toBeInTheDocument();
        expect(await axe(privacy.container)).toHaveNoViolations();

        const terms = render(wrap(<TermsPage />));
        expect(screen.getByText("Terms of Service")).toBeInTheDocument();
        expect(await axe(terms.container)).toHaveNoViolations();
    });
});
