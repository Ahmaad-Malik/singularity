import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarClock,
  ChevronDown,
  Eye,
  EyeOff,
  LogOut,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import type { UserSession } from "../../shared/contracts.ts";
import { formatDateLabelPKT, getInitials } from "../lib/api.ts";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface AppShellProps {
  clinicName: string;
  clinicToday: string;
  portalLabel: "Patient portal" | "Doctor portal" | "Reception desk";
  pageTitle: string;
  user: UserSession;
  navItems: NavItem[];
  activeNav: string;
  onSelectNav: (id: string) => void;
  onLogout: () => void;
  showPhiMaskToggle?: boolean;
  phiMasked?: boolean;
  onTogglePhiMask?: () => void;
  children: ReactNode;
}

const ROLE_LABELS: Record<UserSession["role"], string> = {
  patient: "Patient",
  reception: "Reception",
  doctor: "Doctor",
};

export function AppShell({
  clinicName,
  clinicToday,
  portalLabel,
  pageTitle,
  user,
  navItems,
  activeNav,
  onSelectNav,
  onLogout,
  showPhiMaskToggle = false,
  phiMasked = false,
  onTogglePhiMask,
  children,
}: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [menuOpen]);

  const initials = getInitials(user.name);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 h-14 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <span className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text-primary)] whitespace-nowrap">
              ShifaCare
            </span>
            <span
              className="hidden sm:inline-block h-4 w-px bg-[var(--border-strong)]"
              aria-hidden="true"
            />
            <span className="hidden sm:inline text-sm text-[var(--text-secondary)] truncate">
              {pageTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-3 h-8 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-xs text-[var(--text-secondary)] mono tabular">
              <CalendarClock
                className="w-4 h-4 text-[var(--text-muted)] shrink-0"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>{formatDateLabelPKT(clinicToday)}, 09:00 PKT</span>
            </div>

            {showPhiMaskToggle && onTogglePhiMask && (
              <button
                type="button"
                role="switch"
                aria-checked={phiMasked}
                onClick={onTogglePhiMask}
                className={
                  phiMasked
                    ? "inline-flex items-center gap-2 px-3 h-8 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] transition-colors cursor-pointer"
                    : "inline-flex items-center gap-2 px-3 h-8 rounded-lg text-xs font-medium border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
                }
              >
                {phiMasked ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>PHI mask: {phiMasked ? "On" : "Off"}</span>
              </button>
            )}

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 h-9 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-md bg-[var(--surface-subtle)] text-[var(--accent)] flex items-center justify-center text-xs font-medium mono">
                  {initials}
                </span>
                <span className="hidden sm:inline text-xs font-medium text-[var(--text-primary)] max-w-[140px] truncate">
                  {user.name}
                </span>
                <ChevronDown
                  className="w-4 h-4 text-[var(--text-muted)]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-md)] p-2 space-y-2 z-40"
                >
                  <div className="px-2 py-2 border-b border-[var(--border)] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {user.name}
                      </p>
                      <span className="text-xs px-2 py-0.5 rounded-md bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                        {ROLE_LABELS[user.role]}
                      </span>
                    </div>
                    <p className="mono text-xs text-[var(--text-muted)] truncate">
                      {user.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full h-9 px-2 rounded-lg flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="lg:hidden border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 overflow-x-auto">
        <nav aria-label="Mobile navigation" className="flex items-center gap-2 min-w-max">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeNav;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onSelectNav(item.id)}
                className={
                  active
                    ? "h-9 px-3 rounded-lg inline-flex items-center gap-2 text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] transition-colors cursor-pointer"
                    : "h-9 px-3 rounded-lg inline-flex items-center gap-2 text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                }
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>{item.label}</span>
                {typeof item.count === "number" && item.count > 0 && (
                  <span
                    className={`mono tabular text-xs ${
                      active ? "text-[var(--accent-contrast)] opacity-90" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-6 py-6 grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
        <aside className="hidden lg:flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 min-h-[calc(100dvh-104px)] sticky top-20">
          <div className="px-3 mb-2 text-xs text-[var(--text-muted)]">
            {portalLabel}
          </div>
          <nav aria-label="Portal navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeNav;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onSelectNav(item.id)}
                  className={
                    active
                      ? "h-9 px-3 rounded-lg flex items-center justify-between gap-2 text-sm font-medium bg-[var(--accent)] text-[var(--accent-contrast)] transition-colors cursor-pointer"
                      : "h-9 px-3 rounded-lg flex items-center justify-between gap-2 text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  }
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-[var(--accent-contrast)]" : "text-[var(--text-muted)]"
                      }`}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === "number" && item.count > 0 && (
                    <span
                      className={`mono tabular text-xs ${
                        active ? "text-[var(--accent-contrast)] opacity-90" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto pt-4 border-t border-[var(--border)] px-3 space-y-1 text-xs text-[var(--text-muted)]">
            <p className="text-[var(--text-secondary)] font-medium">{clinicName}</p>
            <p className="mono tabular">{formatDateLabelPKT(clinicToday)}</p>
            <p>Emergencies: call 1122</p>
          </div>
        </aside>

        <main className="min-w-0 space-y-6">{children}</main>
      </div>
    </div>
  );
}
