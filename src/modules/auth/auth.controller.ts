import { Request, Response } from "express";
import { authService } from "./auth.service";
import sendResponse from "../../utils/sendResponse";

const userSignup = async (req: Request, res: Response) => {
  const result = await authService.userSignupFromDB(req.body);

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: "User registered successfully",
    data: result,
  });
};

const userLogin = async (req: Request, res: Response) => {
  const result = await authService.userLoginFromDb(req.body);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Login successfull",
    data: result,
  });
};

export const authController = {
  userSignup,
  userLogin,
};
