import { ChevronLeft, ChevronRight } from "lucide-react";
import { formatDateLabelPKT, formatMonthYearUTC, shiftMonthYm } from "../lib/api.ts";

export interface DoctorCalendarDayStat {
  booked: number;
  isClinicOpen: boolean;
  isDoctorWorking: boolean;
  loaded?: boolean;
}

interface ClinicCalendarProps {
  month: string;
  onChangeMonth: (nextMonth: string) => void;
  clinicToday: string;
  selectedDate: string | null;
  onSelectDate: (ymd: string) => void;
  mode: "patient" | "doctor";
  bookedDates?: Set<string>;
  dayStats?: Record<string, DoctorCalendarDayStat>;
  workingDays?: number[];
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function ClinicCalendar({
  month,
  onChangeMonth,
  clinicToday,
  selectedDate,
  onSelectDate,
  mode,
  bookedDates,
  dayStats,
  workingDays,
}: ClinicCalendarProps) {
  const [yr, mon] = month.split("-").map(Number);
  const firstDay = new Date(Date.UTC(yr, mon - 1, 1));
  const daysInMonth = new Date(Date.UTC(yr, mon, 0)).getUTCDate();
  const startOffset = (firstDay.getUTCDay() + 6) % 7;
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  return (
    <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-base font-medium text-[var(--text-primary)]">
          {formatMonthYearUTC(month)}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => onChangeMonth(shiftMonthYm(month, -1))}
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] flex items-center justify-center text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => onChangeMonth(shiftMonthYm(month, 1))}
            className="w-8 h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] flex items-center justify-center text-[var(--text-secondary)] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1 text-xs text-[var(--text-muted)]">
            {day}
          </div>
        ))}

        {Array.from({ length: totalCells }, (_, idx) => {
          const dayNum = idx - startOffset + 1;
          if (dayNum < 1 || dayNum > daysInMonth) {
            return <div key={`empty-${idx}`} aria-hidden="true" />;
          }

          const ymd = `${month}-${String(dayNum).padStart(2, "0")}`;
          const isToday = ymd === clinicToday;
          const isSelected = ymd === selectedDate;
          const weekdayIso = ((idx % 7) + 1); // 1=Mon .. 7=Sun
          const isWeekend = weekdayIso === 6 || weekdayIso === 7;

          const hasPatientBooking = mode === "patient" && (bookedDates?.has(ymd) ?? false);
          const stat = mode === "doctor" ? dayStats?.[ymd] : undefined;
          const isDoctorWorking =
            stat?.isDoctorWorking ?? (workingDays ? workingDays.includes(weekdayIso) : !isWeekend);
          const isClinicOpen = stat?.isClinicOpen ?? !isWeekend;

          let subLabel = "";
          if (mode === "doctor") {
            if (!isClinicOpen) {
              subLabel = "Closed";
            } else if (!isDoctorWorking) {
              subLabel = "Off";
            } else if (stat?.loaded) {
              subLabel = String(stat.booked);
            } else {
              subLabel = "Open";
            }
          }

          return (
            <button
              key={ymd}
              type="button"
              onClick={() => onSelectDate(ymd)}
              aria-label={formatDateLabelPKT(ymd)}
              aria-pressed={isSelected}
              className={
                isSelected
                  ? `${mode === "doctor" ? "h-12" : "h-10"} rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] flex flex-col items-center justify-center gap-0.5 text-xs font-medium mono tabular transition-colors cursor-pointer`
                  : isToday
                    ? `${mode === "doctor" ? "h-12" : "h-10"} rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] flex flex-col items-center justify-center gap-0.5 text-xs font-medium mono tabular transition-colors cursor-pointer`
                    : isWeekend
                      ? `${mode === "doctor" ? "h-12" : "h-10"} rounded-lg bg-[var(--surface-raised)] text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] flex flex-col items-center justify-center gap-0.5 text-xs mono tabular transition-colors cursor-pointer`
                      : `${mode === "doctor" ? "h-12" : "h-10"} rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-raised)] flex flex-col items-center justify-center gap-0.5 text-xs mono tabular transition-colors cursor-pointer`
              }
            >
              <span>{dayNum}</span>
              {mode === "patient" && hasPatientBooking && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSelected ? "bg-[var(--accent-contrast)]" : "bg-[var(--accent)]"
                  }`}
                  aria-hidden="true"
                />
              )}
              {mode === "doctor" && (
                <span
                  className={`text-[10px] leading-none ${
                    isSelected
                      ? "text-[var(--accent-contrast)] opacity-90"
                      : stat?.loaded && stat.booked > 0
                        ? "text-[var(--accent)] font-medium"
                        : "text-[var(--text-muted)]"
                  }`}
                >
                  {subLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]" />
          <span>Today</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
          <span>{mode === "patient" ? "Booked appointment" : "Selected day"}</span>
        </span>
        {mode === "doctor" && (
          <span className="inline-flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-strong)]" />
            <span>Closed or off day</span>
          </span>
        )}
      </div>
    </section>
  );
}
