import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  History,
  RefreshCw,
  RotateCcw,
  Users,
  XCircle,
} from "lucide-react";
import type {
  AdminAppointmentView,
  ChangeLogView,
  Doctor,
  SlotOccupancySummary,
  UserSession,
} from "../../shared/contracts.ts";
import { ClinicHeader } from "../components/ClinicHeader.tsx";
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

export function ReceptionPage({
  clinicName,
  clinicToday,
  doctors,
  user,
  onLogout,
}: ReceptionPageProps) {
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState("");
  const [phiMasked, setPhiMasked] = useState(false);

  const [appointments, setAppointments] = useState<AdminAppointmentView[]>([]);
  const [changeLogs, setChangeLogs] = useState<ChangeLogView[]>([]);
  const [slotSummary, setSlotSummary] = useState<SlotOccupancySummary[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetPendingConfirm, setResetPendingConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminAppointments({
        doctorId: doctorId || undefined,
        date: date || undefined,
      });
      setAppointments(data.appointments);
      setChangeLogs(data.changeLogs);
      setSlotSummary(data.slotSummary);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load reception schedule data.",
      );
    } finally {
      setLoading(false);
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
      setResetPendingConfirm(false);
      setResetNotice(
        `Demo data restored to ${res.appointmentsCount} seeded appointments.`,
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

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)]">
      <ClinicHeader
        clinicName={clinicName}
        clinicToday={clinicToday}
        user={user}
        onLogout={onLogout}
        showPhiMaskToggle
        phiMasked={phiMasked}
        onTogglePhiMask={() => setPhiMasked((prev) => !prev)}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 md:p-6 space-y-6">
        {/* Filter and Reset Controls */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h1 className="text-base font-semibold text-[var(--text-primary)]">
                Reception desk schedule
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadAdminData()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>

              {!resetPendingConfirm ? (
                <button
                  type="button"
                  onClick={() => {
                    setResetPendingConfirm(true);
                    setResetNotice(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--status-watch-bg)] text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset demo data</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--status-watch)] bg-[var(--status-watch-bg)] px-3 py-1.5">
                  <span className="text-xs font-medium text-[var(--status-watch)]">
                    Restore 3 seeded bookings?
                  </span>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => void handleResetDemo()}
                    className="px-2.5 py-1 rounded bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold cursor-pointer"
                  >
                    {resetting ? "Resetting..." : "Confirm reset"}
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => setResetPendingConfirm(false)}
                    className="px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-primary)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="reception-doctor-filter"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Filter by doctor
              </label>
              <select
                id="reception-doctor-filter"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="">All doctors</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.speciality})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="reception-date-filter"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Filter by date
              </label>
              <input
                id="reception-date-filter"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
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
                className="w-full sm:w-auto px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] hover:bg-[var(--border)] disabled:opacity-50 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          </div>

          {resetNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--status-optimal)] bg-[var(--status-optimal-bg)] p-3 text-xs font-medium text-[var(--status-optimal)]">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{resetNotice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Slot Occupancy Summary (Freed-slot visibility) */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Doctor slot occupancy & freed slots
          </h2>
          {slotSummary.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--text-secondary)]">
              No clinic working slots match the selected filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {slotSummary.map((item) => (
                <div
                  key={`${item.doctorId}-${item.date}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      {item.doctorName}
                    </p>
                    <span className="mono text-[11px] text-[var(--text-muted)]">
                      {formatDateLabelPKT(item.date)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between text-xs mono tabular">
                    <span className="text-[var(--text-secondary)]">
                      Booked: <strong>{item.bookedSlots}</strong> /{" "}
                      {item.totalSlots}
                    </span>
                    <span className="font-semibold text-[var(--status-optimal)]">
                      {item.freeSlots} free
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Appointments Table */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Clinic appointments ({appointments.length})
            </h2>
            {phiMasked && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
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
              No appointments match the current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold">Date & time (PKT)</th>
                    <th className="py-2.5 px-4 font-semibold">Doctor</th>
                    <th className="py-2.5 px-4 font-semibold">Patient</th>
                    <th className="py-2.5 px-4 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {appointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-[var(--surface-raised)]">
                      <td className="py-3 px-4">
                        {appt.status === "BOOKED" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>BOOKED</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--surface-raised)] text-[var(--text-muted)]">
                            <XCircle className="w-3 h-3" aria-hidden="true" />
                            <span>CANCELLED</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 mono tabular font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {formatShortDateTimePKT(appt.startTime)}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--text-primary)]">
                          {appt.doctorName}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {appt.doctorSpeciality}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--text-primary)]">
                          {displayPatientName(appt.patientName)}
                        </p>
                        <p className="mono text-[11px] text-[var(--text-muted)]">
                          {displayPatientEmail(appt.patientEmail)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[var(--text-secondary)]">
                        {appt.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Change History Log (R-11) */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Appointment change history ({changeLogs.length})
            </h2>
          </div>

          {changeLogs.length === 0 ? (
            <div className="p-5 text-xs text-[var(--text-secondary)]">
              No changes recorded yet since the last seed or reset.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {changeLogs.map((log) => (
                <li
                  key={log.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold px-2 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
                        {log.action}
                      </span>
                      <span className="font-medium text-[var(--text-primary)]">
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

                  <div className="mono tabular text-[11px] text-[var(--text-muted)] text-right">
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
      </main>
    </div>
  );
}
