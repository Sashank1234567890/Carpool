export const PLAN_TIERS = {
    FREE: {
        id: "FREE",
        name: "Free",
        priceInr: 0,
        razorpayPlanId: process.env.RAZORPAY_PLAN_FREE || "plan_free",
        limits: {
            maxActiveMembers: 50,
            maxTripsPerMonth: 100,
            maxGroups: 2,
            maxAnnouncements: 5
        },
        features: {
            recurringTrips: false,
            advancedAnalytics: false,
            prioritySupport: false,
            customBranding: true
        }
    },
    PRO: {
        id: "PRO",
        name: "Pro",
        priceInr: 2499,
        razorpayPlanId: process.env.RAZORPAY_PLAN_PRO || "plan_pro_test",
        limits: {
            maxActiveMembers: 500,
            maxTripsPerMonth: 2000,
            maxGroups: 25,
            maxAnnouncements: 50
        },
        features: {
            recurringTrips: true,
            advancedAnalytics: true,
            prioritySupport: false,
            customBranding: true
        }
    },
    ENTERPRISE: {
        id: "ENTERPRISE",
        name: "Enterprise",
        priceInr: 9999,
        razorpayPlanId: process.env.RAZORPAY_PLAN_ENTERPRISE || "plan_enterprise_test",
        limits: {
            maxActiveMembers: 10000,
            maxTripsPerMonth: 50000,
            maxGroups: 500,
            maxAnnouncements: 500
        },
        features: {
            recurringTrips: true,
            advancedAnalytics: true,
            prioritySupport: true,
            customBranding: true
        }
    }
};

export function getPlanConfig(planId = "FREE") {
    return PLAN_TIERS[planId] || PLAN_TIERS.FREE;
}
