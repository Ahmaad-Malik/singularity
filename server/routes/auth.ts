import { Router } from "express";
import { LoginRequestSchema, type UserRole } from "../../shared/contracts.js";
import { query } from "../db/client.js";
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "../lib/auth.js";

interface UserAuthRow {
  email: string;
  name: string;
  role: UserRole;
  password_hash: string;
  doctor_id: string | null;
}

export const authRouter = Router();

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = LoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Please enter a valid email and password." });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const { password } = parsed.data;

    const result = await query<UserAuthRow>(
      `SELECT email, name, role, password_hash, doctor_id
       FROM users
       WHERE LOWER(email) = $1`,
      [email],
    );

    const userRow = result.rows[0];
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const session = {
      email: userRow.email,
      name: userRow.name,
      role: userRow.role,
      doctorId: userRow.doctor_id,
    };

    const token = await signSessionToken(session);
    setSessionCookie(res, token);
    res.json({ user: session });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});
