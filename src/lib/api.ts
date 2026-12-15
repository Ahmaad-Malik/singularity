import type {
  AdminAppointmentView,
  AppointmentView,
  ChangeLogView,
  ChatMessageView,
  Doctor,
  DoctorAppointmentView,
  DoctorDayGrid,
  ProposalView,
  SlotOccupancySummary,
  SlotOption,
  UserSession,
} from "../../shared/contracts.ts";

export interface MetaResponse {
  clinicName: string;
  clinicToday: string;
  clinicNowIso: string;
  timezone: string;
  doctors: Doctor[];
}

export interface MyAppointmentsResponse {
  appointments: AppointmentView[];
  pendingProposal: ProposalView | null;
}

export type ConfirmProposalResult =
  | {
      ok: true;
      appointment: AppointmentView;
      changeLog: ChangeLogView;
      proposal: ProposalView;
      confirmationMessage: ChatMessageView;
    }
  | {
      ok: false;
      status: number;
      error: string;
      nearestSlots: SlotOption[];
    };

export interface AdminAppointmentsResponse {
  appointments: AdminAppointmentView[];
  changeLogs: ChangeLogView[];
  slotSummary: SlotOccupancySummary[];
}

export interface DoctorScheduleResponse {
  doctor: Doctor;
  startDate: string;
  days: DoctorDayGrid[];
  appointments: DoctorAppointmentView[];
  changeLogs: ChangeLogView[];
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function requestJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const msg =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return data as T;
}

export async function fetchMeta(): Promise<MetaResponse> {
  return requestJson<MetaResponse>("/api/meta");
}

export async function fetchMe(): Promise<{ user: UserSession } | null> {
  try {
    return await requestJson<{ user: UserSession }>("/api/auth/me");
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export async function login(
  email: string,
  password: string,
): Promise<{ user: UserSession }> {
  return requestJson<{ user: UserSession }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<void> {
  await requestJson<{ ok: boolean }>("/api/auth/logout", {
    method: "POST",
  });
}

export async function fetchMyAppointments(): Promise<MyAppointmentsResponse> {
  return requestJson<MyAppointmentsResponse>("/api/appointments/me");
}

export async function confirmProposal(
  proposalId: string,
): Promise<ConfirmProposalResult> {
  const res = await fetch("/api/appointments/confirm", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ proposalId }),
  });

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error:
        typeof data.error === "string"
          ? data.error
          : "Could not confirm proposal.",
      nearestSlots: Array.isArray(data.nearestSlots)
        ? (data.nearestSlots as SlotOption[])
        : [],
    };
  }

  return {
    ok: true,
    appointment: data.appointment as AppointmentView,
    changeLog: data.changeLog as ChangeLogView,
    proposal: data.proposal as ProposalView,
    confirmationMessage: data.confirmationMessage as ChatMessageView,
  };
}

export async function cancelProposal(
  proposalId: string,
): Promise<{ proposal: ProposalView }> {
  return requestJson<{ proposal: ProposalView }>(
    "/api/appointments/cancel-proposal",
    {
      method: "POST",
      body: JSON.stringify({ proposalId }),
    },
  );
}

export async function fetchChatMessages(): Promise<{
  messages: ChatMessageView[];
}> {
  return requestJson<{ messages: ChatMessageView[] }>("/api/chat/messages");
}

export interface ChatStreamHandlers {
  onStatus?: (label: string) => void;
  onMessage?: (payload: {
    message: ChatMessageView;
    appointmentsUpdated: boolean;
  }) => void;
  onError?: (payload: { error: string; code: string }) => void;
}

