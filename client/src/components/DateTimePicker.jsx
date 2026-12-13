import { useMemo } from "react";
import { addDays, format, isSameDay, setHours, setMinutes, startOfDay } from "date-fns";
import { Calendar, Clock } from "lucide-react";

/**
 * Keyboard-accessible, mobile-first date + time picker powered by `date-fns`.
 * Accepts and emits `Date` objects.
 */
export function DateTimePicker({ id, label, value, onChange, minDate = new Date() }) {
    const selected = value instanceof Date ? value : new Date(value);

    const days = useMemo(() => {
        const base = startOfDay(minDate);
        return Array.from({ length: 7 }, (_, i) => addDays(base, i));
    }, [minDate.toDateString()]);

    const timeValue = format(selected, "HH:mm");

    const selectDay = (day) => {
        const next = setMinutes(setHours(day, selected.getHours()), selected.getMinutes());
        onChange(next);
    };

    const handleTimeChange = (e) => {
        const [hh, mm] = e.target.value.split(":").map(Number);
        if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
        const next = setMinutes(setHours(selected, hh), mm);
        onChange(next);
    };

    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                <span>{label}</span>
            </label>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
                {days.map((d, idx) => {
                    const active = isSameDay(d, selected);
                    return (
                        <button
                            key={d.toISOString()}
                            type="button"
                            onClick={() => selectDay(d)}
                            className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-center text-[11px] font-medium transition focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                                active
                                    ? "border-indigo-600 bg-indigo-600 text-white"
                                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            }`}
                        >
                            <div>{idx === 0 ? "Today" : idx === 1 ? "Tmrw" : format(d, "EEE")}</div>
                            <div className="font-semibold">{format(d, "d MMM")}</div>
                        </button>
                    );
                })}
            </div>

            <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                    id={id}
                    type="time"
                    value={timeValue}
                    onChange={handleTimeChange}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <span className="shrink-0 text-[11px] font-medium text-slate-500">IST</span>
            </div>
        </div>
    );
}
