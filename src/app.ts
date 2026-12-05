import express, { type Request, type Response } from "express";
import compression from "compression";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import passport from "passport";
import expressSession from "express-session";
import "./app/config/passport";
import { envVars } from "./app/config/env";
import { router } from "./app/routes";
import { globalErrorHandler } from "./app/middlewares/globalErrorHandler";
import notFound from "./app/middlewares/notFound";
import { logHttpRequests } from "./app/middlewares/requestLogger";
import { apiRateLimiter, sanitizeInput } from "./app/middlewares/security";

const app = express();
const isProduction = envVars.NODE_ENV === "production";

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(helmet());
app.use(compression());
app.use(logHttpRequests);
app.use(apiRateLimiter);

app.use(expressSession({
    secret: envVars.EXPRESS_SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        maxAge: 24 * 60 * 60 * 1000,
    },
}));

// Payload limits for chat & media uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(sanitizeInput);

// CORS configuration (supports production web origin + Capacitor Android/iOS WebView origins)
const CAPACITOR_ORIGINS = new Set([
    "capacitor://localhost",
    "ionic://localhost",
    "https://localhost",
    "http://localhost",
]);

const corsOptions: cors.CorsOptions = {
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        if (!isProduction) return callback(null, true);
        if (origin === envVars.FRONTEND_URL || CAPACITOR_ORIGINS.has(origin)) {
            return callback(null, true);
        }
        callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
};

app.use(cors(corsOptions));
app.use(cookieParser());
app.use(passport.initialize());
app.use(passport.session());

app.use("/api/v1", router);

app.get("/api/v1/health", (_req: Request, res: Response) => {
    res.status(200).json({
        success: true,
        status: "ok",
        timestamp: new Date().toISOString(),
    });
});

app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
        message: "Server is running",
    });
});

app.use(notFound);
app.use(globalErrorHandler);

export default app;
