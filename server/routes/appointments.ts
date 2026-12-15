import { Router } from "express";
import {
  CancelProposalRequestSchema,
  ConfirmProposalRequestSchema,
} from "../../shared/contracts.js";
import { requireAuth, requireRole } from "../lib/auth.js";
import {
  cancelProposalForPatient,
  confirmProposalForPatient,
  getPatientBookedAppointments,
  getPendingProposal,
} from "../lib/booking-service.js";

export const appointmentsRouter = Router();

appointmentsRouter.use(requireAuth, requireRole("patient"));

appointmentsRouter.get("/me", async (req, res, next) => {
  try {
    const patientEmail = req.user!.email;
    const [appointments, pendingProposal] = await Promise.all([
      getPatientBookedAppointments(patientEmail),
      getPendingProposal(patientEmail),
    ]);
    res.json({ appointments, pendingProposal });
  } catch (err) {
    next(err);
  }
});

appointmentsRouter.post("/confirm", async (req, res, next) => {
  try {
    const parsed = ConfirmProposalRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Valid proposalId is required." });
      return;
    }

    const outcome = await confirmProposalForPatient({
      patientEmail: req.user!.email,
      proposalId: parsed.data.proposalId,
      actorRole: "patient",
    });

    if (!outcome.ok) {
      res.status(outcome.statusCode).json({
        error: outcome.error,
        nearestSlots: outcome.nearestSlots ?? [],
      });
      return;
    }

    res.json({
      appointment: outcome.appointment,
      changeLog: outcome.changeLog,
      proposal: outcome.proposal,
      confirmationMessage: outcome.confirmationMessage,
    });
  } catch (err) {
    next(err);
  }
});

appointmentsRouter.post("/cancel-proposal", async (req, res, next) => {
  try {
    const parsed = CancelProposalRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Valid proposalId is required." });
      return;
    }

    const proposal = await cancelProposalForPatient({
      patientEmail: req.user!.email,
      proposalId: parsed.data.proposalId,
    });

    if (!proposal) {
      res.status(404).json({ error: "Pending proposal not found." });
      return;
    }

    res.json({ proposal });
  } catch (err) {
    next(err);
  }
});
