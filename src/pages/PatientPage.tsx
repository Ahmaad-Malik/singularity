import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from "lucide-react";
import type {
  AppointmentView,
  ChatMessageView,
  Doctor,
  ProposalView,
  Provenance,
  SlotOption,
  UserSession,
} from "../../shared/contracts.ts";
import { ClinicHeader } from "../components/ClinicHeader.tsx";
import { ProvenanceDrawer } from "../components/ProvenanceDrawer.tsx";
import {
  cancelProposal,
  confirmProposal,
  fetchChatMessages,
  fetchMyAppointments,
  formatFullDateTimePKT,
  formatShortDateTimePKT,
  streamChat,
} from "../lib/api.ts";

interface PatientPageProps {
  clinicName: string;
  clinicToday: string;
  doctors: Doctor[];
  user: UserSession;
  onLogout: () => void;
}

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STARTER_PROMPTS = [
  "Move my Thursday appointment to Friday 11:00",
  "Parson busy hoon, Friday kar do",
  "Book Dr. Nadia tomorrow at 11:00",
  "Check Dr. Kashif slots on Wednesday",
];

function formatWorkingDays(days: number[]): string {
  return days.map((d) => WEEKDAY_SHORT[d - 1] ?? "").join(", ");
}

function isEmergencyContent(text: string): boolean {
  return text.includes("EMERGENCY ALERT") || text.includes("call 1122");
}

