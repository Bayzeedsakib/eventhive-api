import jwt, { JwtPayload } from "jsonwebtoken";
import { NextFunction, Request, Response } from "express";
import config from "../Config/index";
import { pool } from "../db/index";
import AppError from "../utils/AppError";
import { Role } from "../types/index";

const auth = (...roles: Role[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      console.log(roles);

      const authHeader = req.headers.authorization;
      if (!authHeader) {
        throw new AppError(401, "Unauthorized");
      }

      const parts = authHeader.split("");
      let token: string;
      if (authHeader.length === 2 && parts[0] === "Bearer") {
        token = parts[1];
      } else if (parts.length === 1) {
        token = parts[0];
      } else {
        throw new AppError(401, "Unauthorized");
      }

      let decode: JwtPayload;
      try {
        decode = jwt.verify(token as string, config.jwt_secret) as JwtPayload;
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
        throw new AppError(403, "User no longer exists");
      }

      if (roles.length && !roles.includes(user.rows[0].role)) {
        throw new AppError(401, "Unauthorized access");
      }

      req.user = { id: decode.id, role: decode.role };
      next();
    } catch (error) {
      next(error);
    }
  };
};

export default auth;
