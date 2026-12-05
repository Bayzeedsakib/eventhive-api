import { Request, Response, NextFunction } from "express";
import { authService } from "./authService";
import sendResponse from "../../middleware/auth.middleware";
import globalErrorHandler from "../../middleware/error.middleware";
import AppError from "../../utils/AppError";

const userSignup = async (req: Request, res: Response) => {
  const result = await authService.userSignupFromDB(req.body);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "User registered successfully",
    data: result,
  });
};

export const authController = {
  userSignup,
};
