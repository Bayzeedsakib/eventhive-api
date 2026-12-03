import { NextFunction, Request, Response } from "express";
import sendResponse from "../utils/sendResponse";
import AppError from "../utils/AppError";

const globalErrorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        success: false,
        message: err.message,
      });
    }

    if (err.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Duplicate value: this record already exists",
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
  } catch (error) {
    next(error);
  }
};

export default globalErrorHandler;
