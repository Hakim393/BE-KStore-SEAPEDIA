"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractTokenFromHeader = exports.verifyToken = exports.generateToken = void 0;
require("dotenv/config");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const client_1 = require("@prisma/client");
const getJwtSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error("JWT_SECRET belum diisi di file .env");
    }
    return secret;
};
const getJwtExpiresIn = () => {
    return (process.env.JWT_EXPIRES_IN || "7d");
};
const isValidRole = (role) => {
    return typeof role === "string" && Object.values(client_1.Role).includes(role);
};
const normalizeRoles = (role, roles) => {
    const safeRoles = Array.isArray(roles)
        ? roles.filter((item) => isValidRole(item))
        : [];
    const mergedRoles = [role, ...safeRoles];
    return Array.from(new Set(mergedRoles));
};
const generateToken = (payload) => {
    const roles = normalizeRoles(payload.role, payload.roles);
    const activeRole = payload.activeRole || payload.role;
    if (!isValidRole(payload.role)) {
        throw new Error("Role pada token tidak valid.");
    }
    if (!isValidRole(activeRole)) {
        throw new Error("Active role pada token tidak valid.");
    }
    if (!roles.includes(activeRole)) {
        throw new Error("Active role tidak termasuk dalam daftar role user.");
    }
    const tokenPayload = {
        id: payload.id,
        email: payload.email,
        role: payload.role,
        activeRole,
        roles,
    };
    const options = {
        expiresIn: getJwtExpiresIn(),
    };
    return jsonwebtoken_1.default.sign(tokenPayload, getJwtSecret(), options);
};
exports.generateToken = generateToken;
const verifyToken = (token) => {
    const decoded = jsonwebtoken_1.default.verify(token, getJwtSecret());
    if (typeof decoded === "string") {
        throw new Error("Token tidak valid.");
    }
    const rawDecoded = decoded;
    if (typeof rawDecoded.id !== "number") {
        throw new Error("Token tidak memiliki User ID yang valid.");
    }
    if (typeof rawDecoded.email !== "string" || !rawDecoded.email) {
        throw new Error("Token tidak memiliki email yang valid.");
    }
    if (!isValidRole(rawDecoded.role)) {
        throw new Error("Token tidak memiliki role yang valid.");
    }
    const roles = normalizeRoles(rawDecoded.role, rawDecoded.roles);
    const activeRole = isValidRole(rawDecoded.activeRole)
        ? rawDecoded.activeRole
        : rawDecoded.role;
    if (!roles.includes(activeRole)) {
        throw new Error("Active role pada token tidak valid.");
    }
    return {
        ...rawDecoded,
        id: rawDecoded.id,
        email: rawDecoded.email,
        role: rawDecoded.role,
        activeRole,
        roles,
    };
};
exports.verifyToken = verifyToken;
const extractTokenFromHeader = (authorizationHeader) => {
    if (!authorizationHeader) {
        return null;
    }
    const [scheme, token] = authorizationHeader.trim().split(/\s+/);
    if (scheme !== "Bearer" || !token) {
        return null;
    }
    return token;
};
exports.extractTokenFromHeader = extractTokenFromHeader;
