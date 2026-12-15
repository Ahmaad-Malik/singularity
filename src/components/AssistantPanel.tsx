import { useEffect, useRef, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type {
  ChatMessageView,
  ProposalView,
  Provenance,
  SlotOption,
  UserSession,
} from "../../shared/contracts.ts";
import {
  formatFullDateTimePKT,
  formatShortDateTimePKT,
} from "../lib/api.ts";

interface AssistantPanelProps {
  user: UserSession;
  messages: ChatMessageView[];
  pendingProposal: ProposalView | null;
  loadingInitial: boolean;
  streaming: boolean;
  streamStatus: string | null;
  chatError: string | null;
  proposalActionLoading: boolean;
  conflictState: {
    error: string;
    nearestSlots: SlotOption[];
  } | null;
  inputText: string;
  onInputChange: (val: string) => void;
  onSendMessage: (text: string) => void;
  onConfirmProposal: (proposalId: string) => void;
  onCancelProposal: (proposalId: string) => void;
  onInspectProvenance: (provenance: Provenance) => void;
  mode: "embedded" | "drawer";
  onClose?: () => void;
}

const STARTER_PROMPTS = [
  "Move my Thursday appointment to Friday 11:00",
  "Parson busy hoon, Friday kar do",
  "Book Dr. Nadia tomorrow at 11:00",
  "Check Dr. Kashif slots on Wednesday",
];

function isEmergencyContent(text: string): boolean {
  return text.includes("EMERGENCY ALERT") || text.includes("call 1122");
}

function formatActionLabel(action: ProposalView["action"]): string {
  if (action === "BOOK") return "booking";
  if (action === "RESCHEDULE") return "reschedule";
  return "cancellation";
}

export function AssistantPanel({
  user,
  messages,
  pendingProposal,
  loadingInitial,
  streaming,
  streamStatus,
  chatError,
  proposalActionLoading,
  conflictState,
  inputText,
  onInputChange,
  onSendMessage,
  onConfirmProposal,
  onCancelProposal,
  onInspectProvenance,
  mode,
  onClose,
}: AssistantPanelProps) {
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamStatus, pendingProposal?.id]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSendMessage(inputText);
  };

  return (
    <section
      aria-label="Booking assistant"
      className={
        mode === "drawer"
          ? "flex flex-col h-full bg-[var(--surface)]"
          : "flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden min-h-[540px] lg:h-[calc(100dvh-160px)]"
      }
    >
      {/* Signature Midnight Indigo Assistant Header */}
      <div className="bg-[var(--ink-panel)] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <MessageSquare
            className="w-4 h-4 text-[var(--accent-bright)] shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h2 className="font-display text-base font-bold tracking-[-0.01em] truncate">
            Booking assistant
          </h2>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline mono text-[11px] text-[var(--accent-bright)]">
            Confirmation required
          </span>
          {mode === "drawer" && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close booking assistant"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto p-4 md:p-5 space-y-4"
        aria-live="polite"
      >
        {loadingInitial && messages.length === 0 ? (
          <div className="rounded-xl bg-[var(--surface-raised)] p-4 text-xs text-[var(--text-secondary)]">
            Loading conversation history...
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl bg-[var(--surface-raised)] p-5 space-y-4">
            <div className="space-y-1">
              <p className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Clinic scheduling for {user.name}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Ask in English or Roman Urdu to check doctor availability,
                book, reschedule, or cancel a visit
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={streaming}
                  onClick={() => onSendMessage(prompt)}
                  className="text-left text-xs px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--ink-panel)] hover:text-white text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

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
                    ? "max-w-[85%] md:max-w-[78%] rounded-xl bg-[var(--ink-panel)] text-white px-4 py-2.5 text-sm"
                    : isEmergency
                      ? "max-w-[92%] md:max-w-[88%] rounded-xl border border-[var(--status-critical)] bg-[var(--status-critical-bg)] text-[var(--status-critical)] px-4 py-3 text-sm space-y-2"
                      : "max-w-[92%] md:max-w-[88%] rounded-xl bg-[var(--surface-raised)] text-[var(--text-primary)] px-4 py-3 text-sm space-y-2"
                }
              >
                {isEmergency && (
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <AlertTriangle
                      className="w-4 h-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Urgent safety notice</span>
                  </div>
                )}
                <p className="whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                </p>

                {!isUser && msg.provenance && (
                  <div className="pt-2 flex items-center justify-between gap-3 border-t border-[var(--border)]">
                    <span className="mono tabular text-xs text-[var(--text-muted)]">
                      {msg.provenance.rulesPassed.length} rules verified
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectProvenance(msg.provenance!)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      <ShieldCheck
                        className="w-4 h-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Inspect provenance</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {pendingProposal && pendingProposal.status === "PENDING" && (
          <div className="rounded-xl border-2 border-[var(--accent-bright)] bg-[var(--bg)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock
                  className="w-4 h-4 text-[var(--accent-ink)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="font-display text-xs font-bold text-[var(--accent-ink)]">
                  Pending {formatActionLabel(pendingProposal.action)}{" "}
                  confirmation
                </span>
              </div>
              <button
                type="button"
                onClick={() => onInspectProvenance(pendingProposal.provenance)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-ink)] hover:underline cursor-pointer"
              >
                <ShieldCheck
                  className="w-4 h-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>Provenance</span>
              </button>
            </div>

            <div className="rounded-lg bg-[var(--surface)] border border-[var(--border)] p-3 space-y-1.5 text-xs">
              <p className="font-semibold text-[var(--text-primary)]">
                {pendingProposal.doctorName} ({pendingProposal.doctorSpeciality}
                )
              </p>
              {pendingProposal.oldStart && (
                <p className="text-[var(--text-secondary)]">
                  Current slot:{" "}
                  <span className="mono tabular font-medium text-[var(--text-primary)]">
                    {formatFullDateTimePKT(pendingProposal.oldStart)}
                  </span>
                </p>
              )}
              {pendingProposal.newStart && (
                <p className="text-[var(--text-primary)]">
                  Proposed slot:{" "}
                  <span className="mono tabular font-semibold text-[var(--accent-ink)]">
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
                  <div className="space-y-2">
                    <p className="font-medium text-[var(--text-primary)]">
                      Nearest available slots
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {conflictState.nearestSlots.map((slot) => (
                        <button
                          key={slot.startTime}
                          type="button"
                          disabled={streaming}
                          onClick={() =>
                            onSendMessage(
                              `Please propose ${pendingProposal.doctorName} on ${slot.label} instead`,
                            )
                          }
                          className="px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] mono tabular text-xs font-medium cursor-pointer"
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
                onClick={() => onConfirmProposal(pendingProposal.id)}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <CheckCircle2
                  className="w-4 h-4"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  {proposalActionLoading ? "Confirming..." : "Confirm change"}
                </span>
              </button>
              <button
                type="button"
                disabled={proposalActionLoading}
                onClick={() => onCancelProposal(pendingProposal.id)}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] disabled:opacity-60 text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <XCircle
                  className="w-4 h-4"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        )}

        {streamStatus && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            <Loader2
              className="w-4 h-4 animate-spin text-[var(--accent-ink)]"
              strokeWidth={1.75}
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
            <AlertCircle
              className="w-4 h-4 shrink-0"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>{chatError}</span>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      <div className="border-t border-[var(--border)] p-4 space-y-2 bg-[var(--surface)]">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <label htmlFor={`assistant-input-${mode}`} className="sr-only">
            Message booking assistant
          </label>
          <input
            id={`assistant-input-${mode}`}
            type="text"
            value={inputText}
            disabled={streaming}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder="Message booking assistant (English or Roman Urdu)"
            className="flex-1 h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] px-3 text-sm text-[var(--text-primary)] focus:bg-[var(--surface)] focus:border-[var(--accent)] focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={streaming || !inputText.trim()}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[var(--ink-panel)] hover:bg-[var(--accent)] disabled:opacity-50 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
        <p className="text-xs text-[var(--text-muted)]">
          Scheduling assistant only. Does not provide medical advice. For
          emergencies, call 1122.
        </p>
      </div>
    </section>
  );
}
