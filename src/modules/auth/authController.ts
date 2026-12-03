import { Request, Response } from "express";
import { authService } from "./authService";
import sendResponse from "../../middleware/auth.middleware";
import globalErrorHandler from "../../middleware/error.middleware";
import AppError from "../../utils/AppError";

const userSignup = async (req: Request, res: Response) => {
  try {
    const result = await authService.userSignupFromDB(req.body);

    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: "User registered successfully",
      data: result,
    });
  } catch (error: any) {
    sendResponse(res, {
      statusCode: 500,
      success: false,
      message: error?.message,
      error: error,
    });
  }
};

export const authController = {
  userSignup,
};
