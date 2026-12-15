import { describe, expect, it } from "vitest";
import {
  buildRelativeCalendarTable,
  formatFullDateTime,
  getClinicNowIso,
  getClinicToday,
} from "../clock.js";
import {
  SEEDED_DOCTORS,
  buildDoctorDayGrid,
  findNearestFreeSlots,
  generateDoctorDaySlots,
  validateSlotRequest,
} from "../schedule.js";

const nadia = SEEDED_DOCTORS.find((d) => d.id === "dr-nadia")!;
const kashif = SEEDED_DOCTORS.find((d) => d.id === "dr-kashif")!;
const amna = SEEDED_DOCTORS.find((d) => d.id === "dr-amna")!;

describe("clock and relative dates", () => {
  it("anchors CLINIC_TODAY to 2026-12-15 09:00 Asia/Karachi", () => {
    expect(getClinicToday()).toBe("2026-12-15");
    expect(getClinicNowIso()).toBe("2026-12-15T09:00:00+05:00");
  });

  it("maps kal, parson, Friday, weekend closed, and next Monday correctly", () => {
    const table = buildRelativeCalendarTable(14);
    expect(table).toContain(
      "2026-12-15: Tuesday 15 December 2026 (today / aaj)",
    );
    expect(table).toContain(
      "2026-12-16: Wednesday 16 December 2026 (tomorrow / kal)",
    );
    expect(table).toContain(
      "2026-12-17: Thursday 17 December 2026 (day after tomorrow / parson)",
    );
    expect(table).toContain(
      "2026-12-18: Friday 18 December 2026 (this Friday)",
    );
    expect(table).toContain(
      "2026-12-19: Saturday 19 December 2026 (CLINIC CLOSED)",
    );
    expect(table).toContain(
      "2026-12-20: Sunday 20 December 2026 (CLINIC CLOSED)",
    );
    expect(table).toContain(
      "2026-12-21: Monday 21 December 2026 (next Monday)",
    );
  });

  it("formats full date and time in Asia/Karachi", () => {
    expect(formatFullDateTime("2026-12-18T11:00:00+05:00")).toBe(
      "Friday 18 December 2026 at 11:00",
    );
  });
});

describe("schedule validation and slot generation", () => {
  it("generates exact 30-min slots up to 30 minutes before close", () => {
    const nadiaSlots = generateDoctorDaySlots(nadia, "2026-12-18");
    expect(nadiaSlots.map((s) => s.timeHHMM)).toEqual([
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "12:00",
      "12:30",
    ]);

    const kashifWed = generateDoctorDaySlots(kashif, "2026-12-16");
    expect(kashifWed.map((s) => s.timeHHMM)).toEqual([
      "15:00",
      "15:30",
      "16:00",
      "16:30",
      "17:00",
      "17:30",
    ]);
  });

  it("allows Dr. Nadia 12:30 and rejects 13:00", () => {
    const valid = validateSlotRequest(
      nadia,
      "2026-12-18T12:30:00+05:00",
      [],
      "2026-12-15T09:00:00+05:00",
    );
    expect(valid.valid).toBe(true);
    expect(valid.provenance.rulesPassed).toContain("slot_free");

    const invalid = validateSlotRequest(
      nadia,
      "2026-12-18T13:00:00+05:00",
      [],
      "2026-12-15T09:00:00+05:00",
    );
    expect(invalid.valid).toBe(false);
    expect(invalid.code).toBe("INVALID_SLOT_BOUNDARY");
  });

  it("rejects Saturday and Sunday as clinic closed", () => {
    const sat = validateSlotRequest(
      nadia,
      "2026-12-19T11:00:00+05:00",
      [],
      "2026-12-15T09:00:00+05:00",
    );
    expect(sat.valid).toBe(false);
    expect(sat.code).toBe("CLINIC_CLOSED");
    expect(sat.reason).toContain("Monday 21 December 2026");
  });

  it("rejects Dr. Kashif on Tuesday (off-day) and Dr. Amna on Wednesday", () => {
    const kashifTue = validateSlotRequest(
      kashif,
      "2026-12-15T15:00:00+05:00",
      [],
      "2026-12-15T09:00:00+05:00",
    );
    expect(kashifTue.valid).toBe(false);
    expect(kashifTue.code).toBe("DOCTOR_OFF_DAY");
    expect(kashifTue.reason).toContain("Monday, Wednesday, Friday");

    const amnaWed = validateSlotRequest(
      amna,
      "2026-12-16T11:00:00+05:00",
      [],
      "2026-12-15T09:00:00+05:00",
    );
    expect(amnaWed.valid).toBe(false);
    expect(amnaWed.code).toBe("DOCTOR_OFF_DAY");
  });

  it("rejects slots in the past", () => {
    const past = validateSlotRequest(
      nadia,
      "2026-12-14T11:00:00+05:00",
      [],
      "2026-12-15T09:00:00+05:00",
    );
    expect(past.valid).toBe(false);
    expect(past.code).toBe("IN_PAST");
  });

  it("detects occupied slot and returns 3 nearest free slots", () => {
    const booked = ["2026-12-18T11:00:00+05:00"];
    const check = validateSlotRequest(
      nadia,
      "2026-12-18T11:00:00+05:00",
      booked,
      "2026-12-15T09:00:00+05:00",
    );
    expect(check.valid).toBe(false);
    expect(check.code).toBe("SLOT_OCCUPIED");

    const nearest = findNearestFreeSlots(
      nadia,
      "2026-12-18T11:00:00+05:00",
      booked,
      3,
      14,
      "2026-12-15T09:00:00+05:00",
    );
    expect(nearest).toHaveLength(3);
    expect(nearest.map((s) => s.startTime)).toEqual([
      "2026-12-18T10:30:00+05:00",
      "2026-12-18T11:30:00+05:00",
      "2026-12-18T10:00:00+05:00",
    ]);
  });

  it("builds doctor day grid with BOOKED, FREE, OFF_DAY, and CLOSED states", () => {
    const thuGrid = buildDoctorDayGrid(nadia, "2026-12-17", [
      {
        id: "11111111-1111-4111-8111-111111111111",
        doctorId: "dr-nadia",
        doctorName: "Dr. Nadia Rehman",
        doctorSpeciality: "General Physician",
        patientEmail: "bilal@shifacare.example",
        patientName: "Bilal Hassan",
        startTime: "2026-12-17T11:00:00+05:00",
        endTime: "2026-12-17T11:30:00+05:00",
        status: "BOOKED",
        reason: "Follow-up consultation",
        createdAt: "2026-12-15T09:00:00+05:00",
        updatedAt: "2026-12-15T09:00:00+05:00",
      },
    ]);
    expect(thuGrid.isClinicOpen).toBe(true);
    expect(thuGrid.isDoctorWorking).toBe(true);
    expect(thuGrid.slots.find((s) => s.timeLabel === "11:00")?.status).toBe(
      "BOOKED",
    );
    expect(thuGrid.slots.find((s) => s.timeLabel === "10:00")?.status).toBe(
      "FREE",
    );

    const kashifOff = buildDoctorDayGrid(kashif, "2026-12-15", []);
    expect(kashifOff.isDoctorWorking).toBe(false);
    expect(kashifOff.slots.every((s) => s.status === "OFF_DAY")).toBe(true);

    const satGrid = buildDoctorDayGrid(nadia, "2026-12-19", []);
    expect(satGrid.isClinicOpen).toBe(false);
    expect(satGrid.slots.every((s) => s.status === "CLOSED")).toBe(true);
  });
});
