import { Request } from "express";
import { JwtPayload } from "jsonwebtoken";
import { Role } from "../types";
declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: Role };
    }
  }
}

export {};
