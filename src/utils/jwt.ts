import "dotenv/config";
import jwt, {
  type JwtPayload,
  type Secret,
  type SignOptions,
} from "jsonwebtoken";
import { Role } from "@prisma/client";

export type TokenPayload = {
  id: number;
  email: string;

  /**
   * role utama user.
   * Di project ini USER merepresentasikan Buyer/Pembeli.
   */
  role: Role;

  /**
   * role yang sedang aktif dipakai dalam session/token.
   * Authorization nantinya memakai activeRole.
   */
  activeRole?: Role;

  /**
   * daftar semua role yang dimiliki user.
   * contoh: ["USER", "SELLER", "DRIVER"]
   */
  roles?: Role[];
};

export type DecodedToken = JwtPayload & {
  id: number;
  email: string;
  role: Role;
  activeRole: Role;
  roles: Role[];
};

const getJwtSecret = (): Secret => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET belum diisi di file .env");
  }

  return secret;
};

const getJwtExpiresIn = (): SignOptions["expiresIn"] => {
  return (process.env.JWT_EXPIRES_IN || "7d") as SignOptions["expiresIn"];
};

const isValidRole = (role: unknown): role is Role => {
  return typeof role === "string" && Object.values(Role).includes(role as Role);
};

const normalizeRoles = (role: Role, roles?: Role[]) => {
  const safeRoles = Array.isArray(roles)
    ? roles.filter((item): item is Role => isValidRole(item))
    : [];

  const mergedRoles = [role, ...safeRoles];

  return Array.from(new Set(mergedRoles));
};

export const generateToken = (payload: TokenPayload): string => {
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

  const tokenPayload: DecodedToken = {
    id: payload.id,
    email: payload.email,
    role: payload.role,
    activeRole,
    roles,
  };

  const options: SignOptions = {
    expiresIn: getJwtExpiresIn(),
  };

  return jwt.sign(tokenPayload, getJwtSecret(), options);
};

export const verifyToken = (token: string): DecodedToken => {
  const decoded = jwt.verify(token, getJwtSecret());

  if (typeof decoded === "string") {
    throw new Error("Token tidak valid.");
  }

  const rawDecoded = decoded as JwtPayload & Partial<DecodedToken>;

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

export const extractTokenFromHeader = (
  authorizationHeader?: string,
): string | null => {
  if (!authorizationHeader) {
    return null;
  }

  const [scheme, token] = authorizationHeader.trim().split(/\s+/);

  if (scheme !== "Bearer" || !token) {
    return null;
  }

  return token;
};
