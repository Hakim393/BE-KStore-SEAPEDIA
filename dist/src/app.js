"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const routes_1 = __importDefault(require("./routes"));
const swagger_1 = __importDefault(require("./config/swagger"));
const error_middleware_1 = require("./middleware/error.middleware");
const app = (0, express_1.default)();
const isProduction = process.env.NODE_ENV === "production";
const normalizeOrigin = (origin) => {
    return origin.trim().replace(/\/+$/, "");
};
const parseOriginsFromEnv = (value) => {
    if (!value)
        return [];
    return value
        .split(",")
        .map((origin) => normalizeOrigin(origin))
        .filter(Boolean);
};
const defaultAllowedOrigins = [
    /**
     * Backend / Swagger local
     */
    "http://localhost:5000",
    "http://127.0.0.1:5000",
    /**
     * Frontend local Vite / React / Next
     */
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:5175",
    "http://127.0.0.1:3000",
    /**
     * Frontend production SEAPEDIA
     */
    "https://frontend-seapedia.vercel.app",
].map(normalizeOrigin);
const envAllowedOrigins = parseOriginsFromEnv(process.env.ALLOWED_ORIGINS);
const clientOrigins = parseOriginsFromEnv(process.env.CLIENT_URL);
const allowedOrigins = Array.from(new Set([...defaultAllowedOrigins, ...envAllowedOrigins, ...clientOrigins]));
const isLocalDevelopmentOrigin = (origin) => {
    return (origin.startsWith("http://localhost:") ||
        origin.startsWith("http://127.0.0.1:"));
};
const corsOptions = {
    origin: (origin, callback) => {
        /**
         * Request dari Postman, curl, Swagger internal, mobile app,
         * atau server-to-server biasanya tidak punya Origin.
         */
        if (!origin) {
            return callback(null, true);
        }
        const cleanOrigin = normalizeOrigin(origin);
        /**
         * Saat development, izinkan semua localhost/127.0.0.1
         * supaya Vite yang port-nya berubah tetap bisa akses backend.
         */
        if (!isProduction && isLocalDevelopmentOrigin(cleanOrigin)) {
            return callback(null, true);
        }
        if (allowedOrigins.includes(cleanOrigin)) {
            return callback(null, true);
        }
        console.log("Blocked CORS origin:", cleanOrigin);
        console.log("Allowed origins:", allowedOrigins);
        return callback(new Error("Origin tidak diizinkan oleh CORS."));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204,
};
/**
 * Security headers.
 *
 * contentSecurityPolicy dimatikan agar Swagger UI tidak bentrok.
 * Untuk API backend ini masih aman karena frontend berada di app terpisah.
 */
app.use((0, helmet_1.default)({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
}));
/**
 * Request logger.
 */
app.use((0, morgan_1.default)(isProduction ? "combined" : "dev"));
/**
 * CORS harus dipasang sebelum routes.
 */
app.use((0, cors_1.default)(corsOptions));
app.options("*", (0, cors_1.default)(corsOptions));
/**
 * Body parser.
 */
app.use(express_1.default.json({ limit: "10mb" }));
app.use(express_1.default.urlencoded({ extended: true, limit: "10mb" }));
/**
 * Swagger documentation.
 */
app.use("/api-docs", swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_1.default));
app.get("/api-docs.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    return res.status(200).send(swagger_1.default);
});
/**
 * Root health check.
 */
app.get("/", (_req, res) => {
    return res.status(200).json({
        success: true,
        message: "SEAPEDIA Backend API is running.",
        docs: "/api-docs",
        api: "/api",
        environment: process.env.NODE_ENV || "development",
    });
});
/**
 * API health check.
 */
app.get("/api/health", (_req, res) => {
    return res.status(200).json({
        success: true,
        message: "SEAPEDIA API health check OK.",
        timestamp: new Date().toISOString(),
    });
});
/**
 * Main API routes.
 */
app.use("/api", routes_1.default);
/**
 * 404 handler.
 */
app.use(error_middleware_1.notFoundMiddleware);
/**
 * Global error handler.
 */
app.use(error_middleware_1.errorMiddleware);
exports.default = app;
