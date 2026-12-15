import cookieParser from "cookie-parser";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { query } from "./db/client.js";
import { listDoctors } from "./lib/booking-service.js";
import {
  getClinicNowIso,
  getClinicTimezone,
  getClinicToday,
} from "./lib/clock.js";
import { adminRouter } from "./routes/admin.js";
import { appointmentsRouter } from "./routes/appointments.js";
import { authRouter } from "./routes/auth.js";
import { chatRouter } from "./routes/chat.js";
import { doctorRouter } from "./routes/doctor.js";

export function createApp() {
  const app = express();

  app.use(express.json({ limit: "256kb" }));
  app.use(cookieParser());

  app.get("/api/health", async (_req, res) => {
    try {
      await query("SELECT 1");
      res.json({
        ok: true,
        db: "connected",
        clinicToday: getClinicToday(),
      });
    } catch {
      res.status(503).json({
        ok: false,
        db: "disconnected",
        clinicToday: getClinicToday(),
      });
    }
  });

  app.get("/api/meta", async (_req, res, next) => {
    try {
      const doctors = await listDoctors();
      res.json({
        clinicName: "ShifaCare Family Clinic, Islamabad",
        clinicToday: getClinicToday(),
        clinicNowIso: getClinicNowIso(),
        timezone: getClinicTimezone(),
        doctors,
      });
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/auth", authRouter);
  app.use("/api/appointments", appointmentsRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/doctor", doctorRouter);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const status =
        typeof err === "object" &&
        err !== null &&
        "status" in err &&
        typeof (err as { status?: unknown }).status === "number"
          ? (err as { status: number }).status
          : 500;
      const safeMessage =
        err instanceof Error && status < 500
          ? err.message
          : "Internal server error.";

      if (status >= 500) {
        console.error(
          "Unhandled API error:",
          err instanceof Error ? err.name : "UnknownError",
        );
      }
      res.status(status).json({ error: safeMessage });
    },
  );

  return app;
}

export const app = createApp();
export default app;
