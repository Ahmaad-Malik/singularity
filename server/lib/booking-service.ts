import type pg from "pg";
import type {
  AppointmentView,
  ChangeLogAction,
  ChangeLogView,
  ChatMessageView,
  Doctor,
  DoctorAppointmentView,
  ProposalAction,
  ProposalView,
  Provenance,
  SlotOption,
} from "../../shared/contracts.js";
import { query, withTransaction } from "../db/client.js";
import {
  addMinutesToIso,
  buildKarachiIso,
  extractKarachiDateAndTime,
  formatFullDate,
  formatFullDateTime,
  formatShortDateTime,
  getClinicNowIso,
  toKarachiIso,
} from "./clock.js";
import {
  findNearestFreeSlots,
  generateDoctorDaySlots,
  isClinicOpenDay,
  validateSlotRequest,
} from "./schedule.js";

interface DoctorRow {
  id: string;
  name: string;
  speciality: string;
  working_days: number[];
  start_time: string;
  end_time: string;
  slot_minutes: number;
}

interface AppointmentRow {
  id: string;
  doctor_id: string;
  doctor_name: string;
  doctor_speciality: string;
  patient_email: string;
  patient_name: string;
  start_time: Date | string;
  end_time: Date | string;
  status: "BOOKED" | "CANCELLED";
  reason: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface ProposalRow {
  id: string;
  patient_email: string;
  action: ProposalAction;
  appointment_id: string | null;
  doctor_id: string;
  doctor_name: string;
  doctor_speciality: string;
  old_start: Date | string | null;
  new_start: Date | string | null;
  reason: string | null;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  provenance: Provenance;
  created_at: Date | string;
}

interface ChangeLogRow {
  id: string;
  appointment_id: string;
  doctor_id?: string;
  doctor_name?: string;
  patient_email?: string;
  patient_name?: string;
  action: ChangeLogAction;
  old_start: Date | string | null;
  new_start: Date | string | null;
  actor_email: string;
  actor_role: "patient" | "reception";
  note: string;
  created_at: Date | string;
}

function mapDoctorRow(row: DoctorRow): Doctor {
  return {
    id: row.id,
    name: row.name,
    speciality: row.speciality,
    workingDays: row.working_days.map(Number),
    startTime: row.start_time,
    endTime: row.end_time,
    slotMinutes: Number(row.slot_minutes),
  };
}

function mapAppointmentRow(row: AppointmentRow): AppointmentView {
  return {
    id: row.id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    doctorSpeciality: row.doctor_speciality,
    patientEmail: row.patient_email,
    patientName: row.patient_name,
    startTime: toKarachiIso(row.start_time),
    endTime: toKarachiIso(row.end_time),
    status: row.status,
    reason: row.reason,
    createdAt: toKarachiIso(row.created_at),
    updatedAt: toKarachiIso(row.updated_at),
  };
}

export function mapProposalRow(row: ProposalRow): ProposalView {
  return {
    id: row.id,
    patientEmail: row.patient_email,
    action: row.action,
    appointmentId: row.appointment_id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    doctorSpeciality: row.doctor_speciality,
    oldStart: row.old_start ? toKarachiIso(row.old_start) : null,
    newStart: row.new_start ? toKarachiIso(row.new_start) : null,
    reason: row.reason,
    status: row.status,
    provenance: row.provenance,
    createdAt: toKarachiIso(row.created_at),
  };
}

export function mapChangeLogRow(row: ChangeLogRow): ChangeLogView {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    patientEmail: row.patient_email,
    patientName: row.patient_name,
    action: row.action,
    oldStart: row.old_start ? toKarachiIso(row.old_start) : null,
    newStart: row.new_start ? toKarachiIso(row.new_start) : null,
    actorEmail: row.actor_email,
    actorRole: row.actor_role,
    note: row.note,
    createdAt: toKarachiIso(row.created_at),
  };
}

interface QueryExecutor {
  query<T extends pg.QueryResultRow = pg.QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<pg.QueryResult<T>>;
}

