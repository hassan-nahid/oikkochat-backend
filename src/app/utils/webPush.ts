import webpush from "web-push";
import { envVars } from "../config/env";
import { User } from "../modules/user/user.model";

let vapidConfigured = false;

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

export const isWebPushConfigured = () => vapidConfigured;

export const sendPushToUsers = async (
    userIds: string[],
    payload: { title: string; body: string; url?: string; tag?: string }
) => {
    if (!vapidConfigured || userIds.length === 0) return;

    try {
        const users = await User.find({
            _id: { $in: userIds },
            "pushSubscriptions.0": { $exists: true },
        })
            .select("_id pushSubscriptions")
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
                const subs = (u as any).pushSubscriptions || [];
                const expiredEndpoints: string[] = [];

                await Promise.all(
                    subs.map(async (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => {
                        try {
                            await webpush.sendNotification(sub, serialized);
                        } catch (err: any) {
                            if (err?.statusCode === 404 || err?.statusCode === 410) {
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
            })
        );
    } catch {
        // Non-blocking push delivery
    }
};
