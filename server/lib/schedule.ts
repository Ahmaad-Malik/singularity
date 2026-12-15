import type {
  Doctor,
  DoctorAppointmentView,
  DoctorDayGrid,
  DoctorSlotCell,
  Provenance,
  SlotOption,
} from "../../shared/contracts.js";
import {
  addDays,
  addMinutesToIso,
  buildKarachiIso,
  extractKarachiDateAndTime,
  formatFullDate,
  formatFullDateTime,
  getClinicNowIso,
  getIsoWeekday,
  getWeekdayName,
} from "./clock.js";

export const SEEDED_DOCTORS: Doctor[] = [
  {
    id: "dr-nadia",
    name: "Dr. Nadia Rehman",
    speciality: "General Physician",
    workingDays: [1, 2, 3, 4, 5],
    startTime: "10:00",
    endTime: "13:00",
    slotMinutes: 30,
  },
  {
    id: "dr-kashif",
    name: "Dr. Kashif Mir",
    speciality: "Dentist",
    workingDays: [1, 3, 5],
    startTime: "15:00",
    endTime: "18:00",
    slotMinutes: 30,
  },
  {
    id: "dr-amna",
    name: "Dr. Amna Farooq",
    speciality: "Paediatrician (children)",
    workingDays: [2, 4],
    startTime: "11:00",
    endTime: "14:00",
    slotMinutes: 30,
  },
];

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function formatMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function isClinicOpenDay(dateStr: string): boolean {
  const weekday = getIsoWeekday(dateStr);
  return weekday >= 1 && weekday <= 5;
}

export function formatWorkingDaysList(workingDays: number[]): string {
  return workingDays.map((d) => getWeekdayName(d)).join(", ");
}

export function getNextClinicOpenDate(dateStr: string): string {
  for (let i = 1; i <= 7; i += 1) {
    const candidate = addDays(dateStr, i);
    if (isClinicOpenDay(candidate)) {
      return candidate;
    }
  }
  return addDays(dateStr, 1);
}

/**
 * Generates all 30-minute slot windows for a doctor on a given YYYY-MM-DD date.
 * Returns empty array if the clinic is closed or the doctor does not work on that weekday.
 */
export function generateDoctorDaySlots(
  doctor: Doctor,
  dateStr: string,
): Array<{ startTime: string; endTime: string; timeHHMM: string }> {
  if (!isClinicOpenDay(dateStr)) {
    return [];
  }
  const weekday = getIsoWeekday(dateStr);
  if (!doctor.workingDays.includes(weekday)) {
    return [];
  }

  const startMins = parseMinutes(doctor.startTime);
  const endMins = parseMinutes(doctor.endTime);
  const slots: Array<{ startTime: string; endTime: string; timeHHMM: string }> =
    [];

  for (
    let mins = startMins;
    mins + doctor.slotMinutes <= endMins;
    mins += doctor.slotMinutes
  ) {
    const timeHHMM = formatMinutes(mins);
    const startTime = buildKarachiIso(dateStr, timeHHMM);
    const endTime = addMinutesToIso(startTime, doctor.slotMinutes);
    slots.push({ startTime, endTime, timeHHMM });
  }
  return slots;
}

/**
 * Generates nominal slot windows even on closed/off days (used to render DoctorDayGrid).
 */
export function generateNominalDoctorSlots(
  doctor: Doctor,
  dateStr: string,
): Array<{ startTime: string; endTime: string; timeHHMM: string }> {
  const startMins = parseMinutes(doctor.startTime);
  const endMins = parseMinutes(doctor.endTime);
  const slots: Array<{ startTime: string; endTime: string; timeHHMM: string }> =
    [];
  for (
    let mins = startMins;
    mins + doctor.slotMinutes <= endMins;
    mins += doctor.slotMinutes
  ) {
    const timeHHMM = formatMinutes(mins);
    const startTime = buildKarachiIso(dateStr, timeHHMM);
    const endTime = addMinutesToIso(startTime, doctor.slotMinutes);
    slots.push({ startTime, endTime, timeHHMM });
  }
  return slots;
}