export async function listDoctors(
  db: QueryExecutor = { query },
): Promise<Doctor[]> {
  const res = await db.query<DoctorRow>(
    "SELECT id, name, speciality, working_days, start_time, end_time, slot_minutes FROM doctors ORDER BY id ASC",
  );
  return res.rows.map(mapDoctorRow);
}

export async function getDoctorById(
  doctorId: string,
  db: QueryExecutor = { query },
): Promise<Doctor | null> {
  const res = await db.query<DoctorRow>(
    "SELECT id, name, speciality, working_days, start_time, end_time, slot_minutes FROM doctors WHERE id = $1",
    [doctorId],
  );
  return res.rows[0] ? mapDoctorRow(res.rows[0]) : null;
}

export async function getPatientBookedAppointments(
  patientEmail: string,
  db: QueryExecutor = { query },
): Promise<AppointmentView[]> {
  const res = await db.query<AppointmentRow>(
    `SELECT a.id, a.doctor_id, d.name AS doctor_name, d.speciality AS doctor_speciality,
            a.patient_email, u.name AS patient_name, a.start_time, a.end_time,
            a.status, a.reason, a.created_at, a.updated_at
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     JOIN users u ON u.email = a.patient_email
     WHERE a.patient_email = $1 AND a.status = 'BOOKED'
     ORDER BY a.start_time ASC`,
    [patientEmail],
  );
  return res.rows.map(mapAppointmentRow);
}

export async function getPendingProposal(
  patientEmail: string,
  db: QueryExecutor = { query },
): Promise<ProposalView | null> {
  const res = await db.query<ProposalRow>(
    `SELECT p.id, p.patient_email, p.action, p.appointment_id, p.doctor_id,
            d.name AS doctor_name, d.speciality AS doctor_speciality,
            p.old_start, p.new_start, p.reason, p.status, p.provenance, p.created_at
     FROM proposals p
     JOIN doctors d ON d.id = p.doctor_id
     WHERE p.patient_email = $1 AND p.status = 'PENDING'
     ORDER BY p.created_at DESC
     LIMIT 1`,
    [patientEmail],
  );
  return res.rows[0] ? mapProposalRow(res.rows[0]) : null;
}

async function getDoctorBookedStartIsos(
  db: QueryExecutor,
  doctorId: string,
  excludeAppointmentId?: string | null,
): Promise<string[]> {
  const params: unknown[] = [doctorId];
  let sql = `SELECT start_time FROM appointments WHERE doctor_id = $1 AND status = 'BOOKED'`;
  if (excludeAppointmentId) {
    params.push(excludeAppointmentId);
    sql += ` AND id <> $2`;
  }
  const res = await db.query<{ start_time: Date | string }>(sql, params);
  return res.rows.map((r) => toKarachiIso(r.start_time));
}

export async function getAvailableSlotsForDoctorDate(
  doctorId: string,
  dateStr: string,
): Promise<{
  ok: boolean;
  doctor: Doctor | null;
  reason?: string;
  availableSlots: SlotOption[];
  nearestSlots: SlotOption[];
  provenance: Provenance;
}> {
  const doctor = await getDoctorById(doctorId);
  const clinicNowIso = getClinicNowIso();
  if (!doctor) {
    return {
      ok: false,
      doctor: null,
      reason: `Unknown doctor "${doctorId}".`,
      availableSlots: [],
      nearestSlots: [],
      provenance: {
        sourceTable: "doctors",
        slotId: `${doctorId}:${dateStr}`,
        checkedAt: clinicNowIso,
        rulesPassed: [],
      },
    };
  }

  const bookedIsos = await getDoctorBookedStartIsos({ query }, doctor.id);
  const candidateStart = buildKarachiIso(dateStr, doctor.startTime);
  const daySlots = generateDoctorDaySlots(doctor, dateStr);

  if (!isClinicOpenDay(dateStr) || daySlots.length === 0) {
    const check = validateSlotRequest(
      doctor,
      candidateStart,
      bookedIsos,
      clinicNowIso,
    );
    const nearest = findNearestFreeSlots(
      doctor,
      candidateStart,
      bookedIsos,
      3,
      14,
      clinicNowIso,
    );
    return {
      ok: false,
      doctor,
      reason: check.reason,
      availableSlots: [],
      nearestSlots: nearest,
      provenance: check.provenance,
    };
  }

  const bookedSet = new Set(
    bookedIsos.map((b) => extractKarachiDateAndTime(b).iso),
  );
  const clinicNowMs = Date.parse(clinicNowIso);

  const availableSlots: SlotOption[] = daySlots
    .filter(
      (slot) =>
        Date.parse(slot.startTime) >= clinicNowMs &&
        !bookedSet.has(slot.startTime),
    )
    .map((slot) => ({
      startTime: slot.startTime,
      endTime: slot.endTime,
      label: formatFullDateTime(slot.startTime),
    }));

  return {
    ok: true,
    doctor,
    availableSlots,
    nearestSlots: availableSlots.slice(0, 3),
    provenance: {
      sourceTable: "appointments",
      slotId: `${doctor.id}:${dateStr}`,
      checkedAt: clinicNowIso,
      rulesPassed: ["clinic_open", "doctor_working_day"],
    },
  };
}

