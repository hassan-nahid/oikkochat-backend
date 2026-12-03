/* eslint-disable no-console */
import { createServer, Server } from "http";
import mongoose from "mongoose";
import app from "./app";
import { envVars } from "./app/config/env";
import { connectRedis } from "./app/config/redis.config";
import { initializeSocket } from "./app/socket/socket";

let server: Server;

const startServer = async () => {
    try {
        await mongoose.connect(envVars.DB_URL);
        console.log("MongoDB connected successfully");

        if (envVars.REDIS_HOST) {
            try {
                await connectRedis();
                console.log("Redis connected successfully");
            } catch (redisErr) {
                console.warn("Redis connection skipped (optional in dev):", (redisErr as Error).message);
            }
        }

        const httpServer = createServer(app);
        initializeSocket(httpServer);
        console.log("Socket.IO initialized");

        server = httpServer.listen(envVars.PORT, () => {
            console.log(`Server is running on port ${envVars.PORT}`);
        });
    } catch (error) {
        console.error("Error starting server:", error);
    }
};

startServer();

process.on("SIGTERM", () => {
    console.log("SIGTERM signal received. Server shutting down...");
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    }
    process.exit(1);
});

process.on("SIGINT", () => {
    console.log("SIGINT signal received. Server shutting down...");
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    }
    process.exit(1);
});

process.on("unhandledRejection", (error) => {
    console.log("Unhandled Rejection Detected. Server shutting down...", error);
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    }
    process.exit(1);
});

process.on("uncaughtException", (error) => {
    console.log("Uncaught Exception Detected. Server shutting down...", error);
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    }
    process.exit(1);
});
