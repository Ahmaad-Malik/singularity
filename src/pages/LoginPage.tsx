import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CalendarClock } from "lucide-react";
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

  const visibleAccounts =
    roleFilter === "All"
      ? DEMO_GROUPS.flatMap((g) =>
          g.accounts.map((acc) => ({ ...acc, roleGroup: g.role })),
        )
      : DEMO_GROUPS.filter((g) => g.role === roleFilter).flatMap((g) =>
          g.accounts.map((acc) => ({ ...acc, roleGroup: g.role })),
        );

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--text-primary)] relative overflow-hidden">
      <header className="h-16 border-b border-[var(--border)] bg-[var(--bg)] px-6 lg:px-10 relative z-10">
        <div className="max-w-[1440px] mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--ink-panel)] text-[var(--accent-bright)] flex items-center justify-center font-display font-bold text-base shrink-0">
              S
            </div>
            <span className="font-display text-lg font-bold tracking-[-0.02em] text-[var(--text-primary)]">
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

          <div className="flex items-center gap-2 px-3 h-9 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text-secondary)] mono tabular shrink-0">
            <CalendarClock
              className="w-4 h-4 text-[var(--accent-ink)] shrink-0"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{formatDateLabelPKT(clinicToday)}, 09:00 PKT</span>
          </div>
        </div>
      </header>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] relative">
        {/* Left Oversized Edge-Clipped Cut-Paper Illustration */}
        <div className="relative min-h-[300px] sm:min-h-[360px] lg:min-h-full overflow-hidden order-2 lg:order-1">
          <img
            src="/brand/shifacare-hero.png"
            alt="Mid-century modernist cut-paper clinic illustration in midnight indigo and sunlit apricot"
            className="lg:absolute lg:-left-12 lg:-bottom-10 lg:w-[116%] lg:h-[110%] w-full h-full object-cover object-right select-none"
          />
          <div
            aria-hidden="true"
            className="hidden lg:block absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-[#F7F8FC] to-transparent pointer-events-none"
          />
        </div>

        {/* Right Open Ivory Mist Portal Entry */}
        <div className="px-6 lg:px-14 py-8 lg:py-12 flex flex-col justify-between gap-8 order-1 lg:order-2 relative z-10">
          <div className="space-y-4 max-w-xl">
            <h1 className="font-display text-[clamp(2.4rem,4.6vw,4.25rem)] font-bold leading-[0.98] tracking-[-0.03em] text-[var(--text-primary)]">
              Warm clinics, punctual visits.
            </h1>
            <p className="text-[15px] leading-relaxed text-[var(--text-secondary)] max-w-[46ch]">
              Schedule 30-minute appointments across Islamabad’s family
              physicians with verified slot rules and two-step confirmation.
            </p>
          </div>

          <div className="max-w-lg space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]"
              >
                <AlertCircle
                  className="w-4 h-4 shrink-0"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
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
                    className="w-full h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    placeholder="bilal@shifacare.example"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[var(--text-secondary)]"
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
                    className="w-full h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    placeholder="Enter password"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 px-6 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{submitting ? "Signing in..." : "Sign in"}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <span className="text-xs text-[var(--text-secondary)]">
                  Demo password:{" "}
                  <code className="mono px-2 py-0.5 rounded-md bg-[var(--surface-raised)] text-[var(--text-primary)]">
                    Demo123!
                  </code>
                </span>
              </div>
            </form>
          </div>

          <section className="max-w-xl border-t border-[var(--border)] pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                Demo portal accounts
              </h2>
              <div
                role="group"
                aria-label="Filter demo accounts by role"
                className="inline-flex rounded-lg bg-[var(--surface-raised)] p-1 gap-1"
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
                          ? "px-3 py-1 rounded-md text-xs font-semibold bg-[var(--ink-panel)] text-white transition-colors cursor-pointer"
                          : "px-3 py-1 rounded-md text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      }
                    >
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleAccounts.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("Demo123!");
                    void performLogin(acc.email, "Demo123!");
                  }}
                  className="text-left rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent-bright)] hover:bg-[var(--accent-soft)]/50 px-3.5 py-2.5 transition-colors disabled:opacity-60 cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {acc.label}
                    </p>
                    <span className="mono text-[10px] font-medium text-[var(--text-muted)] shrink-0">
                      {acc.roleGroup}
                    </span>
                  </div>
                  <p className="mono text-[11px] text-[var(--text-secondary)] truncate tabular">
                    {acc.note}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
