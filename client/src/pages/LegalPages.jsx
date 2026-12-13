import { ShieldCheck, FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, PageHeader } from "../components/ui/index.js";

export function PrivacyPage() {
    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader
                title="Privacy Policy"
                description="How CabPool protects your identity, location, and contact details."
            />
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                        Core Privacy Guarantees
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-[var(--text-secondary)]">
                    <p>1. <strong>Zero Contact Exposure:</strong> Phone numbers and personal emails are never displayed to other riders or drivers. All communication uses in-app messaging and calls.</p>
                    <p>2. <strong>EXIF & GPS Stripping:</strong> Every uploaded avatar and vehicle photo is re-encoded to WebP with all EXIF metadata removed.</p>
                    <p>3. <strong>Private Verification Documents:</strong> Driver licences and student IDs are stored privately and accessed only by authorized admins via short-lived signed URLs.</p>
                    <p>4. <strong>Data Rights:</strong> You can export your data or permanently delete your account from your Profile page at any time.</p>
                </CardContent>
            </Card>
        </div>
    );
}

export function TermsPage() {
    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader
                title="Terms of Service"
                description="Cost-sharing rules, workspace governance, and safety expectations."
            />
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
                        Platform Terms
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-[var(--text-secondary)]">
                    <p>1. <strong>Cost-Sharing Only:</strong> CabPool connects verified co-travellers and approved drivers. Fares are cash/UPI settled outside the app unless specified.</p>
                    <p>2. <strong>Workspace Isolation:</strong> Organization workspaces enforce their own pickup places, verified email domains, and moderation policies.</p>
                    <p>3. <strong>SaaS Subscriptions:</strong> Organization plans (Free, Pro, Enterprise) are billed in test mode via Razorpay. No card details are stored on CabPool servers.</p>
                </CardContent>
            </Card>
        </div>
    );
}