export function PatientPage({
  clinicName,
  clinicToday,
  doctors,
  user,
  onLogout,
}: PatientPageProps) {
  const [appointments, setAppointments] = useState<AppointmentView[]>([]);
  const [pendingProposal, setPendingProposal] = useState<ProposalView | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [inputText, setInputText] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [proposalActionLoading, setProposalActionLoading] = useState(false);
  const [conflictState, setConflictState] = useState<{
    error: string;
    nearestSlots: SlotOption[];
  } | null>(null);

  const [activeProvenance, setActiveProvenance] = useState<Provenance | null>(
    null,
  );
  const [mobileTab, setMobileTab] = useState<"chat" | "appointments">("chat");

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const loadState = useCallback(async () => {
    setLoadError(null);
    try {
      const [apptsData, chatData] = await Promise.all([
        fetchMyAppointments(),
        fetchChatMessages(),
      ]);
      setAppointments(apptsData.appointments);
      setPendingProposal(apptsData.pendingProposal);
      setMessages(chatData.messages);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Unable to load appointments and messages.",
      );
    } finally {
      setLoadingInitial(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamStatus, pendingProposal?.id]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || streaming) return;

    setChatError(null);
    setConflictState(null);
    setInputText("");
    setStreaming(true);
    setStreamStatus("Connecting to scheduling assistant...");

    const optimisticUserMsg: ChatMessageView = {
      id: `local-${Date.now()}`,
      patientEmail: user.email,
      role: "user",
      content: trimmed,
      proposalId: null,
      proposal: null,
      provenance: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      let receivedMessage = false;
      await streamChat(trimmed, {
        onStatus: (label) => {
          setStreamStatus(label);
        },
        onMessage: ({ message, appointmentsUpdated }) => {
          receivedMessage = true;
          setMessages((prev) => [...prev, message]);
          if (message.proposal) {
            setPendingProposal(
              message.proposal.status === "PENDING" ? message.proposal : null,
            );
          }
          if (appointmentsUpdated) {
            void fetchMyAppointments().then((data) => {
              setAppointments(data.appointments);
              setPendingProposal(data.pendingProposal);
            });
          }
        },
        onError: ({ error }) => {
          setChatError(error);
        },
      });

      if (receivedMessage) {
        const refreshed = await fetchMyAppointments();
        setAppointments(refreshed.appointments);
        setPendingProposal(refreshed.pendingProposal);
      }
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : "Failed to reach the scheduling assistant.",
      );
    } finally {
      setStreaming(false);
      setStreamStatus(null);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(inputText);
  };

  const handleConfirmProposal = async (proposalId: string) => {
    setProposalActionLoading(true);
    setChatError(null);
    setConflictState(null);
    try {
      const res = await confirmProposal(proposalId);
      if (!res.ok) {
        setConflictState({
          error: res.error,
          nearestSlots: res.nearestSlots,
        });
        return;
      }
      setPendingProposal(null);
      await loadState();
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Could not confirm proposal.",
      );
    } finally {
      setProposalActionLoading(false);
    }
  };

  const handleCancelProposal = async (proposalId: string) => {
    setProposalActionLoading(true);
    setChatError(null);
    setConflictState(null);
    try {
      await cancelProposal(proposalId);
      setPendingProposal(null);
      await loadState();
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : "Could not cancel proposal.",
      );
    } finally {
      setProposalActionLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)]">
      <ClinicHeader
        clinicName={clinicName}
        clinicToday={clinicToday}
        user={user}
        onLogout={onLogout}
      />

      <div className="lg:hidden border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2 flex gap-2">
        <button
          type="button"
          onClick={() => setMobileTab("chat")}
          className={
            mobileTab === "chat"
              ? "flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
              : "flex-1 py-2 px-3 rounded-lg text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-secondary)] cursor-pointer"
          }
        >
          Assistant chat
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("appointments")}
          className={
            mobileTab === "appointments"
              ? "flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
              : "flex-1 py-2 px-3 rounded-lg text-xs font-medium bg-[var(--surface-raised)] text-[var(--text-secondary)] cursor-pointer"
          }
        >
          My appointments ({appointments.length})
        </button>
      </div>

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
        {/* Left rail: My Appointments + Doctors */}
        <aside
          className={`${mobileTab === "appointments" ? "block" : "hidden"} lg:block space-y-5`}
        >
          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-sm font-semibold text-[var(--text-primary)]">
                My appointments
              </h1>
              <span className="mono tabular text-xs px-2 py-0.5 rounded bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                {appointments.length} active
              </span>
            </div>

            {loadError && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{loadError}</span>
              </div>
            )}

            {loadingInitial ? (
              <div className="space-y-3">
                <div className="h-24 rounded-lg bg-[var(--surface-raised)] animate-pulse" />
              </div>
            ) : appointments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-4 text-center space-y-1">
                <Calendar
                  className="w-5 h-5 mx-auto text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  No active appointments
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Ask the AI assistant to check availability and propose a slot.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {appointments.map((appt) => (
                  <li
                    key={appt.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {appt.doctorName}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {appt.doctorSpeciality}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        <span>{appt.status}</span>
                      </span>
                    </div>

                    <div className="mono tabular text-xs font-medium text-[var(--accent)]">
                      {formatFullDateTimePKT(appt.startTime)}
                    </div>

                    {appt.reason && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Reason: {appt.reason}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Stethoscope
                className="w-4 h-4 text-[var(--accent)]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Clinic doctors & hours
              </h2>
            </div>
            <ul className="space-y-2.5">
              {doctors.map((doc) => (
                <li
                  key={doc.id}
                  className="rounded-lg border border-[var(--border)] p-3 space-y-1"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {doc.name}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {doc.speciality}
                  </p>
                  <p className="mono tabular text-[11px] text-[var(--text-muted)]">
                    {formatWorkingDays(doc.workingDays)} · {doc.startTime}–
                    {doc.endTime} PKT
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-[var(--text-muted)]">
              Closed Saturday and Sunday. All visits are 30 minutes.
            </p>
          </section>
        </aside>

        {/* Right main panel: Multi-turn AI Chat + Proposal Confirmation */}
        <section
          className={`${mobileTab === "chat" ? "flex" : "hidden"} lg:flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] min-h-[560px] lg:h-[calc(100dvh-120px)]`}
        >
          <div className="px-5 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare
                className="w-4 h-4 text-[var(--accent)]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                ShifaCare booking assistant
              </h2>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              Two-step confirmation required before any booking change
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4">
            {messages.length === 0 && !loadingInitial && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 space-y-3">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  Salam {user.name}. How can I help with your ShifaCare clinic
                  appointment today?
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  You can ask in English or Roman Urdu (for example,{" "}
                  <span className="mono">kal</span> or{" "}
                  <span className="mono">parson</span>).
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={streaming}
                      onClick={() => void sendMessage(prompt)}
                      className="text-left text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              const isUser = msg.role === "user";
              const isEmergency = !isUser && isEmergencyContent(msg.content);

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                >
                  <div
                    className={
                      isUser
                        ? "max-w-[85%] md:max-w-[75%] rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] px-4 py-2.5 text-sm"
                        : isEmergency
                          ? "max-w-[92%] md:max-w-[82%] rounded-xl border-2 border-[var(--status-critical)] bg-[var(--status-critical-bg)] text-[var(--status-critical)] px-4 py-3 text-sm space-y-2"
                          : "max-w-[92%] md:max-w-[82%] rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-primary)] px-4 py-3 text-sm space-y-2"
                    }
                  >
                    {isEmergency && (
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Urgent safety notice</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {msg.content}
                    </p>

                    {!isUser && msg.provenance && (
                      <div className="pt-1 flex items-center justify-between gap-3 border-t border-[var(--border)]">
                        <span className="mono text-[11px] text-[var(--text-muted)]">
                          {msg.provenance.rulesPassed.length} rules verified
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveProvenance(msg.provenance)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Inspect provenance</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Pending two-step confirmation card */}
            {pendingProposal && pendingProposal.status === "PENDING" && (
              <div className="rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock
                      className="w-4 h-4 text-[var(--status-watch)]"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      Pending {pendingProposal.action.toLowerCase()} confirmation
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveProvenance(pendingProposal.provenance)
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Provenance</span>
                  </button>
                </div>

                <div className="rounded-lg bg-[var(--surface)] border border-[var(--border)] p-3 space-y-1.5 text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {pendingProposal.doctorName} (
                    {pendingProposal.doctorSpeciality})
                  </p>
                  {pendingProposal.oldStart && (
                    <p className="text-[var(--text-secondary)]">
                      Current slot:{" "}
                      <span className="mono tabular font-medium">
                        {formatFullDateTimePKT(pendingProposal.oldStart)}
                      </span>
                    </p>
                  )}
                  {pendingProposal.newStart && (
                    <p className="text-[var(--text-primary)]">
                      Proposed slot:{" "}
                      <span className="mono tabular font-semibold text-[var(--accent)]">
                        {formatFullDateTimePKT(pendingProposal.newStart)}
                      </span>
                    </p>
                  )}
                  {pendingProposal.reason && (
                    <p className="text-[var(--text-secondary)]">
                      Reason: {pendingProposal.reason}
                    </p>
                  )}
                </div>

                {conflictState && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 space-y-2 text-xs text-[var(--status-critical)]"
                  >
                    <p className="font-medium">{conflictState.error}</p>
                    {conflictState.nearestSlots.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="font-semibold text-[var(--text-primary)]">
                          Nearest available slots:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {conflictState.nearestSlots.map((slot) => (
                            <button
                              key={slot.startTime}
                              type="button"
                              disabled={streaming}
                              onClick={() =>
                                void sendMessage(
                                  `Please propose ${pendingProposal.doctorName} on ${slot.label} instead`,
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] mono tabular text-[11px] font-medium cursor-pointer"
                            >
                              {formatShortDateTimePKT(slot.startTime)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={proposalActionLoading}
                    onClick={() => void handleConfirmProposal(pendingProposal.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-xs font-semibold text-[var(--accent-contrast)] transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {proposalActionLoading
                        ? "Confirming..."
                        : "Confirm change"}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={proposalActionLoading}
                    onClick={() => void handleCancelProposal(pendingProposal.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] disabled:opacity-60 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            )}

            {streamStatus && (
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
                <Loader2
                  className="w-3.5 h-3.5 animate-spin text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>{streamStatus}</span>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-3 text-xs text-[var(--status-critical)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          <div className="border-t border-[var(--border)] p-4 space-y-2 bg-[var(--surface)] rounded-b-xl">
            <form onSubmit={handleChatSubmit} className="flex gap-2">
              <label htmlFor="patient-chat-input" className="sr-only">
                Ask ShifaCare scheduling assistant
              </label>
              <input
                id="patient-chat-input"
                type="text"
                value={inputText}
                disabled={streaming}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Ask to book, reschedule, or check slots (English or Roman Urdu)..."
                className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={streaming || !inputText.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 px-4 py-2.5 text-sm font-medium text-[var(--accent-contrast)] transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
            <p className="text-[11px] text-[var(--text-muted)]">
              Scheduling assistant only. Does not provide medical advice or
              diagnoses. For medical emergencies, call 1122.
            </p>
          </div>
        </section>
      </main>

      <ProvenanceDrawer
        provenance={activeProvenance}
        onClose={() => setActiveProvenance(null)}
      />
    </div>
  );
}
