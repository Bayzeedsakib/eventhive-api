import { pool } from "../../config/db";
import bcrypt from "bcrypt";
import AppError from "../../utils/AppError";
import { USER_ROLE } from "../../types/index";
import { ILogin, ISignup } from "./auth.interface";
import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import config from "../../config/env";
import { Result } from "pg";

const userSignupFromDB = async (payload: ISignup) => {
  // 1. Guard against a missing body
  // 2. Validate name, email, password: each must be a non-empty string -> else AppError 400
  // 3. Validate role: if provided, must be "attendee" or "organizer" -> else AppError 400
  //    if not provided -> "attendee"
  // 4. Hash the password with bcrypt
  // 5. INSERT ... RETURNING only safe columns (no password)
  // 6. Return the row

  // console.log(payload);

  if (!payload || typeof payload !== "object") {
    throw new AppError(400, "Validation failed. Requirement missing");
  }

  const { name, email, password, role } = payload;

  if (typeof name !== "string" || name.trim() === "") {
    throw new AppError(400, "Validation Error", [
      { field: "name", message: "Name is required" },
    ]);
  }
  if (name.length > 255) {
    throw new AppError(400, "Validation Error", [
      { field: "name", message: "Name must be at most 255 characters" },
    ]);
  }

  if (typeof email !== "string" || email.trim() === "") {
    throw new AppError(400, "Validation Error", [
      { field: "email", message: "Email is required" },
    ]);
  }
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email.trim())) {
    throw new AppError(400, "Validation Error", [
      { field: "email", message: "Invalid email format" },
    ]);
  }
  if (email.trim().length > 255) {
    throw new AppError(400, "Validation Error", [
      { field: "email", message: "Email must be at most 255 characters" },
    ]);
  }

  if (typeof password !== "string" || password.trim() === "") {
    throw new AppError(400, "Validation Error", [
      { field: "password", message: "Password is required" },
    ]);
  }

  if (role !== undefined && !Object.values(USER_ROLE).includes(role)) {
    throw new AppError(400, "Validation Error", [
      { field: "role", message: "Role must be attendee or organizer" },
    ]);
  }

  const normalizedEmail = email.trim().toLowerCase();

  const hashPassword = await bcrypt.hash(password, 11);

  const user = await pool.query(
    `
    INSERT INTO users (name, email, password, role)
    VALUES ($1, $2, $3, COALESCE($4, 'attendee'))
    RETURNING id, name, email, role, created_at, updated_at
    `,
    [name.trim(), normalizedEmail, hashPassword, role],
  );

  // console.log({ result: user.rows[0] });

  return user.rows[0];
};

const userLoginFromDb = async (payload: ILogin) => {
  // 1. Guard against a missing body -> 400
  // 2. Validate email and password: non-empty strings -> else 400
  // 3. Normalize the email exactly like signup
  // 4. SELECT the user by email
  // 5. No user -> 401 "Invalid email or password"
  // 6. bcrypt.compare(plainPassword, hash); false ->  401 message
  // 7. jwt.sign({ id, role }, secret, { expiresIn })
  // 8. Return { token, user: { id, name, email, role } }. No password!

  if (!payload || typeof payload !== "object") {
    throw new AppError(400, "Validation failed. Requirement missing");
  }
  const { email, password } = payload;

  if (typeof email !== "string" || email.trim() === "") {
    throw new AppError(400, "Validation Error", [
      { field: "email", message: "Email is required" },
    ]);
  }
  if (typeof password !== "string" || password.trim() === "") {
    throw new AppError(400, "Validation Error", [
      { field: "password", message: "Password is required" },
    ]);
  }

  const normaLizedEmail = email.trim().toLocaleLowerCase();

  const user = await pool.query(
    `
    
   SELECT * FROM users WHERE email = $1 
    
    `,
    [normaLizedEmail],
  );

  if (user.rowCount === 0) {
    throw new AppError(401, "Invalid email or password");
  }

  const matchPassword = await bcrypt.compare(password, user.rows[0].password);
  if (!matchPassword) {
    throw new AppError(401, "Invalid email or password");
  }

  const jwtPayload = {
    id: user.rows[0].id,
    role: user.rows[0].role,
  };

  const accessToken = jwt.sign(jwtPayload, config.jwt_secret, {
    expiresIn: config.jwt_expires_in as SignOptions["expiresIn"],
  });

  delete user.rows[0].password;
  delete user.rows[0].created_at;
  delete user.rows[0].updated_at;

  return { token: accessToken, user: user.rows[0] };
};
export const authService = {
  userSignupFromDB,
  userLoginFromDb,
};
