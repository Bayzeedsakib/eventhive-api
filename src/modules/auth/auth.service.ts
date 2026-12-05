import { pool } from "../../db";
import bcrypt from "bcryptjs";
import AppError from "../../utils/AppError";
import { USER_ROLE } from "../../types/index";
import { ISignup } from "./auth.interface";

const userSignupFromDB = async (payload: ISignup) => {
  // 1. Guard against a missing body
  // 2. Validate name, email, password: each must be a non-empty string -> else AppError 400
  // 3. Validate role: if provided, must be "attendee" or "organizer" -> else AppError 400
  //    if not provided -> "attendee"
  // 4. Hash the password with bcrypt (8–12 rounds)
  // 5. INSERT ... RETURNING only safe columns (no password)
  // 6. Return the row

  if (!payload || typeof payload !== "object") {
    throw new AppError(400, "Validation failed. Requirement missing");
  }

  const { name, email, password, role } = payload;

  if (
    typeof name !== "string" ||
    name.trim() === "" ||
    typeof email !== "string" ||
    email.trim() === "" ||
    typeof password !== "string" ||
    password.trim() === ""
  ) {
    throw new AppError(400, "Each requirement must be non empty string");
  }

  if (role !== undefined && !Object.values(USER_ROLE).includes(role)) {
    throw new AppError(400, "Role must be attendee or organizer");
  }

  const normalizedEmail = email.trim().toLowerCase();

  const hashPassword = await bcrypt.hash(password, 11);

  const user = await pool.query(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, COALESCE($4, 'attendee'))
    RETURNING id, name, email, role, created_at, updated_at
    `,
    [name, normalizedEmail, hashPassword, role],
  );

  return user.rows[0];
};

export const authService = {
  userSignupFromDB,
};
