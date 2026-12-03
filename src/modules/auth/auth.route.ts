import { Router } from "express";
import { authController } from "./authController";

const router = Router();

router.post("/signup", authController.userSignup);

export const authRoute = router;
