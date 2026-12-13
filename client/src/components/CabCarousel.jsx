import { Link } from "react-router";
import { Briefcase, CheckCircle2, MapPin, Star, Users } from "lucide-react";

export function CabCarousel({ cabs, onBook }) {
    return (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cabs.map((cab) => {
                const fallbackImg = cab.vehicleType === "SUV" ? "/images/cab-suv.jpg" : "/images/cab-sedan.jpg";
                const imgSrc = cab.photoUrl || fallbackImg;
                const rating = cab.driver?.ratingCount > 0 ? cab.driver.ratingAverage.toFixed(1) : "New";
                return (
                    <div
                        key={cab.id}
                        className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm transition hover:border-indigo-300 hover:shadow-md"
                    >
                        <Link to={`/cabs/${cab.id}`} className="block">
                            <div className="relative h-32 w-full overflow-hidden bg-slate-100">
                                <img
                                    src={imgSrc}
                                    loading="lazy"
                                    alt={`${cab.vehicleModel} (${cab.vehicleType})`}
                                    className="h-full w-full object-cover transition duration-300 hover:scale-105"
                                />
                                <span className="absolute right-2.5 top-2.5 rounded-xl bg-slate-900/85 px-2.5 py-1 text-xs font-bold text-white backdrop-blur">
                                    ₹{cab.fare}
                                </span>
                                <span className="absolute left-2.5 top-2.5 rounded-lg bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 backdrop-blur">
                                    {cab.vehicleType}{cab.color ? ` • ${cab.color}` : ""}
                                </span>
                            </div>
                        </Link>

                        <div className="p-3.5">
                            <div className="flex items-start justify-between gap-2">
                                <Link to={`/cabs/${cab.id}`} className="font-bold text-slate-900 hover:text-indigo-600">
                                    {cab.vehicleModel}
                                </Link>
                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-700">
                                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                    {rating}
                                </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                                {cab.driver?.avatarUrl && (
                                    <img src={cab.driver.avatarUrl} loading="lazy" alt="" className="h-4 w-4 rounded-full object-cover" />
                                )}
                                <MapPin className="h-3 w-3 shrink-0 text-indigo-500" />
                                <span className="truncate">{cab.areaName || "Delhi NCR"} • {cab.driver?.name || "Driver"}</span>
                                {cab.driver?.photoVerified && (
                                    <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" title="Photo verified" />
                                )}
                            </div>

                            <div className="mt-2.5 flex items-center gap-4 text-xs font-medium text-slate-600">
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
                                <Link
                                    to={`/cabs/${cab.id}`}
                                    className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                    Details
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => onBook(cab, true)}
                                    className="flex-1 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
                                >
                                    Quick Book
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