export interface SlotValidationResult {
  valid: boolean;
  code?:
    | "CLINIC_CLOSED"
    | "DOCTOR_OFF_DAY"
    | "INVALID_SLOT_BOUNDARY"
    | "IN_PAST"
    | "SLOT_OCCUPIED";
  reason?: string;
  normalizedStartIso: string;
  normalizedEndIso: string;
  provenance: Provenance;
}

export function validateSlotRequest(
  doctor: Doctor,
  targetStartIso: string,
  bookedStartIsos: string[],
  clinicNowIso = getClinicNowIso(),
): SlotValidationResult {
  const { date, time, iso: normalizedStartIso } =
    extractKarachiDateAndTime(targetStartIso);
  const normalizedEndIso = addMinutesToIso(normalizedStartIso, doctor.slotMinutes);
  const slotId = `${doctor.id}:${normalizedStartIso}`;
  const checkedAt = clinicNowIso;
  const rulesPassed: string[] = [];

  const fail = (
    code: NonNullable<SlotValidationResult["code"]>,
    reason: string,
  ): SlotValidationResult => ({
    valid: false,
    code,
    reason,
    normalizedStartIso,
    normalizedEndIso,
    provenance: {
      sourceTable: "appointments",
      slotId,
      checkedAt,
      rulesPassed,
    },
  });

  // 1. Clinic open check (Mon-Fri)
  if (!isClinicOpenDay(date)) {
    const nextOpen = getNextClinicOpenDate(date);
    return fail(
      "CLINIC_CLOSED",
      `ShifaCare Family Clinic is closed on ${getWeekdayName(getIsoWeekday(date))} (${formatFullDate(date)}). The next open clinic day is ${formatFullDate(nextOpen)}.`,
    );
  }
  rulesPassed.push("clinic_open");

  // 2. Doctor working day check
  const weekday = getIsoWeekday(date);
  if (!doctor.workingDays.includes(weekday)) {
    return fail(
      "DOCTOR_OFF_DAY",
      `${doctor.name} (${doctor.speciality}) does not work on ${getWeekdayName(weekday)} (${formatFullDate(date)}). Working days are ${formatWorkingDaysList(doctor.workingDays)} from ${doctor.startTime} to ${doctor.endTime}.`,
    );
  }
  rulesPassed.push("doctor_working_day");

  // 3. Exact 30-minute boundary within doctor working hours
  const validSlots = generateDoctorDaySlots(doctor, date);
  const matchingSlot = validSlots.find((s) => s.timeHHMM === time);
  if (!matchingSlot) {
    const lastStartMins = parseMinutes(doctor.endTime) - doctor.slotMinutes;
    return fail(
      "INVALID_SLOT_BOUNDARY",
      `${time} is outside ${doctor.name}'s bookable 30-minute slots. ${doctor.name} sees patients from ${doctor.startTime} to ${doctor.endTime} (last bookable slot at ${formatMinutes(lastStartMins)}).`,
    );
  }
  rulesPassed.push("slot_boundary_30m");

  // 4. Past-time guard against clinic clock
  if (Date.parse(normalizedStartIso) < Date.parse(clinicNowIso)) {
    return fail(
      "IN_PAST",
      `${formatFullDateTime(normalizedStartIso)} is in the past relative to clinic time (${formatFullDateTime(clinicNowIso)}).`,
    );
  }
  rulesPassed.push("not_in_past");

  // 5. Vacancy check
  const bookedSet = new Set(
    bookedStartIsos.map((b) => extractKarachiDateAndTime(b).iso),
  );
  if (bookedSet.has(normalizedStartIso)) {
    return fail(
      "SLOT_OCCUPIED",
      `${doctor.name} already has a booked appointment on ${formatFullDateTime(normalizedStartIso)}.`,
    );
  }
  rulesPassed.push("slot_free");

  return {
    valid: true,
    normalizedStartIso,
    normalizedEndIso,
    provenance: {
      sourceTable: "appointments",
      slotId,
      checkedAt,
      rulesPassed,
    },
  };
}

