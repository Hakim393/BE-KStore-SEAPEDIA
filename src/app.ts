import "dotenv/config";

import express from "express";
import cors, { type CorsOptions } from "cors";
import helmet from "helmet";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";

import routes from "./routes";
import swaggerSpec from "./config/swagger";
import {
  errorMiddleware,
  notFoundMiddleware,
} from "./middleware/error.middleware";

const app = express();

const isProduction = process.env.NODE_ENV === "production";

const normalizeOrigin = (origin: string) => {
  return origin.trim().replace(/\/+$/, "");
};

const parseOriginsFromEnv = (value?: string) => {
  if (!value) return [];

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

const allowedOrigins = Array.from(
  new Set([...defaultAllowedOrigins, ...envAllowedOrigins, ...clientOrigins]),
);

const isLocalDevelopmentOrigin = (origin: string) => {
  return (
    origin.startsWith("http://localhost:") ||
    origin.startsWith("http://127.0.0.1:")
  );
};

const corsOptions: CorsOptions = {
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
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  }),
);

/**
 * Request logger.
 */
app.use(morgan(isProduction ? "combined" : "dev"));

/**
 * CORS harus dipasang sebelum routes.
 */
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));

/**
 * Body parser.
 */
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

/**
 * Swagger documentation.
 */
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.get("/api-docs.json", (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  return res.status(200).send(swaggerSpec);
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
app.use("/api", routes);

/**
 * 404 handler.
 */
app.use(notFoundMiddleware);

/**
 * Global error handler.
 */
app.use(errorMiddleware);

export default app;
