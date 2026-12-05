import webpush from "web-push";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { envVars } from "../config/env";
import { User } from "../modules/user/user.model";

let vapidConfigured = false;
let fcmConfigured = false;

if (envVars.VAPID_PUBLIC_KEY && envVars.VAPID_PRIVATE_KEY) {
    try {
        webpush.setVapidDetails(
            envVars.VAPID_SUBJECT || "mailto:support@oikko.me",
            envVars.VAPID_PUBLIC_KEY,
            envVars.VAPID_PRIVATE_KEY
        );
        vapidConfigured = true;
    } catch {
        vapidConfigured = false;
    }
}

if (
    envVars.FIREBASE_PROJECT_ID &&
    envVars.FIREBASE_CLIENT_EMAIL &&
    envVars.FIREBASE_PRIVATE_KEY
) {
    try {
        if (getApps().length === 0) {
            initializeApp({
                credential: cert({
                    projectId: envVars.FIREBASE_PROJECT_ID,
                    clientEmail: envVars.FIREBASE_CLIENT_EMAIL,
                    privateKey: envVars.FIREBASE_PRIVATE_KEY,
                }),
            });
        }
        fcmConfigured = true;
    } catch {
        fcmConfigured = false;
    }
}

export const isWebPushConfigured = () => vapidConfigured;
export const isFcmConfigured = () => fcmConfigured;

export const sendPushToUsers = async (
    userIds: string[],
    payload: {
        title: string;
        body: string;
        url?: string;
        tag?: string;
        type?: "message" | "call" | "call-ended";
        callerName?: string;
        callType?: "video" | "audio";
    }
) => {
    if ((!vapidConfigured && !fcmConfigured) || userIds.length === 0) return;

    try {
        const users = await User.find({
            _id: { $in: userIds },
            $or: [
                { "pushSubscriptions.0": { $exists: true } },
                { "fcmTokens.0": { $exists: true } },
            ],
        })
            .select("_id pushSubscriptions fcmTokens")
            .lean();

        const serialized = JSON.stringify({
            title: payload.title,
            body: payload.body,
            url: payload.url || "/chat",
            tag: payload.tag || "oikko-msg",
            icon: "/icons/icon-192.png",
            badge: "/icons/icon-192.png",
            renotify: true,
            vibrate: [180, 90, 180],
        });

        await Promise.all(
            users.map(async (u) => {
                // 1. Browser / PWA Web Push (VAPID) — skip silent call-ended cancel signals
                if (vapidConfigured && payload.type !== "call-ended") {
                    const subs =
                        (u.pushSubscriptions as {
                            endpoint: string;
                            keys: { p256dh: string; auth: string };
                        }[]) || [];
                    const expiredEndpoints: string[] = [];

                    await Promise.all(
                        subs.map(async (sub) => {
                            try {
                                await webpush.sendNotification(sub, serialized);
                            } catch (err: unknown) {
                                const pushErr = err as { statusCode?: number };
                                if (pushErr?.statusCode === 404 || pushErr?.statusCode === 410) {
                                    expiredEndpoints.push(sub.endpoint);
                                }
                            }
                        })
                    );

                    if (expiredEndpoints.length > 0) {
                        await User.findByIdAndUpdate(u._id, {
                            $pull: { pushSubscriptions: { endpoint: { $in: expiredEndpoints } } },
                        });
                    }
                }

                // 2. Native Capacitor Android / iOS Push (Firebase FCM)
                if (fcmConfigured) {
                    const tokens = (u.fcmTokens as string[]) || [];
                    if (tokens.length > 0) {
                        try {
                            const isSilentDataOnly =
                                payload.type === "call" || payload.type === "call-ended";
                            const fcmRes = await getMessaging().sendEachForMulticast({
                                tokens,
                                // For incoming calls & call-ended cancel signals, omit top-level `notification`
                                // so Android wakes OikkoMessagingService even when app is killed/locked!
                                ...(isSilentDataOnly
                                    ? {}
                                    : {
                                          notification: {
                                              title: payload.title,
                                              body: payload.body,
                                          },
                                      }),
                                data: {
                                    type: payload.type || "message",
                                    title: payload.title,
                                    body: payload.body,
                                    callerName: payload.callerName || "",
                                    callType: payload.callType || "video",
                                    url: payload.url || "/chat",
                                    tag: payload.tag || "oikko-msg",
                                },
                                android: {
                                    priority: "high",
                                    ...(isSilentDataOnly
                                        ? { ttl: 45 * 1000 }
                                        : {
                                              notification: {
                                                  sound: "default",
                                                  channelId: "oikko_messages",
                                                  tag: payload.tag || "oikko-msg",
                                              },
                                          }),
                                },
                                ...(payload.type === "call-ended"
                                    ? {}
                                    : {
                                          apns: {
                                              payload: {
                                                  aps: {
                                                      alert: {
                                                          title: payload.title,
                                                          body: payload.body,
                                                      },
                                                      sound: "default",
                                                      badge: 1,
                                                  },
                                              },
                                          },
                                      }),
                            });

                            const invalidTokens: string[] = [];
                            fcmRes.responses.forEach((resp, idx) => {
                                if (!resp.success) {
                                    const code = resp.error?.code;
                                    if (
                                        code === "messaging/registration-token-not-registered" ||
                                        code === "messaging/invalid-registration-token"
                                    ) {
                                        invalidTokens.push(tokens[idx]);
                                    }
                                }
                            });

                            if (invalidTokens.length > 0) {
                                await User.findByIdAndUpdate(u._id, {
                                    $pull: { fcmTokens: { $in: invalidTokens } },
                                });
                            }
                        } catch {
                            // Non-blocking FCM delivery
                        }
                    }
                }
            })
        );
    } catch {
        // Non-blocking push delivery
    }
};
