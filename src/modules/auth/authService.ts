import { pool } from "../../db";
import bcrypt from "bcryptjs";
import AppError from "../../utils/AppError";
import { Role } from "../../types/index";
import { ISignup } from "./auth.interface";
import config from "../../Config/index";

const userSignupFromDB = async (payload: ISignup) => {
  // 1. Guard against a missing body
  // 2. Validate name, email, password: each must be a non-empty string -> else AppError 400
  // 3. Validate role: if provided, must be "attendee" or "organizer" -> else AppError 400
  //    if not provided -> "attendee"
  // 4. Hash the password with bcrypt (8–12 rounds)
  // 5. INSERT ... RETURNING only safe columns (no password)
  // 6. Return the row

  const { name, email, password, role } = payload;
  const keys = Object.keys(payload);

  //   console.log({ keys });

  if (!payload || keys.length === 0) {
    throw new AppError(400, "Validation failed. Requirement missing");
  }

  if (
    name !== "string" ||
    name.trim() === "" ||
    email !== "string" ||
    email.trim() === "" ||
    password !== "string" ||
    password.trim() === ""
  ) {
    throw new AppError(400, "Each requirement must be non empty string");
  }

  if (!role) {
    throw new AppError(400, "Role must be attendee or organizer");
  }

  const hashPassword = await bcrypt.hash(password, 11);

  const user = await pool.query(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, COALESCE($4, 'attendee'))
    RETURNING id, name, email, role, created_at, updated_at
    `,
    [name, email, hashPassword, role],
  );

  return user.rows[0];
};

export const authService = {
  userSignupFromDB,
};
