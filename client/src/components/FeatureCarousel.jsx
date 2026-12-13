import useEmblaCarousel from "embla-carousel-react";
import { IndianRupee, Lock, MapPin, ShieldCheck } from "lucide-react";

const HIGHLIGHTS = [
    {
        icon: IndianRupee,
        title: "Exact Rupee Split",
        desc: "Leftover rupees are distributed fairly so fares always add up to the exact total.",
        accent: "bg-indigo-50 text-indigo-600"
    },
    {
        icon: ShieldCheck,
        title: "Verified College Badges",
        desc: "Indian .ac.in / .edu.in students verify via OTP and can filter student-only rides.",
        accent: "bg-emerald-50 text-emerald-600"
    },
    {
        icon: Lock,
        title: "Location & Phone Privacy",
        desc: "Exact cab GPS & phone numbers are shared only with accepted trip members.",
        accent: "bg-violet-50 text-violet-600"
    },
    {
        icon: MapPin,
        title: "Smart Overlap Matching",
        desc: "Ranked by time overlap (60%), same pickup (25%), and confirmed members (15%).",
        accent: "bg-amber-50 text-amber-600"
    }
];

export function FeatureCarousel() {
    const [emblaRef] = useEmblaCarousel({ align: "start", dragFree: true });

    return (
        <div className="overflow-hidden" ref={emblaRef}>
            <div className="flex gap-2.5">
                {HIGHLIGHTS.map((item) => {
                    const Icon = item.icon;
                    return (
                        <div
                            key={item.title}
                            className="min-w-[220px] flex-1 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs"
                        >
                            <div className="flex items-center gap-2">
                                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.accent}`}>
                                    <Icon className="h-4 w-4" />
                                </span>
                                <p className="text-xs font-bold text-slate-900">{item.title}</p>
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{item.desc}</p>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
