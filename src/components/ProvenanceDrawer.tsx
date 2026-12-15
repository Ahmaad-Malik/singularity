import { useEffect } from "react";
import { CheckCircle2, Database, ShieldCheck, X } from "lucide-react";
import type { Provenance } from "../../shared/contracts.ts";
import { formatFullDateTimePKT } from "../lib/api.ts";

interface ProvenanceDrawerProps {
  provenance: Provenance | null;
  title?: string;
  onClose: () => void;
}

const RULE_LABELS: Record<string, string> = {
  clinic_open: "Clinic open (Monday to Friday)",
  doctor_working_day: "Doctor scheduled working day",
  slot_boundary_30m: "Exact 30-minute clinic slot boundary",
  not_in_past: "At or after clinic clock (CLINIC_TODAY 09:00 PKT)",
  slot_free: "Slot vacant in PostgreSQL appointments index",
  appointment_owned_by_patient: "Appointment verified for signed-in patient",
  status_booked: "Appointment status is currently Booked",
};

export function ProvenanceDrawer({
  provenance,
  title = "Schedule provenance and verification",
  onClose,
}: ProvenanceDrawerProps) {
  useEffect(() => {
    if (!provenance) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [provenance, onClose]);

  if (!provenance) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-md h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-[var(--shadow-md)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="w-4 h-4 text-[var(--accent)]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <h2 className="text-sm font-medium text-[var(--text-primary)]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close provenance drawer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <Database
                className="w-4 h-4 text-[var(--accent)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Database record reference</span>
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Source table</dt>
                <dd className="mono font-medium text-[var(--text-primary)]">
                  {provenance.sourceTable}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[var(--text-muted)]">Slot ID</dt>
                <dd className="mono text-xs px-2 py-1 rounded-md bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] break-all">
                  {provenance.slotId}
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-[var(--text-muted)]">Verified at (PKT)</dt>
                <dd className="mono tabular text-[var(--text-primary)]">
                  {formatFullDateTimePKT(provenance.checkedAt)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-medium text-[var(--text-muted)]">
              Deterministic rules passed ({provenance.rulesPassed.length})
            </h3>
            {provenance.rulesPassed.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] rounded-lg border border-[var(--border)] p-3">
                No passing scheduling rules recorded for this lookup
              </p>
            ) : (
              <ul className="space-y-2">
                {provenance.rulesPassed.map((rule) => (
                  <li
                    key={rule}
                    className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--status-optimal-bg)] px-3 py-2 text-xs text-[var(--status-optimal)]"
                  >
                    <CheckCircle2
                      className="w-4 h-4 shrink-0"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-medium">{RULE_LABELS[rule] ?? rule}</p>
                      <p className="mono text-xs opacity-80">{rule}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