export async function streamChat(
  message: string,
  handlers: ChatStreamHandlers,
): Promise<void> {
  const res = await fetch("/api/chat", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message }),
  });

  if (!res.ok) {
    let errMsg = `Chat request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) errMsg = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(errMsg, res.status);
  }

  if (!res.body) {
    throw new ApiError("Streaming response unavailable.", 500);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const processFrame = (frame: string) => {
    const lines = frame.split("\n");
    let eventName = "message";
    const dataLines: string[] = [];

    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }

    if (eventName === "status") {
      const label =
        typeof parsed === "object" &&
        parsed !== null &&
        "label" in parsed &&
        typeof (parsed as { label?: unknown }).label === "string"
          ? (parsed as { label: string }).label
          : "Working...";
      handlers.onStatus?.(label);
    } else if (eventName === "message") {
      handlers.onMessage?.(
        parsed as { message: ChatMessageView; appointmentsUpdated: boolean },
      );
    } else if (eventName === "error") {
      handlers.onError?.(parsed as { error: string; code: string });
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    let separatorIdx = buffer.indexOf("\n\n");
    while (separatorIdx !== -1) {
      const frame = buffer.slice(0, separatorIdx).trim();
      buffer = buffer.slice(separatorIdx + 2);
      if (frame) processFrame(frame);
      separatorIdx = buffer.indexOf("\n\n");
    }
  }

  const tail = buffer.trim();
  if (tail) {
    processFrame(tail);
  }
}

export async function fetchAdminAppointments(filters: {
  doctorId?: string;
  date?: string;
}): Promise<AdminAppointmentsResponse> {
  const params = new URLSearchParams();
  if (filters.doctorId) params.set("doctorId", filters.doctorId);
  if (filters.date) params.set("date", filters.date);
  const qs = params.toString();
  return requestJson<AdminAppointmentsResponse>(
    `/api/admin/appointments${qs ? `?${qs}` : ""}`,
  );
}

export async function resetAdminDemo(): Promise<{
  ok: boolean;
  appointmentsCount: number;
}> {
  return requestJson<{ ok: boolean; appointmentsCount: number }>(
    "/api/admin/reset",
    { method: "POST" },
  );
}

export async function fetchDoctorSchedule(params: {
  date?: string;
  days?: number;
}): Promise<DoctorScheduleResponse> {
  const qs = new URLSearchParams();
  if (params.date) qs.set("date", params.date);
  if (params.days) qs.set("days", String(params.days));
  const queryStr = qs.toString();
  return requestJson<DoctorScheduleResponse>(
    `/api/doctor/schedule${queryStr ? `?${queryStr}` : ""}`,
  );
}

// Fixed UTC+05:00 PKT formatters (browser timezone-independent)
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;
const FULL_WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function toShiftedPktDate(isoOrYmd: string): Date {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(isoOrYmd.trim())
    ? `${isoOrYmd.trim()}T09:00:00+05:00`
    : isoOrYmd;
  const ms = Date.parse(normalized);
  return new Date(ms + PKT_OFFSET_MS);
}

export function formatFullDateTimePKT(iso: string): string {
  const d = toShiftedPktDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const wd = FULL_WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  const mon = FULL_MONTHS[d.getUTCMonth()];
  const yr = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${wd} ${day} ${mon} ${yr} at ${hh}:${mm}`;
}

export function formatShortDateTimePKT(iso: string): string {
  const d = toShiftedPktDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const wd = SHORT_WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  const mon = SHORT_MONTHS[d.getUTCMonth()];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${wd} ${day} ${mon} ${hh}:${mm}`;
}

export function formatDateLabelPKT(dateOrIso: string): string {
  const d = toShiftedPktDate(dateOrIso);
  if (Number.isNaN(d.getTime())) return dateOrIso;
  const wd = SHORT_WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  const mon = SHORT_MONTHS[d.getUTCMonth()];
  const yr = d.getUTCFullYear();
  return `${wd} ${day} ${mon} ${yr}`;
}

export function extractDateYmdPKT(iso: string): string {
  const d = toShiftedPktDate(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const yr = d.getUTCFullYear();
  const mon = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${yr}-${mon}-${day}`;
}

export function formatTimePKT(iso: string): string {
  const d = toShiftedPktDate(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatLongDatePKT(dateOrIso: string): string {
  const d = toShiftedPktDate(dateOrIso);
  if (Number.isNaN(d.getTime())) return dateOrIso;
  const wd = FULL_WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  const mon = FULL_MONTHS[d.getUTCMonth()];
  const yr = d.getUTCFullYear();
  return `${wd}, ${day} ${mon} ${yr}`;
}

export function formatMonthYearUTC(ym: string): string {
  const parts = ym.split("-").map(Number);
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return ym;
  }
  const mon = FULL_MONTHS[parts[1] - 1] ?? "";
  return `${mon} ${parts[0]}`;
}

export function shiftMonthYm(ym: string, delta: number): string {
  const [yr, mon] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(yr, mon - 1 + delta, 1));
  const nextYr = d.getUTCFullYear();
  const nextMon = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${nextYr}-${nextMon}`;
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/^Dr\.\s*/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "SC";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function maskName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => `${part[0]}***`)
    .join(" ");
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const dotIdx = domain.lastIndexOf(".");
  const domainHead = dotIdx > 0 ? domain.slice(0, dotIdx) : domain;
  const tld = dotIdx > 0 ? domain.slice(dotIdx) : "";
  return `${local[0]}***@${domainHead[0]}***${tld}`;
}
