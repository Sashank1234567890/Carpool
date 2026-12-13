import useEmblaCarousel from "embla-carousel-react";
import { Briefcase, ChevronLeft, ChevronRight, Users } from "lucide-react";

export function CabCarousel({ cabs, onBook }) {
    const [emblaRef, emblaApi] = useEmblaCarousel({
        align: "start",
        containScroll: "trimSnaps"
    });

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Swipe or use arrows to choose a cab</p>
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
                <div className="flex gap-3 pb-1">
                    {cabs.map((cab) => {
                        const imgSrc = cab.vehicleType === "SUV" ? "/images/cab-suv.jpg" : "/images/cab-sedan.jpg";
                        return (
                            <div
                                key={cab.id}
                                className="min-w-[265px] flex-1 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:border-indigo-200 hover:shadow-md sm:min-w-[285px]"
                            >
                                <div className="relative h-32 w-full overflow-hidden bg-slate-100">
                                    <img
                                        src={imgSrc}
                                        alt={`${cab.vehicleModel} (${cab.vehicleType})`}
                                        className="h-full w-full object-cover"
                                    />
                                    <span className="absolute right-2.5 top-2.5 rounded-xl bg-slate-900/85 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
                                        ₹{cab.fare}
                                    </span>
                                    <span className="absolute left-2.5 top-2.5 rounded-lg bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 backdrop-blur">
                                        {cab.vehicleType}
                                    </span>
                                </div>

                                <div className="p-3.5">
                                    <p className="font-bold text-slate-900">{cab.vehicleModel}</p>
                                    <div className="mt-2 flex items-center gap-4 text-xs font-medium text-slate-600">
                                        <span className="inline-flex items-center gap-1">
                                            <Users className="h-3.5 w-3.5 text-indigo-500" />
                                            {cab.totalSeats} seats
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                                            {cab.luggageCapacity} bags
                                        </span>
                                    </div>

                                    <div className="mt-3 flex gap-2">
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
                                            Shareable
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
