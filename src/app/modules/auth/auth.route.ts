import { NextFunction, Request, Response, Router } from "express";
import passport from "passport";
import { envVars } from "../../config/env";
import { Role } from "../user/user.interface";
import { AuthControllers } from "./auth.controller";
import { checkAuth } from "../../middlewares/checkAuth";
import { authRateLimiter } from "../../middlewares/security";

const router = Router()

router.post("/login", authRateLimiter, AuthControllers.credentialsLogin)
router.post("/refresh-token", AuthControllers.getNewAccessToken)
router.post("/logout", AuthControllers.logout)
router.post("/change-password", checkAuth(...Object.values(Role)), AuthControllers.changePassword)
router.post("/set-password", checkAuth(...Object.values(Role)), AuthControllers.setPassword)
router.post("/forgot-password", authRateLimiter, AuthControllers.forgotPassword)
router.post("/reset-password", checkAuth(...Object.values(Role)), AuthControllers.resetPassword)
router.get("/ice-servers", checkAuth(...Object.values(Role)), AuthControllers.getIceServers)


router.get("/google", async (req: Request, res: Response, next: NextFunction) => {
    const redirect = (req.query.redirect as string) || "chat";
    const platform = req.query.platform === "app" ? "app:" : "";
    passport.authenticate("google", {
        scope: ["profile", "email"],
        state: `${platform}${redirect}`,
    })(req, res, next);
});

// api/v1/auth/google/callback?state=/booking
router.get("/google/callback", passport.authenticate("google", { failureRedirect: `${envVars.FRONTEND_URL}/login?error=There is some issues with your account. Please contact with out support team!` }), AuthControllers.googleCallbackController)

export const AuthRoutes = router;