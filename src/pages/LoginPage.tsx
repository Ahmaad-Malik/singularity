import { useState, type FormEvent } from "react";
import { AlertCircle, CalendarClock, LogIn, Stethoscope } from "lucide-react";
import type { UserSession } from "../../shared/contracts.ts";
import { formatDateLabelPKT, login } from "../lib/api.ts";

interface LoginPageProps {
  clinicName: string;
  clinicToday: string;
  onSuccess: (user: UserSession) => void;
}

const DEMO_GROUPS = [
  {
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
    group: "Reception",
    accounts: [
      {
        email: "reception@shifacare.example",
        label: "Reception Desk",
        note: "All bookings + Reset",
      },
    ],
  },
  {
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

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)] px-4 md:px-6">
        <div className="max-w-[1440px] mx-auto h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-soft)] border border-[var(--border)] flex items-center justify-center text-[var(--accent)]">
              <Stethoscope className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {clinicName}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mono tabular">
            <CalendarClock
              className="w-3.5 h-3.5 text-[var(--accent)]"
              aria-hidden="true"
            />
            <span>{formatDateLabelPKT(clinicToday)} · 09:00 PKT</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 md:p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-[1fr_1.15fr] gap-6 items-start">
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                Clinic portal sign in
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Sign in as a patient, reception staff member, or clinic doctor.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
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
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  placeholder="bilal@shifacare.example"
                />
              </div>

              <div className="space-y-1.5">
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
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  placeholder="Demo123!"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 px-4 py-2.5 text-sm font-medium text-[var(--accent-contrast)] transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? "Signing in..." : "Sign in"}</span>
              </button>
            </form>

            <p className="text-xs text-[var(--text-muted)]">
              Demo password for all 8 accounts:{" "}
              <code className="mono px-1.5 py-0.5 rounded bg-[var(--surface-raised)] text-[var(--text-primary)]">
                Demo123!
              </code>
            </p>
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Quick-fill demo accounts
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Select any account below to sign in immediately with{" "}
                <span className="mono">Demo123!</span>.
              </p>
            </div>

            <div className="space-y-4">
              {DEMO_GROUPS.map((group) => (
                <div key={group.group} className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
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
                        className="text-left rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] px-3 py-2 transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {acc.label}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">
                          {acc.note}
                        </p>
                        <p className="mono text-[10px] text-[var(--text-muted)] truncate mt-0.5">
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
