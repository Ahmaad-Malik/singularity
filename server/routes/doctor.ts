import { Router } from "express";
import {
  DoctorAppointmentsQuerySchema,
  DoctorScheduleQuerySchema,
} from "../../shared/contracts.js";
import { query } from "../db/client.js";
import { requireAuth, requireRole } from "../lib/auth.js";
import {
  getDoctorAppointmentsList,
  getDoctorById,
  mapChangeLogRow,
} from "../lib/booking-service.js";
import { addDays, getClinicToday } from "../lib/clock.js";
import { buildDoctorDayGrid } from "../lib/schedule.js";

export const doctorRouter = Router();

doctorRouter.use(requireAuth, requireRole("doctor"));

doctorRouter.get("/schedule", async (req, res, next) => {
  try {
    const doctorId = req.user!.doctorId;
    if (!doctorId) {
      res.status(403).json({ error: "Doctor account is not linked to a doctor profile." });
      return;
    }

    const parsed = DoctorScheduleQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid schedule query parameters." });
      return;
    }

    const startDate = parsed.data.date ?? getClinicToday();
    const numDays = parsed.data.days ?? 7;

    const [doctor, appointments, logRes] = await Promise.all([
      getDoctorById(doctorId),
      getDoctorAppointmentsList({ doctorId }),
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
         WHERE a.doctor_id = $1
         ORDER BY cl.created_at DESC
         LIMIT 30`,
        [doctorId],
      ),
    ]);

    if (!doctor) {
      res.status(404).json({ error: "Doctor profile not found." });
      return;
    }

    const days = Array.from({ length: numDays }, (_, idx) => {
      const dateStr = addDays(startDate, idx);
      return buildDoctorDayGrid(doctor, dateStr, appointments);
    });

    res.json({
      doctor,
      startDate,
      days,
      appointments,
      changeLogs: logRes.rows.map(mapChangeLogRow),
    });
  } catch (err) {
    next(err);
  }
});

doctorRouter.get("/appointments", async (req, res, next) => {
  try {
    const doctorId = req.user!.doctorId;
    if (!doctorId) {
      res.status(403).json({ error: "Doctor account is not linked to a doctor profile." });
      return;
    }

    const parsed = DoctorAppointmentsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid appointment filter parameters." });
      return;
    }

    const appointments = await getDoctorAppointmentsList({
      doctorId,
      status: parsed.data.status,
      date: parsed.data.date,
    });

    res.json({ appointments });
  } catch (err) {
    next(err);
  }
});
