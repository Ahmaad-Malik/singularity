import { Router } from "express";
import {
  AdminAppointmentsQuerySchema,
  type AppointmentView,
  type ChangeLogView,
  type SlotOccupancySummary,
} from "../../shared/contracts.js";
import { query, withTransaction } from "../db/client.js";
import { resetDemoData } from "../db/seed.js";
import { requireAuth, requireRole } from "../lib/auth.js";
import { listDoctors, mapChangeLogRow } from "../lib/booking-service.js";
import {
  addDays,
  buildKarachiIso,
  extractKarachiDateAndTime,
  getClinicToday,
  toKarachiIso,
} from "../lib/clock.js";
import { generateDoctorDaySlots } from "../lib/schedule.js";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("reception"));

adminRouter.get("/appointments", async (req, res, next) => {
  try {
    const parsed = AdminAppointmentsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid filter parameters." });
      return;
    }

    const { doctorId, date } = parsed.data;
    const startIso = date ? buildKarachiIso(date, "00:00") : null;
    const endIso = date ? buildKarachiIso(addDays(date, 1), "00:00") : null;

    const [apptRes, logRes, doctors] = await Promise.all([
      query<{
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
      }>(
        `SELECT a.id, a.doctor_id, d.name AS doctor_name, d.speciality AS doctor_speciality,
                a.patient_email, u.name AS patient_name, a.start_time, a.end_time,
                a.status, a.reason, a.created_at, a.updated_at
         FROM appointments a
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users u ON u.email = a.patient_email
         WHERE ($1::text IS NULL OR a.doctor_id = $1)
           AND ($2::timestamptz IS NULL OR a.start_time >= $2::timestamptz)
           AND ($3::timestamptz IS NULL OR a.start_time < $3::timestamptz)
         ORDER BY a.start_time ASC`,
        [doctorId ?? null, startIso, endIso],
      ),
      query<{
        id: string;
        appointment_id: string;
        doctor_id: string;
        doctor_name: string;
        patient_email: string;
        patient_name: string;
        action: "BOOKED" | "RESCHEDULED" | "CANCELLED";
        old_start: Date | string | null;
        new_start: Date | string | null;
        actor_email: string;
        actor_role: "patient" | "reception";
        note: string;
        created_at: Date | string;
      }>(
        `SELECT cl.id, cl.appointment_id, a.doctor_id, d.name AS doctor_name,
                a.patient_email, u.name AS patient_name,
                cl.action, cl.old_start, cl.new_start,
                cl.actor_email, cl.actor_role, cl.note, cl.created_at
         FROM change_logs cl
         JOIN appointments a ON a.id = cl.appointment_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN users u ON u.email = a.patient_email
         ORDER BY cl.created_at DESC
         LIMIT 50`,
      ),
      listDoctors(),
    ]);

    const appointments: AppointmentView[] = apptRes.rows.map((row) => ({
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
    }));

    const changeLogs: ChangeLogView[] = logRes.rows.map(mapChangeLogRow);

    // Build slot occupancy summary for the filtered date (or next 5 clinic days from CLINIC_TODAY)
    const datesToSummarize = date
      ? [date]
      : Array.from({ length: 5 }, (_, idx) => addDays(getClinicToday(), idx));

    const filteredDoctors = doctorId
      ? doctors.filter((d) => d.id === doctorId)
      : doctors;

    const bookedByDoctorDate = new Map<string, number>();
    for (const appt of appointments) {
      if (appt.status !== "BOOKED") continue;
      const d = extractKarachiDateAndTime(appt.startTime).date;
      const key = `${appt.doctorId}:${d}`;
      bookedByDoctorDate.set(key, (bookedByDoctorDate.get(key) ?? 0) + 1);
    }

    const slotSummary: SlotOccupancySummary[] = [];
    for (const d of datesToSummarize) {
      for (const doc of filteredDoctors) {
        const daySlots = generateDoctorDaySlots(doc, d);
        if (daySlots.length === 0) continue;
        const bookedSlots = bookedByDoctorDate.get(`${doc.id}:${d}`) ?? 0;
        slotSummary.push({
          doctorId: doc.id,
          doctorName: doc.name,
          date: d,
          totalSlots: daySlots.length,
          bookedSlots,
          freeSlots: Math.max(0, daySlots.length - bookedSlots),
        });
      }
    }

    res.json({
      appointments,
      changeLogs,
      slotSummary,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.post("/reset", async (_req, res, next) => {
  try {
    const appointmentsCount = await withTransaction(async (client) => {
      return resetDemoData(client);
    });
    res.json({ ok: true, appointmentsCount });
  } catch (err) {
    next(err);
  }
});
