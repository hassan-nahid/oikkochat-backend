/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextFunction, Request, Response } from "express"
import httpStatus from "http-status-codes"
import { JwtPayload } from "jsonwebtoken"
import passport from "passport"
import { envVars } from "../../config/env"
import AppError from "../../errorHelpers/AppError"
import { sendResponse } from "../../utils/sendResponse"
import { setAuthCookie } from "../../utils/setCookie"
import { createUserTokens } from "../../utils/userTokens"
import { AuthServices } from "./auth.service"
import { catchAsync } from "../../utils/catchAsync"

const credentialsLogin = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    // const loginInfo = await AuthServices.credentialsLogin(req.body)

    passport.authenticate("local", async (err: any, user: any, info: any) => {

        if (err) {

            return next(new AppError(401, err))
        }

        if (!user) {

            return next(new AppError(401, info.message))
        }

        const userTokens = await createUserTokens(user)

        // delete user.toObject().password

        const { password: pass, ...rest } = user.toObject()


        setAuthCookie(res, userTokens)

        sendResponse(res, {
            success: true,
            statusCode: httpStatus.OK,
            message: "User Logged In Successfully",
            data: {
                accessToken: userTokens.accessToken,
                refreshToken: userTokens.refreshToken,
                user: rest

            },
        })
    })(req, res, next)


})
const getNewAccessToken = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!refreshToken) {
        throw new AppError(httpStatus.BAD_REQUEST, "No refresh token received")
    }
    const tokenInfo = await AuthServices.getNewAccessToken(refreshToken as string)


    setAuthCookie(res, tokenInfo);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "New Access Token Retrived Successfully",
        data: tokenInfo,
    })
})
const logout = catchAsync(async (req: Request, res: Response, next: NextFunction) => {

    res.clearCookie("accessToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none"
    })
    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: true,
        sameSite: "none"
    })

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "User Logged Out Successfully",
        data: null,
    })
})
const changePassword = catchAsync(async (req: Request, res: Response, next: NextFunction) => {

    const newPassword = req.body.newPassword;
    const oldPassword = req.body.oldPassword;
    const decodedToken = req.user

    await AuthServices.changePassword(oldPassword, newPassword, decodedToken as JwtPayload);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Password Changed Successfully",
        data: null,
    })
})
const resetPassword = catchAsync(async (req: Request, res: Response, next: NextFunction) => {

    const decodedToken = req.user

    await AuthServices.resetPassword(req.body, decodedToken as JwtPayload);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Password Changed Successfully",
        data: null,
    })
})
const setPassword = catchAsync(async (req: Request, res: Response, next: NextFunction) => {

    const decodedToken = req.user as JwtPayload
    const { password } = req.body;

    await AuthServices.setPassword(decodedToken.userId, password);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Password Changed Successfully",
        data: null,
    })
})
const forgotPassword = catchAsync(async (req: Request, res: Response, next: NextFunction) => {


    const { email } = req.body;

    await AuthServices.forgotPassword(email);

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Email Sent Successfully",
        data: null,
    })
})
const googleCallbackController = catchAsync(async (req: Request, res: Response, next: NextFunction) => {

    let rawState = req.query.state ? (req.query.state as string) : "chat";
    const isNativeApp = rawState.startsWith("app:");
    if (isNativeApp) {
        rawState = rawState.slice(4);
    }

    let redirectTo = rawState || "chat";
    if (redirectTo.startsWith("/")) {
        redirectTo = redirectTo.slice(1);
    }

    const user = req.user;

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User Not Found");
    }

    const tokenInfo = createUserTokens(user);

    setAuthCookie(res, tokenInfo);

    const hashFragment = `accessToken=${encodeURIComponent(tokenInfo.accessToken)}&refreshToken=${encodeURIComponent(tokenInfo.refreshToken)}&redirect=${encodeURIComponent(redirectTo || "chat")}`;

    if (isNativeApp) {
        res.redirect(`me.oikko.app://auth/google/callback#${hashFragment}`);
        return;
    }

    const frontendUrl = envVars.FRONTEND_URL.replace(/\/$/, "");
    res.redirect(`${frontendUrl}/auth/google/callback#${hashFragment}`);
})

const getIceServers = catchAsync(async (_req: Request, res: Response) => {
    const defaultStunServers = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun.cloudflare.com:3478" },
    ];

    let cloudflareDebug: string | undefined;

    if (envVars.CLOUDFLARE_TURN_KEY_ID && envVars.CLOUDFLARE_TURN_API_TOKEN) {
        try {
            const response = await fetch(
                `https://rtc.live.cloudflare.com/v1/turn/keys/${envVars.CLOUDFLARE_TURN_KEY_ID.trim()}/credentials/generate-ice-servers`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${envVars.CLOUDFLARE_TURN_API_TOKEN.trim()}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ ttl: 86400 }),
                }
            );

            if (response.ok) {
                const payload = (await response.json()) as {
                    iceServers?: Array<{ urls: string | string[]; username?: string; credential?: string }>;
                };
                if (payload?.iceServers) {
                    const cfServers = Array.isArray(payload.iceServers)
                        ? payload.iceServers
                        : [payload.iceServers];

                    sendResponse(res, {
                        success: true,
                        statusCode: httpStatus.OK,
                        message: "Cloudflare TURN ICE servers generated",
                        data: {
                            provider: "cloudflare",
                            iceServers: [...defaultStunServers, ...cfServers],
                        },
                    });
                    return;
                }
            } else {
                const errText = await response.text();
                cloudflareDebug = `Cloudflare TURN API ${response.status}: ${errText}`;
            }
        } catch (err) {
            cloudflareDebug = `Cloudflare TURN fetch error: ${(err as Error).message}`;
        }
    } else {
        cloudflareDebug = "CLOUDFLARE_TURN_KEY_ID or CLOUDFLARE_TURN_API_TOKEN not loaded in env";
    }

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Fallback ICE servers retrieved",
        data: {
            provider: "fallback",
            ...(envVars.NODE_ENV === "development" && cloudflareDebug
                ? { debug: cloudflareDebug }
                : {}),
            iceServers: [
                ...defaultStunServers,
                {
                    urls: "turn:openrelay.metered.ca:80",
                    username: "openrelayproject",
                    credential: "openrelayproject",
                },
                {
                    urls: "turn:openrelay.metered.ca:443?transport=tcp",
                    username: "openrelayproject",
                    credential: "openrelayproject",
                },
            ],
        },
    });
});

export const AuthControllers = {
    credentialsLogin,
    getNewAccessToken,
    logout,
    resetPassword,
    setPassword,
    forgotPassword,
    changePassword,
    googleCallbackController,
    getIceServers
}