import jwt, { JwtPayload } from "jsonwebtoken";
import { NextFunction, Request, Response } from "express";
import config from "../config/env";
import { pool } from "../config/db";
import AppError from "../utils/AppError";
import { Role } from "../types/index";

const auth = (...roles: Role[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      //   console.log(roles);

      const authHeader = req.headers.authorization;
      if (!authHeader) {
        throw new AppError(401, "Unauthorized");
      }

      // "Bearer <token>" (any case, extra spaces ok) or just "<token>"
      const parts = authHeader.trim().split(/\s+/);
      let token: string;
      if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
        token = parts[1];
      } else if (parts.length === 1 && parts[0] !== "") {
        token = parts[0];
      } else {
        throw new AppError(401, "Unauthorized");
      }

      let decode: JwtPayload;
      try {
        decode = jwt.verify(token, config.jwt_secret) as JwtPayload;
      } catch (error) {
        throw new AppError(401, "Invalid or expired token");
      }

      const user = await pool.query(
        `
        SELECT id, role FROM users WHERE id = $1
        `,
        [decode.id],
      );

      if (user.rowCount === 0) {
        throw new AppError(401, "User no longer exists");
      }

      if (roles.length && !roles.includes(user.rows[0].role)) {
        throw new AppError(403, "Unauthorized access");
      }

      req.user = { id: decode.id, role: decode.role };
      next();
    } catch (error) {
      next(error);
    }
  };
};

export default auth;
