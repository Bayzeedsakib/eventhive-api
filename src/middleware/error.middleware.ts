import { NextFunction, Request, Response } from "express";
import AppError from "../utils/AppError";

const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors && { errors: err.errors }),
    });
  }

  if (err.code === "23505") {
    return res.status(409).json({
      success: false,
      message: "Duplicate value: this email already exists",
    });
  }

  // Safety net for values that pass our checks but not the database's:
  // 22xxx = invalid input data (e.g. 22003 number out of range,
  // 22001 text too long, 22007/22008 bad date),
  // 23514 = a CHECK constraint failed
  if (typeof err.code === "string" && err.code.startsWith("22")) {
    return res.status(400).json({
      success: false,
      message: "Invalid input value",
    });
  }

  if (err.code === "23514") {
    return res.status(400).json({
      success: false,
      message: "Value breaks a database rule",
    });
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON in request body",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export default globalErrorHandler;
