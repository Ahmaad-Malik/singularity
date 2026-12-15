CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS doctors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  speciality TEXT NOT NULL,
  working_days SMALLINT[] NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  slot_minutes INT NOT NULL DEFAULT 30
);

CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('patient', 'reception', 'doctor')),
  password_hash TEXT NOT NULL,
  doctor_id TEXT REFERENCES doctors(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id TEXT NOT NULL REFERENCES doctors(id),
  patient_email TEXT NOT NULL REFERENCES users(email),
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('BOOKED', 'CANCELLED')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Atomic double-booking lock: only one active BOOKED row per doctor and start slot
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_booked_slot
  ON appointments (doctor_id, start_time)
  WHERE status = 'BOOKED';

CREATE TABLE IF NOT EXISTS proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_email TEXT NOT NULL REFERENCES users(email),
  action TEXT NOT NULL CHECK (action IN ('BOOK', 'RESCHEDULE', 'CANCEL')),
  appointment_id UUID REFERENCES appointments(id),
  doctor_id TEXT NOT NULL REFERENCES doctors(id),
  old_start TIMESTAMPTZ,
  new_start TIMESTAMPTZ,
  reason TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED')),
  provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_email TEXT NOT NULL REFERENCES users(email),
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  proposal_id UUID REFERENCES proposals(id),
  provenance JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS change_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES appointments(id),
  action TEXT NOT NULL CHECK (action IN ('BOOKED', 'RESCHEDULED', 'CANCELLED')),
  old_start TIMESTAMPTZ,
  new_start TIMESTAMPTZ,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK (actor_role IN ('patient', 'reception')),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
