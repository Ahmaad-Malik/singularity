import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  Stethoscope,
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
import { AppShell, type NavItem } from "../components/AppShell.tsx";
import { AssistantPanel } from "../components/AssistantPanel.tsx";
import { ClinicCalendar } from "../components/ClinicCalendar.tsx";
import { ProvenanceDrawer } from "../components/ProvenanceDrawer.tsx";
import {
  cancelProposal,
  confirmProposal,
  extractDateYmdPKT,
  fetchChatMessages,
  fetchMyAppointments,
  formatDateLabelPKT,
  formatFullDateTimePKT,
  formatLongDatePKT,
  formatTimePKT,
  getInitials,
  streamChat,
} from "../lib/api.ts";

interface PatientPageProps {
  clinicName: string;
  clinicToday: string;
  doctors: Doctor[];
  user: UserSession;
  onLogout: () => void;
}

type PatientTab = "dashboard" | "assistant" | "appointments" | "doctors";

const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatWorkingDays(days: number[]): string {
  return days.map((d) => WEEKDAY_SHORT[d - 1] ?? "").join(", ");
}

export function PatientPage({
  clinicName,
  clinicToday,
  doctors,
  user,
  onLogout,
}: PatientPageProps) {
  const [activeTab, setActiveTab] = useState<PatientTab>("dashboard");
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

  const [calendarMonth, setCalendarMonth] = useState(() =>
    clinicToday.slice(0, 7),
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<
    string | null
  >(null);
  const [assistantDrawerOpen, setAssistantDrawerOpen] = useState(false);

  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorSpecialityFilter, setDoctorSpecialityFilter] = useState("All");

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
    if (!assistantDrawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAssistantDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [assistantDrawerOpen]);

  const sendMessage = useCallback(
    async (rawText: string) => {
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
    },
    [streaming, user.email],
  );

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

  const triggerAssistantPrompt = (promptText: string) => {
    if (activeTab === "appointments" || activeTab === "doctors") {
      setAssistantDrawerOpen(true);
    }
    void sendMessage(promptText);
  };

  const openBookingStart = () => {
    if (activeTab === "appointments" || activeTab === "doctors") {
      setAssistantDrawerOpen(true);
    } else if (activeTab === "dashboard") {
      const input = document.getElementById("assistant-input-embedded");
      input?.focus();
    }
    void sendMessage("I would like to book an appointment");
  };

  const bookedDates = useMemo(() => {
    const set = new Set<string>();
    for (const appt of appointments) {
      set.add(extractDateYmdPKT(appt.startTime));
    }
    return set;
  }, [appointments]);

  const filteredDashboardAppointments = useMemo(() => {
    if (!selectedDate) return appointments;
    return appointments.filter(
      (appt) => extractDateYmdPKT(appt.startTime) === selectedDate,
    );
  }, [appointments, selectedDate]);

  const specialities = useMemo(() => {
    const unique = Array.from(new Set(doctors.map((d) => d.speciality)));
    return ["All", ...unique];
  }, [doctors]);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    return doctors.filter((doc) => {
      const matchesSpec =
        doctorSpecialityFilter === "All" ||
        doc.speciality === doctorSpecialityFilter;
      const matchesText =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.speciality.toLowerCase().includes(q);
      return matchesSpec && matchesText;
    });
  }, [doctors, doctorSearch, doctorSpecialityFilter]);

  const navItems: NavItem[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
    {
      id: "assistant",
      label: "Assistant",
      icon: MessageSquare,
      count: pendingProposal?.status === "PENDING" ? 1 : undefined,
    },
    {
      id: "appointments",
      label: "Appointments",
      icon: Calendar,
      count: appointments.length,
    },
    {
      id: "doctors",
      label: "Doctors",
      icon: Stethoscope,
      count: doctors.length,
    },
  ];

  const pageTitles: Record<PatientTab, string> = {
    dashboard: "Dashboard",
    assistant: "Booking assistant",
    appointments: "Appointments",
    doctors: "Clinic doctors",
  };

  return (
    <AppShell
      clinicName={clinicName}
      clinicToday={clinicToday}
      portalLabel="Patient portal"
      pageTitle={pageTitles[activeTab]}
      user={user}
      navItems={navItems}
      activeNav={activeTab}
      onSelectNav={(id) => {
        setActiveTab(id as PatientTab);
        if (id === "dashboard" || id === "assistant") {
          setAssistantDrawerOpen(false);
        }
      }}
      onLogout={onLogout}
    >
      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-critical)] bg-[var(--status-critical-bg)] p-4 text-xs text-[var(--status-critical)] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      )}

      {activeTab === "dashboard" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Patient schedule
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {formatLongDatePKT(clinicToday)}
              </p>
            </div>
            <button
              type="button"
              onClick={openBookingStart}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-medium text-[var(--accent-contrast)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              <span>New booking</span>
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.1fr)_minmax(380px,0.9fr)] gap-6 items-start">
            <div className="space-y-6 min-w-0">
              <ClinicCalendar
                month={calendarMonth}
                onChangeMonth={setCalendarMonth}
                clinicToday={clinicToday}
                selectedDate={selectedDate}
                onSelectDate={(ymd) =>
                  setSelectedDate((prev) => (prev === ymd ? null : ymd))
                }
                mode="patient"
                bookedDates={bookedDates}
              />

              <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      Upcoming appointments
                    </h2>
                    {selectedDate && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        Filtered to {formatDateLabelPKT(selectedDate)}
                      </p>
                    )}
                  </div>
                  {selectedDate ? (
                    <button
                      type="button"
                      onClick={() => setSelectedDate(null)}
                      className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      Show all
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActiveTab("appointments")}
                      className="h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      View all
                    </button>
                  )}
                </div>

                {loadingInitial ? (
                  <div className="p-5 text-xs text-[var(--text-secondary)]">
                    Loading appointments...
                  </div>
                ) : filteredDashboardAppointments.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <Calendar
                      className="w-4 h-4 mx-auto text-[var(--text-muted)]"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {selectedDate
                        ? "No appointments on this date"
                        : "No active appointments"}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Use the booking assistant to check available slots and confirm a visit
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                          <th className="py-2 px-4 font-medium">Date</th>
                          <th className="py-2 px-4 font-medium">Time</th>
                          <th className="py-2 px-4 font-medium">Doctor</th>
                          <th className="py-2 px-4 font-medium hidden sm:table-cell">
                            Speciality
                          </th>
                          <th className="py-2 px-4 font-medium">Status</th>
                          <th className="py-2 px-4 font-medium w-8">
                            <span className="sr-only">Open</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {filteredDashboardAppointments.map((appt) => (
                          <tr
                            key={appt.id}
                            onClick={() => {
                              setSelectedAppointmentId(appt.id);
                              setActiveTab("appointments");
                            }}
                            className="hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
                          >
                            <td className="py-3 px-4 mono tabular text-[var(--text-primary)] whitespace-nowrap">
                              {formatDateLabelPKT(appt.startTime)}
                            </td>
                            <td className="py-3 px-4 mono tabular font-medium text-[var(--accent)] whitespace-nowrap">
                              {formatTimePKT(appt.startTime)}
                            </td>
                            <td className="py-3 px-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
                              {appt.doctorName}
                            </td>
                            <td className="py-3 px-4 text-[var(--text-secondary)] hidden sm:table-cell">
                              {appt.doctorSpeciality}
                            </td>
                            <td className="py-3 px-4">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                                <CheckCircle2
                                  className="w-4 h-4"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                                <span>Booked</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[var(--text-muted)]">
                              <ChevronRight
                                className="w-4 h-4"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            <div className="xl:sticky xl:top-20">
              <AssistantPanel
                user={user}
                messages={messages}
                pendingProposal={pendingProposal}
                loadingInitial={loadingInitial}
                streaming={streaming}
                streamStatus={streamStatus}
                chatError={chatError}
                proposalActionLoading={proposalActionLoading}
                conflictState={conflictState}
                inputText={inputText}
                onInputChange={setInputText}
                onSendMessage={(text) => void sendMessage(text)}
                onConfirmProposal={(id) => void handleConfirmProposal(id)}
                onCancelProposal={(id) => void handleCancelProposal(id)}
                onInspectProvenance={setActiveProvenance}
                mode="embedded"
              />
            </div>
          </div>
        </div>
      )}

      {activeTab === "assistant" && (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
          <AssistantPanel
            user={user}
            messages={messages}
            pendingProposal={pendingProposal}
            loadingInitial={loadingInitial}
            streaming={streaming}
            streamStatus={streamStatus}
            chatError={chatError}
            proposalActionLoading={proposalActionLoading}
            conflictState={conflictState}
            inputText={inputText}
            onInputChange={setInputText}
            onSendMessage={(text) => void sendMessage(text)}
            onConfirmProposal={(id) => void handleConfirmProposal(id)}
            onCancelProposal={(id) => void handleCancelProposal(id)}
            onInspectProvenance={setActiveProvenance}
            mode="embedded"
          />

          <aside className="space-y-5">
            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  My appointments
                </h2>
                <span className="mono tabular text-xs text-[var(--text-muted)]">
                  {appointments.length} active
                </span>
              </div>

              {appointments.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No active appointments booked
                </p>
              ) : (
                <ul className="space-y-2">
                  {appointments.map((appt) => (
                    <li
                      key={appt.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-1"
                    >
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        {appt.doctorName}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {appt.doctorSpeciality}
                      </p>
                      <p className="mono tabular text-xs font-medium text-[var(--accent)]">
                        {formatFullDateTimePKT(appt.startTime)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                Clinic doctors and hours
              </h2>
              <ul className="space-y-2">
                {doctors.map((doc) => (
                  <li
                    key={doc.id}
                    className="rounded-lg border border-[var(--border)] p-3 space-y-1"
                  >
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      {doc.name}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {doc.speciality}
                    </p>
                    <p className="mono tabular text-xs text-[var(--text-muted)]">
                      {formatWorkingDays(doc.workingDays)} · {doc.startTime}–
                      {doc.endTime} PKT
                    </p>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-[var(--text-muted)]">
                Closed Saturday and Sunday. All visits are 30 minutes.
              </p>
            </section>
          </aside>
        </div>
      )}

      {activeTab === "appointments" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
                Appointments
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Active bookings for {user.name}
              </p>
            </div>
            <button
              type="button"
              onClick={openBookingStart}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-sm font-medium text-[var(--accent-contrast)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              <span>New booking</span>
            </button>
          </div>

          {loadingInitial ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-xs text-[var(--text-secondary)]">
              Loading appointments...
            </div>
          ) : appointments.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
              <Calendar
                className="w-4 h-4 mx-auto text-[var(--text-muted)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="space-y-1">
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  No appointments scheduled
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Ask the assistant to check open slots and propose a booking
                </p>
              </div>
              <button
                type="button"
                onClick={openBookingStart}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-medium text-[var(--accent-contrast)] transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                <span>Ask assistant to book</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {appointments.map((appt) => {
                const isSelected = selectedAppointmentId === appt.id;
                return (
                  <article
                    key={appt.id}
                    className={`rounded-xl border bg-[var(--surface)] p-5 space-y-4 ${
                      isSelected
                        ? "border-[var(--accent)]"
                        : "border-[var(--border)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-medium mono shrink-0">
                          {getInitials(appt.doctorName)}
                        </div>
                        <div className="space-y-0.5">
                          <h2 className="text-base font-medium text-[var(--text-primary)]">
                            {appt.doctorName}
                          </h2>
                          <p className="text-xs text-[var(--text-secondary)]">
                            {appt.doctorSpeciality}
                          </p>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--status-optimal-bg)] text-[var(--status-optimal)]">
                        <CheckCircle2
                          className="w-4 h-4"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>Booked</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                        <span className="block text-xs text-[var(--text-muted)]">
                          Date and time (PKT)
                        </span>
                        <span className="block mono tabular text-xs font-medium text-[var(--accent)]">
                          {formatFullDateTimePKT(appt.startTime)}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                        <span className="block text-xs text-[var(--text-muted)]">
                          Visit duration
                        </span>
                        <span className="block mono tabular text-xs font-medium text-[var(--text-primary)]">
                          {formatTimePKT(appt.startTime)} –{" "}
                          {formatTimePKT(appt.endTime)} (30 min)
                        </span>
                      </div>
                      <div className="rounded-lg bg-[var(--surface-raised)] p-3 space-y-1">
                        <span className="block text-xs text-[var(--text-muted)]">
                          Reason
                        </span>
                        <span className="block text-xs font-medium text-[var(--text-primary)]">
                          {appt.reason || "Consultation"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          triggerAssistantPrompt(
                            `I want to reschedule my appointment with ${appt.doctorName} on ${formatFullDateTimePKT(appt.startTime)}`,
                          )
                        }
                        className="h-9 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          triggerAssistantPrompt(
                            `Please cancel my appointment with ${appt.doctorName} on ${formatFullDateTimePKT(appt.startTime)}`,
                          )
                        }
                        className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--status-critical-bg)] hover:border-[var(--status-critical)] text-xs font-medium text-[var(--status-critical)] transition-colors cursor-pointer"
                      >
                        Cancel appointment
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === "doctors" && (
        <div className="space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-medium tracking-[-0.015em] text-[var(--text-primary)]">
              Clinic doctors
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Select a doctor to check available 30-minute slots
            </p>
          </div>

          <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label
                htmlFor="doctor-search"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Search doctors
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-3"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <input
                  id="doctor-search"
                  type="text"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search by name or speciality"
                  className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] pl-9 pr-3 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="doctor-speciality-filter"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Speciality
              </label>
              <select
                id="doctor-speciality-filter"
                value={doctorSpecialityFilter}
                onChange={(e) => setDoctorSpecialityFilter(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]"
              >
                {specialities.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec === "All" ? "All specialities" : spec}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {filteredDoctors.length === 0 ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                No matching doctors
              </p>
              <button
                type="button"
                onClick={() => {
                  setDoctorSearch("");
                  setDoctorSpecialityFilter("All");
                }}
                className="h-9 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-raised)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {filteredDoctors.map((doc) => (
                <article
                  key={doc.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center text-xs font-medium mono shrink-0">
                        {getInitials(doc.name)}
                      </div>
                      <div>
                        <h2 className="text-base font-medium text-[var(--text-primary)]">
                          {doc.name}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {doc.speciality}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-[var(--text-muted)]">
                          Working days
                        </span>
                        <span className="font-medium text-[var(--text-primary)] text-right">
                          {formatWorkingDays(doc.workingDays)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[var(--text-muted)]">Hours</span>
                        <span className="mono tabular font-medium text-[var(--text-primary)]">
                          {doc.startTime}–{doc.endTime} PKT
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[var(--text-muted)]">
                          Visit length
                        </span>
                        <span className="mono tabular font-medium text-[var(--text-primary)]">
                          {doc.slotMinutes}-min visits
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      triggerAssistantPrompt(
                        `What slots are available with ${doc.name}?`,
                      )
                    }
                    className="w-full h-9 px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent)] text-xs font-medium text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    Check available slots
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {(activeTab === "appointments" || activeTab === "doctors") &&
        !assistantDrawerOpen && (
          <button
            type="button"
            onClick={() => setAssistantDrawerOpen(true)}
            className="fixed right-6 bottom-6 z-30 h-11 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] shadow-[var(--shadow-md)] inline-flex items-center gap-2 text-sm font-medium transition-colors cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Booking assistant</span>
            {pendingProposal?.status === "PENDING" && (
              <span
                className="w-2 h-2 rounded-full bg-[var(--status-watch-bg)]"
                aria-label="Pending proposal"
              />
            )}
          </button>
        )}

      {assistantDrawerOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/30"
          onClick={() => setAssistantDrawerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Booking assistant"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-[var(--shadow-md)]"
          >
            <AssistantPanel
              user={user}
              messages={messages}
              pendingProposal={pendingProposal}
              loadingInitial={loadingInitial}
              streaming={streaming}
              streamStatus={streamStatus}
              chatError={chatError}
              proposalActionLoading={proposalActionLoading}
              conflictState={conflictState}
              inputText={inputText}
              onInputChange={setInputText}
              onSendMessage={(text) => void sendMessage(text)}
              onConfirmProposal={(id) => void handleConfirmProposal(id)}
              onCancelProposal={(id) => void handleCancelProposal(id)}
              onInspectProvenance={setActiveProvenance}
              mode="drawer"
              onClose={() => setAssistantDrawerOpen(false)}
            />
          </div>
        </div>
      )}

      <ProvenanceDrawer
        provenance={activeProvenance}
        onClose={() => setActiveProvenance(null)}
      />
    </AppShell>
  );
}
