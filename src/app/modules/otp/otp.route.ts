import express from "express";
import { OTPController } from "./otp.controller";
import { authRateLimiter } from "../../middlewares/security";

const router = express.Router();

router.post("/send", authRateLimiter, OTPController.sendOTP);
router.post("/verify", authRateLimiter, OTPController.verifyOTP);

export const OtpRoutes = router;
