import useEmblaCarousel from "embla-carousel-react";
import { Briefcase, CarFront, ChevronLeft, ChevronRight, Users } from "lucide-react";

export function CabCarousel({ cabs, onBook }) {
    const [emblaRef, emblaApi] = useEmblaCarousel({
        align: "start",
        containScroll: "trimSnaps"
    });

    return (
        <div className="space-y-2.5">
            <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Swipe or use arrows to browse cabs</p>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        aria-label="Previous cabs"
                        onClick={() => emblaApi?.scrollPrev()}
                        className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 shadow-2xs hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                        type="button"
                        aria-label="Next cabs"
                        onClick={() => emblaApi?.scrollNext()}
                        className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 shadow-2xs hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                        <ChevronRight className="h-4 w-4" />
                    </button>
                </div>
            </div>

            <div className="overflow-hidden" ref={emblaRef}>
                <div className="flex gap-3.5 pb-1">
                    {cabs.map((cab) => (
                        <div
                            key={cab.id}
                            className="min-w-[275px] flex-1 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md sm:min-w-[300px]"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                                        <CarFront className="h-5 w-5" />
                                    </span>
                                    <div>
                                        <p className="font-bold text-slate-900">{cab.vehicleModel}</p>
                                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{cab.vehicleType}</p>
                                    </div>
                                </div>
                                <span className="rounded-xl bg-indigo-600 px-2.5 py-1 text-sm font-bold text-white shadow-2xs">
                                    ₹{cab.fare}
                                </span>
                            </div>

                            <div className="mt-3 flex items-center gap-4 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                                <span className="inline-flex items-center gap-1.5">
                                    <Users className="h-3.5 w-3.5 text-indigo-500" />
                                    {cab.totalSeats} seats
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                                    {cab.luggageCapacity} bags
                                </span>
                            </div>

                            <div className="mt-3.5 flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => onBook(cab, false)}
                                    className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    Book Private
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onBook(cab, true)}
                                    className="flex-1 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