export type CreateProposalOutcome =
  | { ok: true; proposal: ProposalView }
  | {
      ok: false;
      error: string;
      code: string;
      nearestSlots: SlotOption[];
      provenance: Provenance;
    };

export async function createProposalForPatient(input: {
  patientEmail: string;
  action: ProposalAction;
  doctorId: string;
  targetStart?: string | null;
  appointmentId?: string | null;
  reason?: string | null;
}): Promise<CreateProposalOutcome> {
  const clinicNowIso = getClinicNowIso();

  return withTransaction(async (client) => {
    const doctor = await getDoctorById(input.doctorId, client);
    if (!doctor) {
      return {
        ok: false,
        error: `Doctor "${input.doctorId}" does not exist.`,
        code: "DOCTOR_NOT_FOUND",
        nearestSlots: [],
        provenance: {
          sourceTable: "doctors",
          slotId: input.doctorId,
          checkedAt: clinicNowIso,
          rulesPassed: [],
        },
      };
    }

    let targetAppointment: AppointmentView | null = null;
    if (input.action === "RESCHEDULE" || input.action === "CANCEL") {
      if (input.appointmentId) {
        const apptRes = await client.query<AppointmentRow>(
          `SELECT a.id, a.doctor_id, d.name AS doctor_name, d.speciality AS doctor_speciality,
                  a.patient_email, u.name AS patient_name, a.start_time, a.end_time,
                  a.status, a.reason, a.created_at, a.updated_at
           FROM appointments a
           JOIN doctors d ON d.id = a.doctor_id
           JOIN users u ON u.email = a.patient_email
           WHERE a.id = $1 AND a.patient_email = $2 AND a.status = 'BOOKED'`,
          [input.appointmentId, input.patientEmail],
        );
        targetAppointment = apptRes.rows[0]
          ? mapAppointmentRow(apptRes.rows[0])
          : null;
      } else {
        const myAppts = await getPatientBookedAppointments(
          input.patientEmail,
          client,
        );
        const byDoctor = myAppts.filter((a) => a.doctorId === doctor.id);
        if (byDoctor.length === 1) {
          targetAppointment = byDoctor[0];
        } else if (myAppts.length === 1) {
          targetAppointment = myAppts[0];
        } else if (myAppts.length > 1) {
          return {
            ok: false,
            error:
              "You have multiple booked appointments. Please specify which appointment you would like to change.",
            code: "AMBIGUOUS_APPOINTMENT",
            nearestSlots: [],
            provenance: {
              sourceTable: "appointments",
              slotId: `${doctor.id}:ambiguous`,
              checkedAt: clinicNowIso,
              rulesPassed: [],
            },
          };
        }
      }

      if (!targetAppointment) {
        return {
          ok: false,
          error: "No active booked appointment was found to modify.",
          code: "APPOINTMENT_NOT_FOUND",
          nearestSlots: [],
          provenance: {
            sourceTable: "appointments",
            slotId: `${doctor.id}:missing`,
            checkedAt: clinicNowIso,
            rulesPassed: [],
          },
        };
      }
    }

    let oldStart: string | null = targetAppointment
      ? targetAppointment.startTime
      : null;
    let newStart: string | null = null;
    let provenance: Provenance;

    if (input.action === "CANCEL") {
      provenance = {
        sourceTable: "appointments",
        slotId: `${targetAppointment!.doctorId}:${targetAppointment!.startTime}`,
        checkedAt: clinicNowIso,
        rulesPassed: ["appointment_owned_by_patient", "status_booked"],
      };
    } else {
      if (!input.targetStart) {
        return {
          ok: false,
          error: "A target date and time is required to book or reschedule.",
          code: "MISSING_TARGET_START",
          nearestSlots: [],
          provenance: {
            sourceTable: "appointments",
            slotId: doctor.id,
            checkedAt: clinicNowIso,
            rulesPassed: [],
          },
        };
      }

      const bookedIsos = await getDoctorBookedStartIsos(
        client,
        doctor.id,
        targetAppointment?.id,
      );
      const validation = validateSlotRequest(
        doctor,
        input.targetStart,
        bookedIsos,
        clinicNowIso,
      );

      if (!validation.valid) {
        const nearestSlots = findNearestFreeSlots(
          doctor,
          validation.normalizedStartIso,
          bookedIsos,
          3,
          14,
          clinicNowIso,
        );
        return {
          ok: false,
          error: validation.reason ?? "Requested slot is unavailable.",
          code: validation.code ?? "SLOT_UNAVAILABLE",
          nearestSlots,
          provenance: validation.provenance,
        };
      }

      if (
        input.action === "RESCHEDULE" &&
        targetAppointment &&
        targetAppointment.doctorId === doctor.id &&
        targetAppointment.startTime === validation.normalizedStartIso
      ) {
        const nearestSlots = findNearestFreeSlots(
          doctor,
          validation.normalizedStartIso,
          [...bookedIsos, targetAppointment.startTime],
          3,
          14,
          clinicNowIso,
        );
        return {
          ok: false,
          error: `Your appointment with ${doctor.name} is already booked for ${formatFullDateTime(validation.normalizedStartIso)}.`,
          code: "SAME_SLOT",
          nearestSlots,
          provenance: validation.provenance,
        };
      }

      newStart = validation.normalizedStartIso;
      provenance = validation.provenance;
    }

    // Expire previous pending proposals for this patient
    await client.query(
      `UPDATE proposals SET status = 'EXPIRED' WHERE patient_email = $1 AND status = 'PENDING'`,
      [input.patientEmail],
    );

    const effectiveDoctorId =
      input.action === "CANCEL" && targetAppointment
        ? targetAppointment.doctorId
        : doctor.id;

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO proposals (
         patient_email, action, appointment_id, doctor_id, old_start, new_start, reason, status, provenance
       )
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, 'PENDING', $8::jsonb)
       RETURNING id`,
      [
        input.patientEmail,
        input.action,
        targetAppointment?.id ?? null,
        effectiveDoctorId,
        oldStart,
        newStart,
        input.reason?.trim() || targetAppointment?.reason || "Consultation",
        JSON.stringify(provenance),
      ],
    );

    const fetched = await client.query<ProposalRow>(
      `SELECT p.id, p.patient_email, p.action, p.appointment_id, p.doctor_id,
              d.name AS doctor_name, d.speciality AS doctor_speciality,
              p.old_start, p.new_start, p.reason, p.status, p.provenance, p.created_at
       FROM proposals p
       JOIN doctors d ON d.id = p.doctor_id
       WHERE p.id = $1`,
      [inserted.rows[0].id],
    );

    return {
      ok: true,
      proposal: mapProposalRow(fetched.rows[0]),
    };
  });
}

export type ConfirmProposalOutcome =
  | {
      ok: true;
      appointment: AppointmentView;
      changeLog: ChangeLogView;
      proposal: ProposalView;
      confirmationMessage: ChatMessageView;
    }
  | {
      ok: false;
      statusCode: 400 | 404 | 409;
      error: string;
      nearestSlots?: SlotOption[];
    };

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export async function confirmProposalForPatient(input: {
  patientEmail: string;
  proposalId: string;
  actorRole?: "patient" | "reception";
}): Promise<ConfirmProposalOutcome> {
  const clinicNowIso = getClinicNowIso();
  const actorRole = input.actorRole ?? "patient";

  let conflictDoctorId: string | null = null;
  let conflictTargetStart: string | null = null;

  try {
    const result = await withTransaction(async (client) => {
      const propRes = await client.query<ProposalRow>(
        `SELECT p.id, p.patient_email, p.action, p.appointment_id, p.doctor_id,
                d.name AS doctor_name, d.speciality AS doctor_speciality,
                p.old_start, p.new_start, p.reason, p.status, p.provenance, p.created_at
         FROM proposals p
         JOIN doctors d ON d.id = p.doctor_id
         WHERE p.id = $1 AND p.patient_email = $2
         FOR UPDATE OF p`,
        [input.proposalId, input.patientEmail],
      );

      if (!propRes.rows[0]) {
        return {
          ok: false as const,
          statusCode: 404 as const,
          error: "Proposal not found.",
        };
      }

      const proposal = mapProposalRow(propRes.rows[0]);
      if (proposal.status !== "PENDING") {
        return {
          ok: false as const,
          statusCode: 400 as const,
          error: `Proposal is already ${proposal.status.toLowerCase()}.`,
        };
      }

      const doctor = await getDoctorById(proposal.doctorId, client);
      if (!doctor) {
        return {
          ok: false as const,
          statusCode: 400 as const,
          error: "Associated doctor was not found.",
        };
      }

      let finalAppointmentId: string;
      let logAction: ChangeLogAction;
      let logOldStart: string | null = proposal.oldStart;
      let logNewStart: string | null = proposal.newStart;
      let logNote: string;
      let confirmationText: string;

      if (proposal.action === "CANCEL") {
        if (!proposal.appointmentId) {
          return {
            ok: false as const,
            statusCode: 400 as const,
            error: "Missing appointment ID on cancellation proposal.",
          };
        }
        const upd = await client.query<{
          id: string;
          start_time: Date | string;
        }>(
          `UPDATE appointments
           SET status = 'CANCELLED', updated_at = NOW()
           WHERE id = $1 AND patient_email = $2 AND status = 'BOOKED'
           RETURNING id, start_time`,
          [proposal.appointmentId, input.patientEmail],
        );
        if (!upd.rows[0]) {
          return {
            ok: false as const,
            statusCode: 409 as const,
            error: "Appointment is no longer active.",
          };
        }

        finalAppointmentId = upd.rows[0].id;
        logAction = "CANCELLED";
        logOldStart = toKarachiIso(upd.rows[0].start_time);
        logNewStart = null;
        logNote = `Cancelled ${formatShortDateTime(logOldStart)} with ${doctor.name} by ${actorRole}`;
        confirmationText = `Confirmed: Your appointment with ${doctor.name} on ${formatFullDateTime(logOldStart)} has been cancelled.`;
      } else {
        if (!proposal.newStart) {
          return {
            ok: false as const,
            statusCode: 400 as const,
            error: "Missing target slot time on proposal.",
          };
        }

        conflictDoctorId = doctor.id;
        conflictTargetStart = proposal.newStart;

        const bookedIsos = await getDoctorBookedStartIsos(
          client,
          doctor.id,
          proposal.appointmentId,
        );
        const validation = validateSlotRequest(
          doctor,
          proposal.newStart,
          bookedIsos,
          clinicNowIso,
        );

        if (!validation.valid) {
          const nearestSlots = findNearestFreeSlots(
            doctor,
            validation.normalizedStartIso,
            bookedIsos,
            3,
            14,
            clinicNowIso,
          );
          return {
            ok: false as const,
            statusCode: 409 as const,
            error:
              validation.reason ?? "This slot is no longer available.",
            nearestSlots,
          };
        }

        const endIso = addMinutesToIso(
          validation.normalizedStartIso,
          doctor.slotMinutes,
        );

        if (proposal.action === "BOOK") {
          const ins = await client.query<{ id: string }>(
            `INSERT INTO appointments (doctor_id, patient_email, start_time, end_time, status, reason)
             VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 'BOOKED', $5)
             RETURNING id`,
            [
              doctor.id,
              input.patientEmail,
              validation.normalizedStartIso,
              endIso,
              proposal.reason ?? "Consultation",
            ],
          );
          finalAppointmentId = ins.rows[0].id;
          logAction = "BOOKED";
          logOldStart = null;
          logNewStart = validation.normalizedStartIso;
          logNote = `Booked with ${doctor.name} for ${formatShortDateTime(logNewStart)} by ${actorRole}`;
          confirmationText = `Confirmed: Your appointment with ${doctor.name} (${doctor.speciality}) is booked for ${formatFullDateTime(logNewStart)}.`;
        } else {
          if (!proposal.appointmentId) {
            return {
              ok: false as const,
              statusCode: 400 as const,
              error: "Missing appointment ID on reschedule proposal.",
            };
          }
          const existingRes = await client.query<{
            id: string;
            start_time: Date | string;
          }>(
            `SELECT id, start_time FROM appointments
             WHERE id = $1 AND patient_email = $2 AND status = 'BOOKED'
             FOR UPDATE`,
            [proposal.appointmentId, input.patientEmail],
          );
          if (!existingRes.rows[0]) {
            return {
              ok: false as const,
              statusCode: 409 as const,
              error: "Original appointment is no longer booked.",
            };
          }
          const actualOldStart = toKarachiIso(existingRes.rows[0].start_time);

          await client.query(
            `UPDATE appointments
             SET doctor_id = $1,
                 start_time = $2::timestamptz,
                 end_time = $3::timestamptz,
                 updated_at = NOW()
             WHERE id = $4`,
            [
              doctor.id,
              validation.normalizedStartIso,
              endIso,
              proposal.appointmentId,
            ],
          );

          finalAppointmentId = proposal.appointmentId;
          logAction = "RESCHEDULED";
          logOldStart = actualOldStart;
          logNewStart = validation.normalizedStartIso;
          logNote = `Rescheduled from ${formatShortDateTime(actualOldStart)} to ${formatShortDateTime(logNewStart)} by ${actorRole}`;
          confirmationText = `Confirmed: Your appointment with ${doctor.name} has been rescheduled from ${formatFullDateTime(actualOldStart)} to ${formatFullDateTime(logNewStart)}.`;
        }
      }

      await client.query(
        `UPDATE proposals SET status = 'CONFIRMED' WHERE id = $1`,
        [proposal.id],
      );

      const logRes = await client.query<ChangeLogRow>(
        `INSERT INTO change_logs (appointment_id, action, old_start, new_start, actor_email, actor_role, note)
         VALUES ($1, $2, $3::timestamptz, $4::timestamptz, $5, $6, $7)
         RETURNING id, appointment_id, action, old_start, new_start, actor_email, actor_role, note, created_at`,
        [
          finalAppointmentId,
          logAction,
          logOldStart,
          logNewStart,
          input.patientEmail,
          actorRole,
          logNote,
        ],
      );

      const apptViewRes = await client.query<AppointmentRow>(
        `SELECT a.id, a.doctor_id, d.name AS doctor_name, d.speciality AS doctor_speciality,
                a.patient_email, u.name AS patient_name, a.start_time, a.end_time,
                a.status, a.reason, a.created_at, a.updated_at
         FROM appointments a
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users u ON u.email = a.patient_email
         WHERE a.id = $1`,
        [finalAppointmentId],
      );

      const msgRes = await client.query<{
        id: string;
        created_at: Date | string;
      }>(
        `INSERT INTO chat_messages (patient_email, role, content, proposal_id, provenance)
         VALUES ($1, 'assistant', $2, $3, $4::jsonb)
         RETURNING id, created_at`,
        [
          input.patientEmail,
          confirmationText,
          proposal.id,
          JSON.stringify(proposal.provenance),
        ],
      );

      const confirmedProposal: ProposalView = {
        ...proposal,
        status: "CONFIRMED",
      };

      const confirmationMessage: ChatMessageView = {
        id: msgRes.rows[0].id,
        patientEmail: input.patientEmail,
        role: "assistant",
        content: confirmationText,
        proposalId: proposal.id,
        proposal: confirmedProposal,
        provenance: proposal.provenance,
        createdAt: toKarachiIso(msgRes.rows[0].created_at),
      };

      return {
        ok: true as const,
        appointment: mapAppointmentRow(apptViewRes.rows[0]),
        changeLog: mapChangeLogRow(logRes.rows[0]),
        proposal: confirmedProposal,
        confirmationMessage,
      };
    });

    return result;
  } catch (err) {
    if (isUniqueViolation(err) && conflictDoctorId && conflictTargetStart) {
      const doctor = await getDoctorById(conflictDoctorId);
      const bookedIsos = await getDoctorBookedStartIsos(
        { query },
        conflictDoctorId,
      );
      const nearestSlots = doctor
        ? findNearestFreeSlots(
            doctor,
            conflictTargetStart,
            bookedIsos,
            3,
            14,
            clinicNowIso,
          )
        : [];
      return {
        ok: false,
        statusCode: 409,
        error: `${doctor?.name ?? "This doctor"} was just booked for ${formatFullDateTime(conflictTargetStart)}. Please choose one of the nearest available slots.`,
        nearestSlots,
      };
    }
    throw err;
  }
}

export async function cancelProposalForPatient(input: {
  patientEmail: string;
  proposalId: string;
}): Promise<ProposalView | null> {
  return withTransaction(async (client) => {
    const upd = await client.query<{ id: string }>(
      `UPDATE proposals
       SET status = 'CANCELLED'
       WHERE id = $1 AND patient_email = $2 AND status = 'PENDING'
       RETURNING id`,
      [input.proposalId, input.patientEmail],
    );
    if (!upd.rows[0]) {
      return null;
    }

    const fetched = await client.query<ProposalRow>(
      `SELECT p.id, p.patient_email, p.action, p.appointment_id, p.doctor_id,
              d.name AS doctor_name, d.speciality AS doctor_speciality,
              p.old_start, p.new_start, p.reason, p.status, p.provenance, p.created_at
       FROM proposals p
       JOIN doctors d ON d.id = p.doctor_id
       WHERE p.id = $1`,
      [upd.rows[0].id],
    );

    const proposal = mapProposalRow(fetched.rows[0]);

    await client.query(
      `INSERT INTO chat_messages (patient_email, role, content, proposal_id, provenance)
       VALUES ($1, 'assistant', $2, $3, $4::jsonb)`,
      [
        input.patientEmail,
        "Okay, I have cancelled that proposed change. Your existing appointments remain unchanged.",
        proposal.id,
        JSON.stringify(proposal.provenance),
      ],
    );

    return proposal;
  });
}

export async function getDoctorAppointmentsList(input: {
  doctorId: string;
  status?: "BOOKED" | "CANCELLED";
  date?: string;
}): Promise<DoctorAppointmentView[]> {
  const dayStart = input.date ? buildKarachiIso(input.date, "00:00") : null;
  const nextDay = dayStart
    ? buildKarachiIso(
        extractKarachiDateAndTime(
          new Date(Date.parse(dayStart) + 24 * 60 * 60 * 1000),
        ).date,
        "00:00",
      )
    : null;

  const res = await query<AppointmentRow>(
    `SELECT a.id, a.doctor_id, d.name AS doctor_name, d.speciality AS doctor_speciality,
            a.patient_email, u.name AS patient_name, a.start_time, a.end_time,
            a.status, a.reason, a.created_at, a.updated_at
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     JOIN users u ON u.email = a.patient_email
     WHERE a.doctor_id = $1
       AND ($2::text IS NULL OR a.status = $2)
       AND ($3::timestamptz IS NULL OR a.start_time >= $3::timestamptz)
       AND ($4::timestamptz IS NULL OR a.start_time < $4::timestamptz)
     ORDER BY a.start_time ASC`,
    [input.doctorId, input.status ?? null, dayStart, nextDay],
  );
  return res.rows.map(mapAppointmentRow);
}

export { formatFullDate };
