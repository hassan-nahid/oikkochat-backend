import { CloudinaryStorage } from "multer-storage-cloudinary";
import { cloudinaryUpload } from "./cloudinary.config";
import multer from "multer";

const ALLOWED_MIME_PREFIXES = ["image/", "video/", "audio/"];
const ALLOWED_EXACT_MIMES = new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
    "application/x-zip-compressed",
    "text/plain",
    "application/octet-stream", // Encrypted E2EE binary blobs
]);

const storage = new CloudinaryStorage({
    cloudinary: cloudinaryUpload,
    params: async (_req, file) => {
        const sanitizedBase = file.originalname
            .toLowerCase()
            .replace(/\.[^/.]+$/, "")
            .replace(/\s+/g, "-")
            .replace(/[^a-z0-9-]/g, "")
            .slice(0, 40);

        const uniqueFileName = `${Math.random().toString(36).substring(2, 10)}-${Date.now()}-${sanitizedBase || "file"}`;

        return {
            folder: "realtime-chat",
            resource_type: "auto",
            public_id: uniqueFileName,
        };
    },
});

export const multerUpload = multer({
    storage,
    limits: {
        fileSize: 25 * 1024 * 1024, // 25MB max
    },
    fileFilter: (_req, file, cb) => {
        const isAllowed =
            ALLOWED_MIME_PREFIXES.some((prefix) => file.mimetype.startsWith(prefix)) ||
            ALLOWED_EXACT_MIMES.has(file.mimetype);

        if (!isAllowed) {
            cb(new Error(`Unsupported file type: ${file.mimetype}`));
            return;
        }
        cb(null, true);
    },
});
