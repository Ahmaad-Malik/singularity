import { Router, type Response } from "express";
import {
  ChatRequestSchema,
  type ChatMessageView,
  type ProposalAction,
  type ProposalStatus,
  type Provenance,
} from "../../shared/contracts.js";
import { query } from "../db/client.js";
import { requireAuth, requireRole } from "../lib/auth.js";
import { getPendingProposal } from "../lib/booking-service.js";
import { toKarachiIso } from "../lib/clock.js";
import { detectEmergency } from "../lib/emergency.js";
import { LlmUnavailableError, runClinicAssistant } from "../lib/llm.js";

interface HydratedMessageRow {
  id: string;
  patient_email: string;
  role: "user" | "assistant";
  content: string;
  proposal_id: string | null;
  msg_provenance: Provenance | null;
  created_at: Date | string;
  p_action: ProposalAction | null;
  p_appointment_id: string | null;
  p_doctor_id: string | null;
  p_doctor_name: string | null;
  p_doctor_speciality: string | null;
  p_old_start: Date | string | null;
  p_new_start: Date | string | null;
  p_reason: string | null;
  p_status: ProposalStatus | null;
  p_provenance: Provenance | null;
  p_created_at: Date | string | null;
}

function mapHydratedMessageRow(row: HydratedMessageRow): ChatMessageView {
  const proposal =
    row.proposal_id &&
    row.p_action &&
    row.p_doctor_id &&
    row.p_doctor_name &&
    row.p_doctor_speciality &&
    row.p_status &&
    row.p_provenance &&
    row.p_created_at
      ? {
          id: row.proposal_id,
          patientEmail: row.patient_email,
          action: row.p_action,
          appointmentId: row.p_appointment_id,
          doctorId: row.p_doctor_id,
          doctorName: row.p_doctor_name,
          doctorSpeciality: row.p_doctor_speciality,
          oldStart: row.p_old_start ? toKarachiIso(row.p_old_start) : null,
          newStart: row.p_new_start ? toKarachiIso(row.p_new_start) : null,
          reason: row.p_reason,
          status: row.p_status,
          provenance: row.p_provenance,
          createdAt: toKarachiIso(row.p_created_at),
        }
      : null;

  return {
    id: row.id,
    patientEmail: row.patient_email,
    role: row.role,
    content: row.content,
    proposalId: row.proposal_id,
    proposal,
    provenance: row.msg_provenance ?? proposal?.provenance ?? null,
    createdAt: toKarachiIso(row.created_at),
  };
}

async function getPatientChatHistory(
  patientEmail: string,
): Promise<ChatMessageView[]> {
  const res = await query<HydratedMessageRow>(
    `SELECT cm.id, cm.patient_email, cm.role, cm.content, cm.proposal_id,
            cm.provenance AS msg_provenance, cm.created_at,
            p.action AS p_action, p.appointment_id AS p_appointment_id,
            p.doctor_id AS p_doctor_id, d.name AS p_doctor_name,
            d.speciality AS p_doctor_speciality, p.old_start AS p_old_start,
            p.new_start AS p_new_start, p.reason AS p_reason,
            p.status AS p_status, p.provenance AS p_provenance,
            p.created_at AS p_created_at
     FROM chat_messages cm
     LEFT JOIN proposals p ON p.id = cm.proposal_id
     LEFT JOIN doctors d ON d.id = p.doctor_id
     WHERE cm.patient_email = $1
     ORDER BY cm.created_at ASC`,
    [patientEmail],
  );
  return res.rows.map(mapHydratedMessageRow);
}

function writeSseEvent(
  res: Response,
  event: "status" | "message" | "error",
  payload: unknown,
): void {
  if (res.writableEnded) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

export const chatRouter = Router();

chatRouter.use(requireAuth, requireRole("patient"));

chatRouter.get("/messages", async (req, res, next) => {
  try {
    const messages = await getPatientChatHistory(req.user!.email);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

chatRouter.post("/", async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Message text is required." });
    return;
  }

  const patientEmail = req.user!.email;
  const patientName = req.user!.name;
  const userMessage = parsed.data.message;

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  try {
    // Load prior history before persisting the new user message
    const [priorHistory, pendingProposal] = await Promise.all([
      getPatientChatHistory(patientEmail),
      getPendingProposal(patientEmail),
    ]);

    await query(
      `INSERT INTO chat_messages (patient_email, role, content) VALUES ($1, 'user', $2)`,
      [patientEmail, userMessage],
    );

    // Deterministic pre-LLM emergency triage
    const emergency = detectEmergency(userMessage);
    if (emergency.isEmergency && emergency.directive) {
      writeSseEvent(res, "status", {
        label: "Checking urgent symptom safety...",
      });

      const ins = await query<{ id: string; created_at: Date | string }>(
        `INSERT INTO chat_messages (patient_email, role, content)
         VALUES ($1, 'assistant', $2)
         RETURNING id, created_at`,
        [patientEmail, emergency.directive],
      );

      const messageView: ChatMessageView = {
        id: ins.rows[0].id,
        patientEmail,
        role: "assistant",
        content: emergency.directive,
        proposalId: null,
        proposal: null,
        provenance: null,
        createdAt: toKarachiIso(ins.rows[0].created_at),
      };

      writeSseEvent(res, "message", {
        message: messageView,
        appointmentsUpdated: false,
      });
      res.end();
      return;
    }

    writeSseEvent(res, "status", {
      label: "Reviewing ShifaCare Clinic schedule...",
    });

    const outcome = await runClinicAssistant({
      patientEmail,
      patientName,
      userMessage,
      history: priorHistory,
      pendingProposal,
      onStatus: (label) => {
        writeSseEvent(res, "status", { label });
      },
    });

    const ins = await query<{ id: string; created_at: Date | string }>(
      `INSERT INTO chat_messages (patient_email, role, content, proposal_id, provenance)
       VALUES ($1, 'assistant', $2, $3, $4::jsonb)
       RETURNING id, created_at`,
      [
        patientEmail,
        outcome.content,
        outcome.proposal?.id ?? null,
        outcome.provenance ? JSON.stringify(outcome.provenance) : null,
      ],
    );

    const assistantView: ChatMessageView = {
      id: ins.rows[0].id,
      patientEmail,
      role: "assistant",
      content: outcome.content,
      proposalId: outcome.proposal?.id ?? null,
      proposal: outcome.proposal,
      provenance: outcome.provenance,
      createdAt: toKarachiIso(ins.rows[0].created_at),
    };

    writeSseEvent(res, "message", {
      message: assistantView,
      appointmentsUpdated: outcome.appointmentsUpdated,
    });
    res.end();
  } catch (err) {
    const code =
      err instanceof LlmUnavailableError ? err.code : "CHAT_PROCESSING_ERROR";
    const errorMessage =
      err instanceof Error
        ? err.message
        : "Unable to process your request right now.";
    writeSseEvent(res, "error", { error: errorMessage, code });
    res.end();
  }
});
