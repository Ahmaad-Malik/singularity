import {
  CalendarClock,
  Eye,
  EyeOff,
  LogOut,
  Stethoscope,
} from "lucide-react";
import type { UserSession } from "../../shared/contracts.ts";
import { formatDateLabelPKT } from "../lib/api.ts";

interface ClinicHeaderProps {
  clinicName: string;
  clinicToday: string;
  user: UserSession;
  onLogout: () => void;
  showPhiMaskToggle?: boolean;
  phiMasked?: boolean;
  onTogglePhiMask?: () => void;
}

const ROLE_LABELS: Record<UserSession["role"], string> = {
  patient: "Patient",
  reception: "Reception",
  doctor: "Doctor",
};

export function ClinicHeader({
  clinicName,
  clinicToday,
  user,
  onLogout,
  showPhiMaskToggle = false,
  phiMasked = false,
  onTogglePhiMask,
}: ClinicHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
      <div className="max-w-[1440px] mx-auto min-h-14 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Stethoscope className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
              {clinicName}
            </p>
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mono tabular">
              <CalendarClock
                className="w-3.5 h-3.5 text-[var(--accent)] shrink-0"
                aria-hidden="true"
              />
              <span>Clinic date: {formatDateLabelPKT(clinicToday)} · 09:00 PKT</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showPhiMaskToggle && onTogglePhiMask && (
            <button
              type="button"
              role="switch"
              aria-checked={phiMasked}
              onClick={onTogglePhiMask}
              className={
                phiMasked
                  ? "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] transition-colors cursor-pointer"
                  : "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              }
            >
              {phiMasked ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>PHI Mask: {phiMasked ? "ON" : "OFF"}</span>
            </button>
          )}

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)]">
            <span className="text-xs font-medium text-[var(--text-primary)]">
              {user.name}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--accent)]">
              {ROLE_LABELS[user.role]}
            </span>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
