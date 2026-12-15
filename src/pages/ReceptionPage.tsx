import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  History,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import type {
  AdminAppointmentView,
  ChangeLogView,
  Doctor,
  SlotOccupancySummary,
  UserSession,
} from "../../shared/contracts.ts";
import { AppShell, type NavItem } from "../components/AppShell.tsx";
import { ConfirmDialog } from "../components/ConfirmDialog.tsx";
import {
  fetchAdminAppointments,
  formatDateLabelPKT,
  formatShortDateTimePKT,
  maskEmail,
  maskName,
  resetAdminDemo,
} from "../lib/api.ts";

interface ReceptionPageProps {
  clinicName: string;
  clinicToday: string;
  doctors: Doctor[];
  user: UserSession;
  onLogout: () => void;
}

type ReceptionTab = "schedule" | "occupancy" | "history";

export function ReceptionPage({
  clinicName,
  clinicToday,
  doctors,
  user,
  onLogout,
}: ReceptionPageProps) {
  const [activeTab, setActiveTab] = useState<ReceptionTab>("schedule");
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState("");
  const [phiMasked, setPhiMasked] = useState(false);

  const [appointments, setAppointments] = useState<AdminAppointmentView[]>([]);
  const [changeLogs, setChangeLogs] = useState<ChangeLogView[]>([]);
  const [slotSummary, setSlotSummary] = useState<SlotOccupancySummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadAdminData = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminAppointments({
        doctorId: doctorId || undefined,
        date: date || undefined,
      });
      if (seq !== requestSeqRef.current) return;
      setAppointments(data.appointments);
      setChangeLogs(data.changeLogs);
      setSlotSummary(data.slotSummary);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load reception schedule data.",
      );
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [doctorId, date]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleResetDemo = async () => {
    setResetting(true);
    setError(null);
    setResetNotice(null);
    try {
      const res = await resetAdminDemo();
      setResetDialogOpen(false);
      setResetNotice(
        `Demo data restored to ${res.appointmentsCount} seeded appointments`,
      );
      await loadAdminData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to reset demo data.",
      );
    } finally {
      setResetting(false);
    }
  };

  const displayPatientName = (name: string) =>
    phiMasked ? maskName(name) : name;
  const displayPatientEmail = (email: string) =>
    phiMasked ? maskEmail(email) : email;

  const stats = useMemo(() => {
    const activeBooked = appointments.filter(
      (a) => a.status === "BOOKED",
    ).length;
    const totalFree = slotSummary.reduce((sum, s) => sum + s.freeSlots, 0);
    return {
      activeBooked,
      totalFree,
      changes: changeLogs.length,
    };
  }, [appointments, slotSummary, changeLogs]);

  const navItems: NavItem[] = [
    {
      id: "schedule",
      label: "Schedule",
      icon: Calendar,
      count: appointments.length,
    },
    {
      id: "occupancy",
      label: "Slot occupancy",
      icon: BarChart3,
      count: slotSummary.length,
    },
    {
      id: "history",
      label: "Change history",
      icon: History,
      count: changeLogs.length,
    },
  ];

  const pageTitles: Record<ReceptionTab, string> = {
    schedule: "Reception schedule",
    occupancy: "Slot occupancy",
    history: "Change history",
  };

  const headerActions = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={loading}
        onClick={() => void loadAdminData()}
        className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
      >
        <RefreshCw
          className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <span>Refresh</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setResetNotice(null);
          setResetDialogOpen(true);
        }}
        className="inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-[var(--ink-panel)] hover:bg-[var(--accent)] text-xs font-semibold text-white transition-colors cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
        <span>Reset demo data</span>
      </button>
    </div>
  );

  return (
    <AppShell
      clinicName={clinicName}
      clinicToday={clinicToday}
      portalLabel="Reception desk"
      pageTitle={pageTitles[activeTab]}
      user={user}
      navItems={navItems}
      activeNav={activeTab}
      onSelectNav={(id) => setActiveTab(id as ReceptionTab)}
      onLogout={onLogout}
      showPhiMaskToggle
      phiMasked={phiMasked}
      onTogglePhiMask={() => setPhiMasked((prev) => !prev)}
    >
      {resetNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--status-optimal)] bg-[var(--status-optimal-bg)] p-3 text-xs font-medium text-[var(--status-optimal)]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{resetNotice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {activeTab === "schedule" && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                Reception desk schedule
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Live clinic appointments, open slots, and reset controls
              </p>
            </div>
            {headerActions}
          </div>

          {/* Unified Horizontal Metric Strip (No 3-Card Row) */}
          <dl className="border-y border-[var(--border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] grid grid-cols-1 sm:grid-cols-3">
            <div className="py-4 sm:pr-6 space-y-1">
              <dt className="text-xs font-medium text-[var(--text-secondary)]">
                Active bookings
              </dt>
              <dd className="font-display text-3xl font-bold mono tabular text-[var(--text-primary)]">
                {stats.activeBooked}
              </dd>
              <p className="text-xs text-[var(--text-muted)] mono tabular">
                {appointments.length} total rows
              </p>
            </div>
            <div className="py-4 sm:px-6 space-y-1">
              <dt className="text-xs font-medium text-[var(--text-secondary)]">
                Open slots
              </dt>
              <dd className="font-display text-3xl font-bold mono tabular text-[var(--accent-ink)]">
                {stats.totalFree}
              </dd>
              <p className="text-xs text-[var(--text-muted)]">
                Across filtered clinic days
              </p>
            </div>
            <div className="py-4 sm:pl-6 space-y-1">
              <dt className="text-xs font-medium text-[var(--text-secondary)]">
                Recorded changes
              </dt>
              <dd className="font-display text-3xl font-bold mono tabular text-[var(--text-primary)]">
                {stats.changes}
              </dd>
              <p className="text-xs text-[var(--text-muted)]">
                Audit log entries
              </p>
            </div>
          </dl>

          {/* Open Inline Filter Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-5 border-b border-[var(--border)]">
            <div className="space-y-1.5">
              <label
                htmlFor="reception-doctor-filter"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Filter by doctor
              </label>
              <select
                id="reception-doctor-filter"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="">All doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.speciality})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reception-date-filter"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Filter by date
              </label>
              <input
                id="reception-date-filter"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)] mono tabular focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                disabled={!doctorId && !date}
                onClick={() => {
                  setDoctorId("");
                  setDate("");
                }}
                className="w-full sm:w-auto h-10 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] disabled:opacity-50 text-xs font-semibold text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          </section>

          {/* 2-Column Capacity Ledger */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Doctor slot occupancy and freed slots
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab("occupancy")}
                className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>

            {slotSummary.length === 0 ? (
              <div className="py-4 text-xs text-[var(--text-secondary)] border-y border-[var(--border)]">
                No clinic working slots match the selected filter
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-1 border-y border-[var(--border)] divide-y md:divide-y-0">
                {slotSummary.slice(0, 8).map((item) => {
                  const ratio =
                    item.totalSlots > 0
                      ? Math.round((item.bookedSlots / item.totalSlots) * 100)
                      : 0;
                  return (
                    <div
                      key={`${item.doctorId}-${item.date}`}
                      className="py-3.5 border-b border-[var(--border)] space-y-2"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {item.doctorName}
                          </p>
                          <span className="mono tabular text-[11px] text-[var(--text-muted)] shrink-0">
                            {formatDateLabelPKT(item.date)}
                          </span>
                        </div>
                        <span className="mono tabular text-xs font-semibold text-[var(--status-optimal)] shrink-0">
                          {item.freeSlots} free
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--ink-panel)]"
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                        <span className="mono tabular text-[11px] text-[var(--text-secondary)] shrink-0">
                          {item.bookedSlots}/{item.totalSlots} booked
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Clinic appointments ({appointments.length})
              </h2>
              {phiMasked && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[var(--ink-panel)] text-[var(--accent-bright)]">
                  PHI masked
                </span>
              )}
            </div>

            {loading ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                Loading appointments...
              </div>
            ) : appointments.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                No appointments match the current filter
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold">
                        Date and time (PKT)
                      </th>
                      <th className="py-2.5 px-4 font-semibold">Doctor</th>
                      <th className="py-2.5 px-4 font-semibold">Patient</th>
                      <th className="py-2.5 px-4 font-semibold">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {appointments.map((appt) => (
                      <tr
                        key={appt.id}
                        className="hover:bg-[var(--surface-raised)]/65 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          {appt.status === "BOOKED" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                              <CheckCircle2
                                className="w-3.5 h-3.5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              <span>Booked</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-muted)]">
                              <XCircle
                                className="w-3.5 h-3.5"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>Cancelled</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 mono tabular font-semibold text-[var(--text-primary)] whitespace-nowrap">
                          {formatShortDateTimePKT(appt.startTime)}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {appt.doctorName}
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {appt.doctorSpeciality}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[var(--text-primary)]">
                            {displayPatientName(appt.patientName)}
                          </p>
                          <p className="mono text-xs text-[var(--text-muted)]">
                            {displayPatientEmail(appt.patientEmail)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-[var(--text-secondary)]">
                          {appt.reason}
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

      {activeTab === "occupancy" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                Slot occupancy
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Doctor slot capacity and freed 30-minute windows
              </p>
            </div>
            {headerActions}
          </div>

          {slotSummary.length === 0 ? (
            <div className="py-6 border-y border-[var(--border)] text-xs text-[var(--text-secondary)]">
              No clinic working slots match the selected filter
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {slotSummary.map((item) => {
                const ratio =
                  item.totalSlots > 0
                    ? Math.round((item.bookedSlots / item.totalSlots) * 100)
                    : 0;
                return (
                  <div
                    key={`${item.doctorId}-${item.date}`}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                          {item.doctorName}
                        </h2>
                        <p className="mono tabular text-xs text-[var(--text-muted)]">
                          {formatDateLabelPKT(item.date)}
                        </p>
                      </div>
                      <span className="mono tabular text-xs font-semibold text-[var(--status-optimal)]">
                        {item.freeSlots} free
                      </span>
                    </div>

                    <div className="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)]"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs mono tabular text-[var(--text-secondary)]">
                      <span>
                        Booked: {item.bookedSlots} / {item.totalSlots}
                      </span>
                      <span>{ratio}% full</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "history" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                Change history
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Chronological appointment audit trail
              </p>
            </div>
            {headerActions}
          </div>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Appointment change history ({changeLogs.length})
              </h2>
              {phiMasked && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-md bg-[var(--ink-panel)] text-[var(--accent-bright)]">
                  PHI masked
                </span>
              )}
            </div>

            {changeLogs.length === 0 ? (
              <div className="p-6 text-xs text-[var(--text-secondary)]">
                No changes recorded yet since the last seed or reset
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {changeLogs.map((log) => (
                  <li
                    key={log.id}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-raised)] text-[var(--ink-panel)]">
                          {log.action === "BOOKED"
                            ? "Booked"
                            : log.action === "RESCHEDULED"
                              ? "Rescheduled"
                              : "Cancelled"}
                        </span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {log.patientName
                            ? displayPatientName(log.patientName)
                            : displayPatientEmail(log.actorEmail)}
                        </span>
                        {log.doctorName && (
                          <span className="text-[var(--text-secondary)]">
                            with {log.doctorName}
                          </span>
                        )}
                      </div>
                      <p className="text-[var(--text-secondary)]">{log.note}</p>
                    </div>

                    <div className="mono tabular text-xs text-[var(--text-muted)] text-right">
                      {log.oldStart && (
                        <span>From {formatShortDateTimePKT(log.oldStart)} </span>
                      )}
                      {log.newStart && (
                        <span>To {formatShortDateTimePKT(log.newStart)}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={resetDialogOpen}
        title="Restore seeded clinic data"
        description="This restores the 3 seeded appointments (Bilal, Usama, and Rabia) and clears chat messages and change logs."
        confirmLabel="Restore demo data"
        variant="danger"
        loading={resetting}
        onConfirm={() => void handleResetDemo()}
        onCancel={() => setResetDialogOpen(false)}
      />
    </AppShell>
  );
}
