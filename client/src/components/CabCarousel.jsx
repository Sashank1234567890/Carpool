import useEmblaCarousel from "embla-carousel-react";
import { Briefcase, ChevronLeft, ChevronRight, Users } from "lucide-react";

export function CabCarousel({ cabs, onBook }) {
    const [emblaRef, emblaApi] = useEmblaCarousel({
        align: "start",
        containScroll: "trimSnaps"
    });

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-end gap-1.5">
                <button
                    type="button"
                    aria-label="Previous cabs"
                    onClick={() => emblaApi?.scrollPrev()}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                    type="button"
                    aria-label="Next cabs"
                    onClick={() => emblaApi?.scrollNext()}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    <ChevronRight className="h-4 w-4" />
                </button>
            </div>

            <div className="overflow-hidden" ref={emblaRef}>
                <div className="flex gap-3">
                    {cabs.map((cab) => (
                        <div
                            key={cab.id}
                            className="min-w-[270px] flex-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:min-w-[300px]"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="font-semibold text-slate-900">{cab.vehicleModel}</p>
                                    <p className="mt-0.5 text-xs font-medium text-slate-500">{cab.vehicleType}</p>
                                </div>
                                <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-sm font-bold text-indigo-700">
                                    ₹{cab.fare}
                                </span>
                            </div>

                            <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-600">
                                <span className="inline-flex items-center gap-1">
                                    <Users className="h-3.5 w-3.5 text-slate-400" />
                                    {cab.totalSeats} seats
                                </span>
                                <span className="inline-flex items-center gap-1">
                                    <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                                    {cab.luggageCapacity} bags
                                </span>
                            </div>

                            <div className="mt-3.5 flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => onBook(cab, false)}
                                    className="flex-1 rounded-lg border border-slate-300 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    Book Private
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onBook(cab, true)}
                                    className="flex-1 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    Book Shareable
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
