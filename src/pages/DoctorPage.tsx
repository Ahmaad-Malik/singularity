import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarOff,
  CheckCircle2,
  CircleDashed,
  History,
  Lock,
  Stethoscope,
} from "lucide-react";
import type { UserSession } from "../../shared/contracts.ts";
import { ClinicHeader } from "../components/ClinicHeader.tsx";
import {
  type DoctorScheduleResponse,
  fetchDoctorSchedule,
  formatDateLabelPKT,
  formatShortDateTimePKT,
} from "../lib/api.ts";

interface DoctorPageProps {
  clinicName: string;
  clinicToday: string;
  user: UserSession;
  onLogout: () => void;
}

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function DoctorPage({
  clinicName,
  clinicToday,
  user,
  onLogout,
}: DoctorPageProps) {
  const [startDate, setStartDate] = useState(clinicToday);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [data, setData] = useState<DoctorScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDoctorSchedule({ date: startDate, days: 7 });
      setData(res);
      setSelectedDayIndex(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load doctor schedule.",
      );
    } finally {
      setLoading(false);
    }
  }, [startDate]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const activeDay = data?.days[selectedDayIndex] ?? null;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)]">
      <ClinicHeader
        clinicName={clinicName}
        clinicToday={clinicToday}
        user={user}
        onLogout={onLogout}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 md:p-6 space-y-6">
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-4 text-xs text-[var(--status-critical)]"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {data && (
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)]">
                <Stethoscope className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-[var(--text-primary)]">
                  {data.doctor.name}
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  {data.doctor.speciality} ·{" "}
                  {data.doctor.workingDays
                    .map((d) => WEEKDAY_NAMES[d - 1])
                    .join(", ")}{" "}
                  ·{" "}
                  <span className="mono tabular">
                    {data.doctor.startTime}–{data.doctor.endTime} PKT
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="doctor-start-date"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Week starting
              </label>
              <input
                id="doctor-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          </section>
        )}

        {/* 7-day strip + 30-min Slot Grid */}
        {loading ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-xs text-[var(--text-secondary)]">
            Loading 30-minute schedule grid...
          </div>
        ) : (
          data && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
              <div className="flex flex-wrap gap-2">
                {data.days.map((day, idx) => {
                  const bookedCount = day.slots.filter(
                    (s) => s.status === "BOOKED",
                  ).length;
                  const isSelected = idx === selectedDayIndex;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setSelectedDayIndex(idx)}
                      className={
                        isSelected
                          ? "px-3 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] text-left transition-colors cursor-pointer"
                          : "px-3 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-left transition-colors cursor-pointer"
                      }
                    >
                      <p className="text-xs font-semibold">
                        {formatDateLabelPKT(day.date)}
                      </p>
                      <p
                        className={`mono tabular text-[11px] ${isSelected ? "opacity-90" : "text-[var(--text-muted)]"}`}
                      >
                        {!day.isClinicOpen
                          ? "Closed"
                          : !day.isDoctorWorking
                            ? "Off day"
                            : `${bookedCount} booked`}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeDay && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {activeDay.dateLabel}
                    </h2>
                    <span className="mono text-xs text-[var(--text-muted)]">
                      30-minute slots
                    </span>
                  </div>

                  {!activeDay.isClinicOpen && (
                    <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-secondary)]">
                      <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        ShifaCare Family Clinic is closed on weekends.
                      </span>
                    </div>
                  )}

                  {activeDay.isClinicOpen && !activeDay.isDoctorWorking && (
                    <div className="flex items-center gap-2 rounded-lg border border-[var(--status-watch)] bg-[var(--status-watch-bg)] p-3 text-xs text-[var(--status-watch)]">
                      <CalendarOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {data.doctor.name} is not scheduled to see patients on{" "}
                        {activeDay.dateLabel}.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeDay.slots.map((slot) => (
                      <div
                        key={slot.startTime}
                        className={
                          slot.status === "BOOKED"
                            ? "rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] p-3.5 space-y-1.5"
                            : "rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-1.5"
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="mono tabular text-sm font-semibold text-[var(--text-primary)]">
                            {slot.timeLabel} PKT
                          </span>
                          {slot.status === "BOOKED" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>BOOKED</span>
                            </span>
                          ) : slot.status === "FREE" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)]">
                              <CircleDashed className="w-3 h-3" aria-hidden="true" />
                              <span>FREE</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--surface)] text-[var(--text-muted)]">
                              <CalendarOff className="w-3 h-3" aria-hidden="true" />
                              <span>{slot.status}</span>
                            </span>
                          )}
                        </div>

                        {slot.appointment ? (
                          <div className="text-xs">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {slot.appointment.patientName}
                            </p>
                            <p className="text-[var(--text-secondary)]">
                              {slot.appointment.reason}
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-[var(--text-muted)]">
                            {slot.status === "FREE"
                              ? "Available for patient booking"
                              : "Unavailable"}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )
        )}

        {/* Recent change logs scoped to this doctor */}
        {data && (
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent schedule updates ({data.changeLogs.length})
              </h2>
            </div>

            {data.changeLogs.length === 0 ? (
              <div className="p-5 text-xs text-[var(--text-secondary)]">
                No patient reschedules or bookings recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {data.changeLogs.map((log) => (
                  <li
                    key={log.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[var(--accent)] mr-2">
                        {log.action}
                      </span>
                      <span className="font-medium text-[var(--text-primary)]">
                        {log.patientName ?? log.actorEmail}
                      </span>
                      <p className="text-[var(--text-secondary)] mt-0.5">
                        {log.note}
                      </p>
                    </div>
                    <div className="mono tabular text-[11px] text-[var(--text-muted)]">
                      {log.newStart
                        ? formatShortDateTimePKT(log.newStart)
                        : log.oldStart
                          ? formatShortDateTimePKT(log.oldStart)
                          : ""}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
