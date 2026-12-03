import { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";

export const apiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests from this IP, please try again later.",
    },
});

export const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many authentication attempts, please try again after 15 minutes.",
    },
});

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const sanitizeObject = (value: unknown): unknown => {
    if (Array.isArray(value)) {
        return value.map((item) => sanitizeObject(item));
    }

    if (value && typeof value === "object") {
        const sanitized: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            if (DANGEROUS_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
                continue;
            }
            sanitized[key] = sanitizeObject(val);
        }
        return sanitized;
    }

    return value;
};

export const sanitizeInput = (req: Request, _res: Response, next: NextFunction) => {
    if (req.body && typeof req.body === "object") {
        req.body = sanitizeObject(req.body);
    }

    if (req.params && typeof req.params === "object") {
        const sanitizedParams = sanitizeObject(req.params) as Record<string, string>;
        for (const key of Object.keys(req.params)) {
            if (!(key in sanitizedParams)) {
                delete req.params[key];
            } else {
                req.params[key] = sanitizedParams[key];
            }
        }
    }

    next();
};
