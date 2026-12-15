import { useState, type FormEvent } from "react";
import { AlertCircle, CalendarClock, LogIn, Stethoscope } from "lucide-react";
import type { UserSession } from "../../shared/contracts.ts";
import { formatDateLabelPKT, login } from "../lib/api.ts";

interface LoginPageProps {
  clinicName: string;
  clinicToday: string;
  onSuccess: (user: UserSession) => void;
}

type RoleFilter = "All" | "Patient" | "Reception" | "Doctor";

const ROLE_FILTERS: RoleFilter[] = ["All", "Patient", "Reception", "Doctor"];

const DEMO_GROUPS = [
  {
    role: "Patient" as const,
    group: "Patients",
    accounts: [
      {
        email: "bilal@shifacare.example",
        label: "Bilal Hassan",
        note: "Dr. Nadia · Thu 11:00",
      },
      {
        email: "usama@shifacare.example",
        label: "Usama Tariq",
        note: "Dr. Kashif · Wed 16:00",
      },
      {
        email: "rabia@shifacare.example",
        label: "Rabia Anwar",
        note: "Dr. Amna · Thu 11:00",
      },
      {
        email: "hira@shifacare.example",
        label: "Hira Siddiqui",
        note: "0 bookings",
      },
    ],
  },
  {
    role: "Reception" as const,
    group: "Reception",
    accounts: [
      {
        email: "reception@shifacare.example",
        label: "Reception Desk",
        note: "All bookings and demo reset",
      },
    ],
  },
  {
    role: "Doctor" as const,
    group: "Doctors",
    accounts: [
      {
        email: "nadia@shifacare.example",
        label: "Dr. Nadia Rehman",
        note: "General Physician",
      },
      {
        email: "kashif@shifacare.example",
        label: "Dr. Kashif Mir",
        note: "Dentist",
      },
      {
        email: "amna@shifacare.example",
        label: "Dr. Amna Farooq",
        note: "Paediatrician",
      },
    ],
  },
] as const;

export function LoginPage({
  clinicName,
  clinicToday,
  onSuccess,
}: LoginPageProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("All");
  const [email, setEmail] = useState("bilal@shifacare.example");
  const [password, setPassword] = useState("Demo123!");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (targetEmail: string, targetPassword: string) => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await login(targetEmail, targetPassword);
      onSuccess(result.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to sign in right now.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLogin(email, password);
  };

  const visibleGroups =
    roleFilter === "All"
      ? DEMO_GROUPS
      : DEMO_GROUPS.filter((g) => g.role === roleFilter);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="h-14 border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shrink-0">
              <Stethoscope className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <span className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text-primary)]">
              ShifaCare
            </span>
            <span
              className="hidden sm:inline-block h-4 w-px bg-[var(--border-strong)]"
              aria-hidden="true"
            />
            <span className="hidden sm:inline text-sm text-[var(--text-secondary)] truncate">
              {clinicName}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-3 h-8 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] text-xs text-[var(--text-secondary)] mono tabular shrink-0">
            <CalendarClock
              className="w-4 h-4 text-[var(--text-muted)] shrink-0"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{formatDateLabelPKT(clinicToday)}, 09:00 PKT</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-6">
        <div className="w-full max-w-[920px] grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-6 items-start">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
            <div className="space-y-1">
              <p className="sm:hidden mono tabular text-xs text-[var(--text-muted)]">
                {formatDateLabelPKT(clinicToday)}, 09:00 PKT
              </p>
              <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Sign in to ShifaCare
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Appointment portal for patients, doctors, and reception
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
                  placeholder="bilal@shifacare.example"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-[var(--text-primary)]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
                  placeholder="Enter password"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 px-4 text-sm font-medium text-[var(--accent-contrast)] transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span>{submitting ? "Signing in..." : "Sign in"}</span>
              </button>
            </form>

            <p className="text-xs text-[var(--text-muted)]">
              Demo password for all accounts:{" "}
              <code className="mono px-2 py-0.5 rounded-md bg-[var(--surface-raised)] text-[var(--text-primary)]">
                Demo123!
              </code>
            </p>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  Demo accounts
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Select an account to sign in immediately
                </p>
              </div>

              <div
                role="group"
                aria-label="Filter demo accounts by role"
                className="inline-flex w-full p-1 rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] gap-1"
              >
                {ROLE_FILTERS.map((role) => {
                  const active = roleFilter === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setRoleFilter(role)}
                      className={
                        active
                          ? "flex-1 h-8 rounded-md text-xs font-medium bg-[var(--surface)] text-[var(--text-primary)] shadow-[var(--shadow-sm)] transition-colors cursor-pointer"
                          : "flex-1 h-8 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      }
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              {visibleGroups.map((group) => (
                <div key={group.group} className="space-y-2">
                  <h3 className="text-xs font-medium text-[var(--text-muted)]">
                    {group.group}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {group.accounts.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setEmail(acc.email);
                          setPassword("Demo123!");
                          void performLogin(acc.email, "Demo123!");
                        }}
                        className="text-left rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] p-3 transition-colors disabled:opacity-60 cursor-pointer space-y-1"
                      >
                        <p className="text-xs font-medium text-[var(--text-primary)]">
                          {acc.label}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          {acc.note}
                        </p>
                        <p className="mono text-xs text-[var(--text-muted)] truncate">
                          {acc.email}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
