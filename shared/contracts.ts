import { z } from "zod";

export const UserRoleSchema = z.enum(["patient", "reception", "doctor"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const UserSessionSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  role: UserRoleSchema,
  doctorId: z.string().nullable(),
});
export type UserSession = z.infer<typeof UserSessionSchema>;

export const DoctorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  speciality: z.string().min(1),
  workingDays: z.array(z.number().int().min(1).max(7)),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  slotMinutes: z.number().int().positive(),
});
export type Doctor = z.infer<typeof DoctorSchema>;

export const ProvenanceSchema = z.object({
  sourceTable: z.string().min(1),
  slotId: z.string().min(1),
  checkedAt: z.string().min(1),
  rulesPassed: z.array(z.string()),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;

export const SlotOptionSchema = z.object({
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  label: z.string().min(1),
});
export type SlotOption = z.infer<typeof SlotOptionSchema>;

export const AppointmentStatusSchema = z.enum(["BOOKED", "CANCELLED"]);
export type AppointmentStatus = z.infer<typeof AppointmentStatusSchema>;

export const AppointmentViewSchema = z.object({
  id: z.string().uuid(),
  doctorId: z.string(),
  doctorName: z.string(),
  doctorSpeciality: z.string(),
  patientEmail: z.string().email(),
  patientName: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  status: AppointmentStatusSchema,
  reason: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AppointmentView = z.infer<typeof AppointmentViewSchema>;

export const AdminAppointmentViewSchema = AppointmentViewSchema;
export type AdminAppointmentView = z.infer<typeof AdminAppointmentViewSchema>;

export const DoctorAppointmentViewSchema = AppointmentViewSchema;
export type DoctorAppointmentView = z.infer<typeof DoctorAppointmentViewSchema>;

export const ProposalActionSchema = z.enum(["BOOK", "RESCHEDULE", "CANCEL"]);
export type ProposalAction = z.infer<typeof ProposalActionSchema>;

export const ProposalStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "EXPIRED",
]);
export type ProposalStatus = z.infer<typeof ProposalStatusSchema>;

export const ProposalViewSchema = z.object({
  id: z.string().uuid(),
  patientEmail: z.string().email(),
  action: ProposalActionSchema,
  appointmentId: z.string().uuid().nullable(),
  doctorId: z.string(),
  doctorName: z.string(),
  doctorSpeciality: z.string(),
  oldStart: z.string().nullable(),
  newStart: z.string().nullable(),
  reason: z.string().nullable(),
  status: ProposalStatusSchema,
  provenance: ProvenanceSchema,
  createdAt: z.string(),
});
export type ProposalView = z.infer<typeof ProposalViewSchema>;

export const ChatMessageViewSchema = z.object({
  id: z.string().uuid(),
  patientEmail: z.string().email(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  proposalId: z.string().uuid().nullable(),
  proposal: ProposalViewSchema.nullable(),
  provenance: ProvenanceSchema.nullable(),
  createdAt: z.string(),
});
export type ChatMessageView = z.infer<typeof ChatMessageViewSchema>;

export const ChangeLogActionSchema = z.enum([
  "BOOKED",
  "RESCHEDULED",
  "CANCELLED",
]);
export type ChangeLogAction = z.infer<typeof ChangeLogActionSchema>;

export const ChangeLogViewSchema = z.object({
  id: z.string().uuid(),
  appointmentId: z.string().uuid(),
  doctorId: z.string().optional(),
  doctorName: z.string().optional(),
  patientEmail: z.string().email().optional(),
  patientName: z.string().optional(),
  action: ChangeLogActionSchema,
  oldStart: z.string().nullable(),
  newStart: z.string().nullable(),
  actorEmail: z.string().email(),
  actorRole: z.enum(["patient", "reception"]),
  note: z.string(),
  createdAt: z.string(),
});
export type ChangeLogView = z.infer<typeof ChangeLogViewSchema>;

export const SlotOccupancySummarySchema = z.object({
  doctorId: z.string(),
  doctorName: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalSlots: z.number().int().nonnegative(),
  bookedSlots: z.number().int().nonnegative(),
  freeSlots: z.number().int().nonnegative(),
});
export type SlotOccupancySummary = z.infer<typeof SlotOccupancySummarySchema>;

export const DoctorSlotCellStatusSchema = z.enum([
  "BOOKED",
  "FREE",
  "OFF_DAY",
  "CLOSED",
]);
export type DoctorSlotCellStatus = z.infer<typeof DoctorSlotCellStatusSchema>;

export const DoctorSlotCellSchema = z.object({
  startTime: z.string(),
  endTime: z.string(),
  timeLabel: z.string(),
  status: DoctorSlotCellStatusSchema,
  appointment: DoctorAppointmentViewSchema.nullable(),
});
export type DoctorSlotCell = z.infer<typeof DoctorSlotCellSchema>;

export const DoctorDayGridSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateLabel: z.string(),
  weekday: z.number().int().min(1).max(7),
  isClinicOpen: z.boolean(),
  isDoctorWorking: z.boolean(),
  slots: z.array(DoctorSlotCellSchema),
});
export type DoctorDayGrid = z.infer<typeof DoctorDayGridSchema>;

// Request and query validation schemas
export const LoginRequestSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ConfirmProposalRequestSchema = z.object({
  proposalId: z.string().uuid(),
});
export type ConfirmProposalRequest = z.infer<typeof ConfirmProposalRequestSchema>;

export const CancelProposalRequestSchema = z.object({
  proposalId: z.string().uuid(),
});
export type CancelProposalRequest = z.infer<typeof CancelProposalRequestSchema>;

export const AdminAppointmentsQuerySchema = z.object({
  doctorId: z.string().trim().optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
export type AdminAppointmentsQuery = z.infer<typeof AdminAppointmentsQuerySchema>;

export const DoctorScheduleQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  days: z.coerce.number().int().min(1).max(14).optional(),
});
export type DoctorScheduleQuery = z.infer<typeof DoctorScheduleQuerySchema>;

export const DoctorAppointmentsQuerySchema = z.object({
  status: AppointmentStatusSchema.optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});
export type DoctorAppointmentsQuery = z.infer<
  typeof DoctorAppointmentsQuerySchema
>;