/**
 * Finds the N nearest free slots for a doctor starting from the target date/time,
 * searching across up to `searchDays` days forward from the clinic date (or target date).
 */
export function findNearestFreeSlots(
  doctor: Doctor,
  targetStartIso: string,
  bookedStartIsos: string[],
  count = 3,
  searchDays = 14,
  clinicNowIso = getClinicNowIso(),
): SlotOption[] {
  const bookedSet = new Set(
    bookedStartIsos.map((b) => extractKarachiDateAndTime(b).iso),
  );
  const targetMs = Date.parse(targetStartIso);
  const clinicNowMs = Date.parse(clinicNowIso);
  const { date: clinicToday } = extractKarachiDateAndTime(clinicNowIso);
  const { date: targetDate } = extractKarachiDateAndTime(targetStartIso);
  const baseDate =
    Date.parse(buildKarachiIso(targetDate, "00:00")) >=
    Date.parse(buildKarachiIso(clinicToday, "00:00"))
      ? targetDate
      : clinicToday;

  const candidates: Array<{
    startTime: string;
    endTime: string;
    label: string;
    distanceMs: number;
    startMs: number;
  }> = [];

  for (let offset = -1; offset <= searchDays; offset += 1) {
    const candidateDate = addDays(baseDate, offset);
    const daySlots = generateDoctorDaySlots(doctor, candidateDate);
    for (const slot of daySlots) {
      const startMs = Date.parse(slot.startTime);
      if (startMs < clinicNowMs) continue;
      if (bookedSet.has(slot.startTime)) continue;
      candidates.push({
        startTime: slot.startTime,
        endTime: slot.endTime,
        label: formatFullDateTime(slot.startTime),
        distanceMs: Math.abs(startMs - targetMs),
        startMs,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.distanceMs !== b.distanceMs) return a.distanceMs - b.distanceMs;
    return a.startMs - b.startMs;
  });

  return candidates.slice(0, count).map(({ startTime, endTime, label }) => ({
    startTime,
    endTime,
    label,
  }));
}

export function buildDoctorDayGrid(
  doctor: Doctor,
  dateStr: string,
  appointments: DoctorAppointmentView[],
): DoctorDayGrid {
  const weekday = getIsoWeekday(dateStr);
  const isClinicOpen = isClinicOpenDay(dateStr);
  const isDoctorWorking = isClinicOpen && doctor.workingDays.includes(weekday);
  const nominalSlots = generateNominalDoctorSlots(doctor, dateStr);

  const bookedByStart = new Map<string, DoctorAppointmentView>();
  for (const appt of appointments) {
    if (appt.status === "BOOKED") {
      const normalized = extractKarachiDateAndTime(appt.startTime).iso;
      bookedByStart.set(normalized, appt);
    }
  }

  const cells: DoctorSlotCell[] = nominalSlots.map((slot) => {
    const appointment = bookedByStart.get(slot.startTime) ?? null;
    let status: DoctorSlotCell["status"];
    if (!isClinicOpen) {
      status = "CLOSED";
    } else if (!isDoctorWorking) {
      status = "OFF_DAY";
    } else if (appointment) {
      status = "BOOKED";
    } else {
      status = "FREE";
    }

    return {
      startTime: slot.startTime,
      endTime: slot.endTime,
      timeLabel: slot.timeHHMM,
      status,
      appointment,
    };
  });

  return {
    date: dateStr,
    dateLabel: formatFullDate(dateStr),
    weekday,
    isClinicOpen,
    isDoctorWorking,
    slots: cells,
  };
}
