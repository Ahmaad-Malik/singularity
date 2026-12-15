import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type pg from "pg";
import type { UserRole } from "../../shared/contracts.js";
import { hashPassword } from "../lib/auth.js";
import { addMinutesToIso, buildKarachiIso, addDays, getClinicToday } from "../lib/clock.js";
import { SEEDED_DOCTORS } from "../lib/schedule.js";
import { closePool, withTransaction } from "./client.js";

interface SeedUser {
  email: string;
  name: string;
  role: UserRole;
  doctorId: string | null;
}

export const DEMO_PASSWORD = "Demo123!";

export const SEEDED_USERS: SeedUser[] = [
  {
    email: "reception@shifacare.example",
    name: "Reception Desk",
    role: "reception",
    doctorId: null,
  },
  {
    email: "bilal@shifacare.example",
    name: "Bilal Hassan",
    role: "patient",
    doctorId: null,
  },
  {
    email: "usama@shifacare.example",
    name: "Usama Tariq",
    role: "patient",
    doctorId: null,
  },
  {
    email: "rabia@shifacare.example",
    name: "Rabia Anwar",
    role: "patient",
    doctorId: null,
  },
  {
    email: "hira@shifacare.example",
    name: "Hira Siddiqui",
    role: "patient",
    doctorId: null,
  },
  {
    email: "nadia@shifacare.example",
    name: "Dr. Nadia Rehman",
    role: "doctor",
    doctorId: "dr-nadia",
  },
  {
    email: "kashif@shifacare.example",
    name: "Dr. Kashif Mir",
    role: "doctor",
    doctorId: "dr-kashif",
  },
  {
    email: "amna@shifacare.example",
    name: "Dr. Amna Farooq",
    role: "doctor",
    doctorId: "dr-amna",
  },
];

export async function ensureSchema(client: pg.PoolClient): Promise<void> {
  const schemaUrl = new URL("./schema.sql", import.meta.url);
  const sql = await readFile(schemaUrl, "utf8");
  await client.query(sql);
}

export async function seedReferenceData(client: pg.PoolClient): Promise<void> {
  for (const doctor of SEEDED_DOCTORS) {
    await client.query(
      `INSERT INTO doctors (id, name, speciality, working_days, start_time, end_time, slot_minutes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         speciality = EXCLUDED.speciality,
         working_days = EXCLUDED.working_days,
         start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time,
         slot_minutes = EXCLUDED.slot_minutes`,
      [
        doctor.id,
        doctor.name,
        doctor.speciality,
        doctor.workingDays,
        doctor.startTime,
        doctor.endTime,
        doctor.slotMinutes,
      ],
    );
  }

  const demoHash = hashPassword(DEMO_PASSWORD);
  for (const user of SEEDED_USERS) {
    await client.query(
      `INSERT INTO users (email, name, role, password_hash, doctor_id)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         password_hash = EXCLUDED.password_hash,
         doctor_id = EXCLUDED.doctor_id`,
      [user.email, user.name, user.role, demoHash, user.doctorId],
    );
  }
}

export async function resetDemoData(client: pg.PoolClient): Promise<number> {
  const today = getClinicToday();
  const wednesday = addDays(today, 1); // 2026-12-16
  const thursday = addDays(today, 2); // 2026-12-17

  const seededAppointments = [
    {
      doctorId: "dr-nadia",
      patientEmail: "bilal@shifacare.example",
      startTime: buildKarachiIso(thursday, "11:00"),
      reason: "Follow-up consultation",
    },
    {
      doctorId: "dr-kashif",
      patientEmail: "usama@shifacare.example",
      startTime: buildKarachiIso(wednesday, "16:00"),
      reason: "Dental checkup",
    },
    {
      doctorId: "dr-amna",
      patientEmail: "rabia@shifacare.example",
      startTime: buildKarachiIso(thursday, "11:00"),
      reason: "Paediatric checkup (for her child)",
    },
  ];

  await client.query(
    "TRUNCATE TABLE change_logs, chat_messages, proposals, appointments RESTART IDENTITY",
  );

  for (const appt of seededAppointments) {
    const endTime = addMinutesToIso(appt.startTime, 30);
    await client.query(
      `INSERT INTO appointments (doctor_id, patient_email, start_time, end_time, status, reason)
       VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 'BOOKED', $5)`,
      [
        appt.doctorId,
        appt.patientEmail,
        appt.startTime,
        endTime,
        appt.reason,
      ],
    );
  }

  return seededAppointments.length;
}

async function runCli(): Promise<void> {
  try {
    const count = await withTransaction(async (client) => {
      await ensureSchema(client);
      await seedReferenceData(client);
      return resetDemoData(client);
    });
    console.log(
      `Database initialized: 3 doctors, 8 users, ${count} seeded appointments.`,
    );
  } finally {
    await closePool();
  }
}

const isDirectRun =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  runCli().catch((err) => {
    console.error("db:init failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
