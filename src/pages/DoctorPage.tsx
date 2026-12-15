import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CalendarOff,
  CheckCircle2,
  CircleDashed,
  History,
  LayoutGrid,
  Lock,
  User,
  Users,
  XCircle,
} from "lucide-react";
import type {
  DoctorAppointmentView,
  UserSession,
} from "../../shared/contracts.ts";
import { AppShell, type NavItem } from "../components/AppShell.tsx";
import {
  ClinicCalendar,
  type DoctorCalendarDayStat,
} from "../components/ClinicCalendar.tsx";
import {
  type DoctorScheduleResponse,
  extractDateYmdPKT,
  fetchDoctorSchedule,
  formatDateLabelPKT,
  formatFullDateTimePKT,
  formatShortDateTimePKT,
  getInitials,
} from "../lib/api.ts";

interface DoctorPageProps {
  clinicName: string;
  clinicToday: string;
  user: UserSession;
  onLogout: () => void;
}

type DoctorTab =
  | "dashboard"
  | "appointments"
  | "patients"
  | "changelog"
  | "profile";

type AppointmentFilter = "All" | "Booked" | "Cancelled";

const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function DoctorPage({
  clinicName,
  clinicToday,
  user,
  onLogout,
}: DoctorPageProps) {
  const [activeTab, setActiveTab] = useState<DoctorTab>("dashboard");
  const [startDate, setStartDate] = useState(clinicToday);
  const [calendarMonth, setCalendarMonth] = useState(() =>
    clinicToday.slice(0, 7),
  );
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [data, setData] = useState<DoctorScheduleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const [apptFilter, setApptFilter] = useState<AppointmentFilter>("All");
  const [selectedAppt, setSelectedAppt] =
    useState<DoctorAppointmentView | null>(null);

  const loadSchedule = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDoctorSchedule({ date: startDate, days: 7 });
      if (seq !== requestSeqRef.current) return;
      setData(res);
      setSelectedDayIndex(0);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(
        err instanceof Error ? err.message : "Unable to load doctor schedule.",
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [startDate]);

  useEffect(() => {
    void loadSchedule();
  }, [loadSchedule]);

  const activeDay = data?.days[selectedDayIndex] ?? null;

  const calendarStats = useMemo(() => {
    const map: Record<string, DoctorCalendarDayStat> = {};
    if (!data) return map;
    for (const day of data.days) {
      map[day.date] = {
        booked: day.slots.filter((s) => s.status === "BOOKED").length,
        isClinicOpen: day.isClinicOpen,
        isDoctorWorking: day.isDoctorWorking,
        loaded: true,
      };
    }
    return map;
  }, [data]);

  const kpis = useMemo(() => {
    if (!data) {
      return { bookedWeek: 0, totalOpenWeek: 0, freeWeek: 0, bookedToday: 0 };
    }
    let bookedWeek = 0;
    let totalOpenWeek = 0;
    let freeWeek = 0;
    let bookedToday = 0;

    for (const day of data.days) {
      const dayBooked = day.slots.filter((s) => s.status === "BOOKED").length;
      const dayFree = day.slots.filter((s) => s.status === "FREE").length;
      bookedWeek += dayBooked;
      freeWeek += dayFree;
      if (day.isClinicOpen && day.isDoctorWorking) {
        totalOpenWeek += dayBooked + dayFree;
      }
      if (day.date === clinicToday) {
        bookedToday = dayBooked;
      }
    }
    if (
      !data.days.some((d) => d.date === clinicToday) &&
      data.appointments.length > 0
    ) {
      bookedToday = data.appointments.filter(
        (a) =>
          a.status === "BOOKED" &&
          extractDateYmdPKT(a.startTime) === clinicToday,
      ).length;
    }

    return { bookedWeek, totalOpenWeek, freeWeek, bookedToday };
  }, [data, clinicToday]);

  const chartStats = useMemo(() => {
    if (!data) return { maxSlots: 6, busiestIdx: -1 };
    let maxSlots = 0;
    let busiestIdx = -1;
    let highestBooked = 0;
    data.days.forEach((day, idx) => {
      const booked = day.slots.filter((s) => s.status === "BOOKED").length;
      const capacity = day.slots.filter(
        (s) => s.status === "BOOKED" || s.status === "FREE",
      ).length;
      if (capacity > maxSlots) maxSlots = capacity;
      if (booked > highestBooked) {
        highestBooked = booked;
        busiestIdx = idx;
      }
    });
    return { maxSlots: Math.max(maxSlots, 6), busiestIdx };
  }, [data]);

  const activeBookedCount = useMemo(
    () =>
      data?.appointments.filter((a) => a.status === "BOOKED").length ?? 0,
    [data],
  );

  const filteredAppointments = useMemo(() => {
    if (!data) return [];
    if (apptFilter === "All") return data.appointments;
    const target = apptFilter === "Booked" ? "BOOKED" : "CANCELLED";
    return data.appointments.filter((a) => a.status === target);
  }, [data, apptFilter]);

  const patientRecords = useMemo(() => {
    if (!data) return [];
    const byEmail = new Map<
      string,
      {
        email: string;
        name: string;
        total: number;
        active: number;
        latestStart: string;
      }
    >();
    for (const appt of data.appointments) {
      const existing = byEmail.get(appt.patientEmail);
      if (!existing) {
        byEmail.set(appt.patientEmail, {
          email: appt.patientEmail,
          name: appt.patientName,
          total: 1,
          active: appt.status === "BOOKED" ? 1 : 0,
          latestStart: appt.startTime,
        });
      } else {
        existing.total += 1;
        if (appt.status === "BOOKED") existing.active += 1;
        if (appt.startTime > existing.latestStart) {
          existing.latestStart = appt.startTime;
        }
      }
    }
    return Array.from(byEmail.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [data]);

  const handleCalendarSelect = (ymd: string) => {
    if (!data) return;
    const idx = data.days.findIndex((d) => d.date === ymd);
    if (idx !== -1) {
      setSelectedDayIndex(idx);
    } else {
      setStartDate(ymd);
    }
  };

  const navItems: NavItem[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
    {
      id: "appointments",
      label: "Appointments",
      icon: Calendar,
      count: activeBookedCount,
    },
    { id: "patients", label: "Patients", icon: Users },
    {
      id: "changelog",
      label: "Change log",
      icon: History,
      count: data?.changeLogs.length,
    },
    { id: "profile", label: "Profile", icon: User },
  ];

  const pageTitles: Record<DoctorTab, string> = {
    dashboard: "Schedule overview",
    appointments: "Appointments",
    patients: "Patients",
    changelog: "Schedule change log",
    profile: "Doctor profile",
  };

  return (
    <AppShell
      clinicName={clinicName}
      clinicToday={clinicToday}
      portalLabel="Doctor portal"
      pageTitle={pageTitles[activeTab]}
      user={user}
      navItems={navItems}
      activeNav={activeTab}
      onSelectNav={(id) => setActiveTab(id as DoctorTab)}
      onLogout={onLogout}
    >
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-4 text-xs text-[var(--status-critical)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === "dashboard" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                {data?.doctor.name ?? user.name}
              </h1>
              {data && (
                <p className="text-sm text-[var(--text-secondary)]">
                  {data.doctor.speciality} ·{" "}
                  {data.doctor.workingDays
                    .map((d) => WEEKDAY_NAMES[d - 1])
                    .join(", ")}{" "}
                  ·{" "}
                  <span className="mono tabular">
                    {data.doctor.startTime}–{data.doctor.endTime} PKT
                  </span>
                </p>
              )}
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
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (next) setCalendarMonth(next.slice(0, 7));
                }}
                className="h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)] mono tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Booked (7 days)
              </p>
              <p className="text-3xl font-medium mono tabular text-[var(--text-primary)]">
                {kpis.bookedWeek}
              </p>
              <p className="text-xs text-[var(--text-muted)] mono tabular">
                {kpis.totalOpenWeek} total slots
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Open slots (7 days)
              </p>
              <p className="text-3xl font-medium mono tabular text-[var(--accent)]">
                {kpis.freeWeek}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                30-minute visits
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
              <p className="text-xs text-[var(--text-secondary)]">
                Scheduled today
              </p>
              <p className="text-3xl font-medium mono tabular text-[var(--text-primary)]">
                {kpis.bookedToday}
              </p>
              <p className="text-xs text-[var(--text-muted)] mono tabular">
                {formatDateLabelPKT(clinicToday)}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-xs text-[var(--text-secondary)]">
              Loading 30-minute schedule grid...
            </div>
          ) : (
            data && (
              <>
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-6 items-start">
                  <ClinicCalendar
                    month={calendarMonth}
                    onChangeMonth={setCalendarMonth}
                    clinicToday={clinicToday}
                    selectedDate={activeDay?.date ?? null}
                    onSelectDate={handleCalendarSelect}
                    mode="doctor"
                    dayStats={calendarStats}
                    workingDays={data.doctor.workingDays}
                  />

                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
                    <div className="space-y-1">
                      <h2 className="text-base font-medium text-[var(--text-primary)]">
                        7-day bookings
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Booked appointments per day
                      </p>
                    </div>

                    <div className="grid grid-cols-[24px_1fr] gap-2 pt-2">
                      <div className="h-44 flex flex-col justify-between text-right mono tabular text-xs text-[var(--text-muted)]">
                        <span>{chartStats.maxSlots}</span>
                        <span>{Math.round(chartStats.maxSlots / 2)}</span>
                        <span>0</span>
                      </div>

                      <div className="h-44 border-b border-[var(--border-strong)] relative grid grid-cols-7 gap-2 items-end px-1">
                        <div
                          className="absolute inset-x-0 top-0 border-t border-dashed border-[var(--border)] pointer-events-none"
                          aria-hidden="true"
                        />
                        <div
                          className="absolute inset-x-0 top-1/2 border-t border-dashed border-[var(--border)] pointer-events-none"
                          aria-hidden="true"
                        />

                        {data.days.map((day, idx) => {
                          const booked = day.slots.filter(
                            (s) => s.status === "BOOKED",
                          ).length;
                          const pct =
                            booked > 0
                              ? Math.max(
                                  Math.round((booked / chartStats.maxSlots) * 100),
                                  10,
                                )
                              : 4;
                          const isSelected = idx === selectedDayIndex;
                          const isAccent =
                            isSelected ||
                            (selectedDayIndex < 0 && idx === chartStats.busiestIdx);
                          return (
                            <button
                              key={day.date}
                              type="button"
                              onClick={() => setSelectedDayIndex(idx)}
                              aria-label={`${formatDateLabelPKT(day.date)}: ${booked} booked`}
                              title={`${formatDateLabelPKT(day.date)}: ${booked} booked`}
                              className="h-full flex flex-col justify-end items-center group cursor-pointer"
                            >
                              <span className="mono tabular text-[11px] text-[var(--text-muted)] mb-1">
                                {booked > 0 ? booked : ""}
                              </span>
                              <span
                                style={{ height: `${pct}%` }}
                                className={`w-full max-w-[32px] rounded-t-md transition-colors ${
                                  isAccent
                                    ? "bg-[var(--accent)]"
                                    : booked > 0
                                      ? "bg-[#9BB5A6] group-hover:bg-[var(--accent)]"
                                      : "bg-[var(--surface-subtle)] group-hover:bg-[var(--border-strong)]"
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>

                      <div />
                      <div className="grid grid-cols-7 gap-2 text-center px-1">
                        {data.days.map((day, idx) => {
                          const labelParts = formatDateLabelPKT(day.date).split(" ");
                          const isSelected = idx === selectedDayIndex;
                          return (
                            <div key={day.date} className="space-y-0.5">
                              <span
                                className={`block text-xs ${
                                  isSelected
                                    ? "font-medium text-[var(--accent)]"
                                    : "text-[var(--text-muted)]"
                                }`}
                              >
                                {labelParts[0]}
                              </span>
                              <span
                                className={`block mono tabular text-xs ${
                                  isSelected
                                    ? "font-medium text-[var(--text-primary)]"
                                    : "text-[var(--text-secondary)]"
                                }`}
                              >
                                {labelParts[1]}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                </div>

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
                          <p className="text-xs font-medium">
                            {formatDateLabelPKT(day.date)}
                          </p>
                          <p
                            className={`mono tabular text-xs ${
                              isSelected
                                ? "opacity-90"
                                : "text-[var(--text-muted)]"
                            }`}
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
                    <div className="space-y-4 pt-2 border-t border-[var(--border)]">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-medium text-[var(--text-primary)]">
                          {activeDay.dateLabel}
                        </h2>
                        <span className="mono text-xs text-[var(--text-muted)]">
                          30-minute slots
                        </span>
                      </div>

                      {!activeDay.isClinicOpen && (
                        <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-xs text-[var(--text-secondary)]">
                          <Lock className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                          <span>
                            ShifaCare Family Clinic is closed on weekends
                          </span>
                        </div>
                      )}

                      {activeDay.isClinicOpen && !activeDay.isDoctorWorking && (
                        <div className="flex items-center gap-2 rounded-lg border border-[var(--status-watch)] bg-[var(--status-watch-bg)] p-3 text-xs text-[var(--status-watch)]">
                          <CalendarOff
                            className="w-4 h-4 shrink-0"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>
                            {data.doctor.name} is not scheduled to see patients on{" "}
                            {activeDay.dateLabel}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {activeDay.slots.map((slot) => (
                          <div
                            key={slot.startTime}
                            className={
                              slot.status === "BOOKED"
                                ? "rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] p-4 space-y-2"
                                : "rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-2"
                            }
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="mono tabular text-sm font-medium text-[var(--text-primary)]">
                                {slot.timeLabel} PKT
                              </span>
                              {slot.status === "BOOKED" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                                  <CheckCircle2
                                    className="w-4 h-4"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                  <span>Booked</span>
                                </span>
                              ) : slot.status === "FREE" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)]">
                                  <CircleDashed
                                    className="w-4 h-4"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                  <span>Free</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--surface)] text-[var(--text-muted)]">
                                  <CalendarOff
                                    className="w-4 h-4"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {slot.status === "OFF_DAY"
                                      ? "Off day"
                                      : "Closed"}
                                  </span>
                                </span>
                              )}
                            </div>

                            {slot.appointment ? (
                              <div className="text-xs space-y-0.5">
                                <p className="font-medium text-[var(--text-primary)]">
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
              </>
            )
          )}
        </div>
      )}

      {activeTab === "appointments" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Appointments
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Scheduled and cancelled visits for {data?.doctor.name ?? user.name}
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter appointments"
              className="inline-flex p-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] gap-1"
            >
              {(["All", "Booked", "Cancelled"] as AppointmentFilter[]).map(
                (opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={apptFilter === opt}
                    onClick={() => setApptFilter(opt)}
                    className={
                      apptFilter === opt
                        ? "h-8 px-3 rounded-md text-xs font-medium bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] cursor-pointer"
                        : "h-8 px-3 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    }
                  >
                    {opt}
                  </button>
                ),
              )}
            </div>
          </div>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            {loading ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                Loading appointments...
              </div>
            ) : filteredAppointments.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                No appointments match this filter
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                      <th className="py-2 px-4 font-medium">
                        Date and time (PKT)
                      </th>
                      <th className="py-2 px-4 font-medium">Patient</th>
                      <th className="py-2 px-4 font-medium">Reason</th>
                      <th className="py-2 px-4 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredAppointments.map((appt) => {
                      const active = selectedAppt?.id === appt.id;
                      return (
                        <tr
                          key={appt.id}
                          onClick={() => setSelectedAppt(appt)}
                          className={`transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--accent-soft)]"
                              : "hover:bg-[var(--surface-raised)]"
                          }`}
                        >
                          <td className="py-3 px-4 mono tabular font-medium text-[var(--text-primary)] whitespace-nowrap">
                            {formatShortDateTimePKT(appt.startTime)}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[var(--text-primary)]">
                              {appt.patientName}
                            </p>
                            <p className="mono text-xs text-[var(--text-muted)]">
                              {appt.patientEmail}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-[var(--text-secondary)]">
                            {appt.reason}
                          </td>
                          <td className="py-3 px-4">
                            {appt.status === "BOOKED" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                                <CheckCircle2
                                  className="w-4 h-4"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                                <span>Booked</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-muted)]">
                                <XCircle
                                  className="w-4 h-4"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                                <span>Cancelled</span>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selectedAppt && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    {selectedAppt.patientName}
                  </h2>
                  <p className="mono text-xs text-[var(--text-muted)]">
                    {selectedAppt.patientEmail}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAppt(null)}
                  className="h-8 px-3 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  Close detail
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">
                    Scheduled time
                  </span>
                  <span className="block mono tabular font-medium text-[var(--text-primary)]">
                    {formatFullDateTimePKT(selectedAppt.startTime)}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">Status</span>
                  <span className="block font-medium text-[var(--text-primary)]">
                    {selectedAppt.status === "BOOKED" ? "Booked" : "Cancelled"}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">Reason</span>
                  <span className="block font-medium text-[var(--text-primary)]">
                    {selectedAppt.reason}
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === "patients" && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              Patients
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Patients with scheduled or past appointments with{" "}
              {data?.doctor.name ?? user.name}
            </p>
          </div>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            {loading ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                Loading patient records...
              </div>
            ) : patientRecords.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                No patient appointments recorded yet
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                      <th className="py-2 px-4 font-medium">Patient</th>
                      <th className="py-2 px-4 font-medium">Latest slot (PKT)</th>
                      <th className="py-2 px-4 font-medium text-right">
                        Active bookings
                      </th>
                      <th className="py-2 px-4 font-medium text-right">
                        Total visits
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {patientRecords.map((rec) => (
                      <tr key={rec.email} className="hover:bg-[var(--surface-raised)]">
                        <td className="py-3 px-4">
                          <p className="font-medium text-[var(--text-primary)]">
                            {rec.name}
                          </p>
                          <p className="mono text-xs text-[var(--text-muted)]">
                            {rec.email}
                          </p>
                        </td>
                        <td className="py-3 px-4 mono tabular text-[var(--text-primary)]">
                          {formatShortDateTimePKT(rec.latestStart)}
                        </td>
                        <td className="py-3 px-4 mono tabular text-right font-medium text-[var(--accent)]">
                          {rec.active}
                        </td>
                        <td className="py-3 px-4 mono tabular text-right text-[var(--text-secondary)]">
                          {rec.total}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "changelog" && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              Schedule change log
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Recent bookings, reschedules, and cancellations for{" "}
              {data?.doctor.name ?? user.name}
            </p>
          </div>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            {!data || data.changeLogs.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                No patient reschedules or bookings recorded yet
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {data.changeLogs.map((log) => (
                  <li
                    key={log.id}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent)]">
                          {log.action === "BOOKED"
                            ? "Booked"
                            : log.action === "RESCHEDULED"
                              ? "Rescheduled"
                              : "Cancelled"}
                        </span>
                        <span className="font-medium text-[var(--text-primary)]">
                          {log.patientName ?? log.actorEmail}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{log.note}</p>
                    </div>
                    <div className="mono tabular text-xs text-[var(--text-muted)]">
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
        </div>
      )}

      {activeTab === "profile" && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              Doctor profile
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Clinic schedule and account details
            </p>
          </div>

          {data && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 max-w-2xl space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-sm font-medium mono shrink-0">
                  {getInitials(data.doctor.name)}
                </div>
                <div>
                  <h2 className="text-lg font-medium text-[var(--text-primary)]">
                    {data.doctor.name}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)]">
                    {data.doctor.speciality}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">Email</span>
                  <span className="block mono font-medium text-[var(--text-primary)]">
                    {user.email}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">
                    Working days
                  </span>
                  <span className="block font-medium text-[var(--text-primary)]">
                    {data.doctor.workingDays
                      .map((d) => WEEKDAY_NAMES[d - 1])
                      .join(", ")}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">
                    Clinic hours (PKT)
                  </span>
                  <span className="block mono tabular font-medium text-[var(--text-primary)]">
                    {data.doctor.startTime} – {data.doctor.endTime}
                  </span>
                </div>
                <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                  <span className="block text-[var(--text-muted)]">
                    Slot duration
                  </span>
                  <span className="block mono tabular font-medium text-[var(--text-primary)]">
                    {data.doctor.slotMinutes} minutes
                  </span>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
