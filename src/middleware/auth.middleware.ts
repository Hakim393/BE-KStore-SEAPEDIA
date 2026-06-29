import type { NextFunction, Request, Response } from "express";
import { Role } from "@prisma/client";
import prisma from "../config/prisma";
import { extractTokenFromHeader, verifyToken } from "../utils/jwt";

type UserRoleLike = {
  role: Role;
};

type MiddlewareUserLike = {
  role: Role;
  activeRole: Role | null;
  roles: UserRoleLike[];
  store?: {
    id: number;
  } | null;
};

const uniqueRoles = (roles: Role[]) => {
  return Array.from(new Set(roles));
};

const isValidRole = (role: unknown): role is Role => {
  return typeof role === "string" && Object.values(Role).includes(role as Role);
};

const userHasStore = (user: MiddlewareUserLike) => {
  return Boolean(user.store);
};

/**
 * Konsep role SEAPEDIA:
 * - USER = mode buyer/default login.
 * - SELLER = akses toko, aktif hanya saat user klik "Masuk Toko Anda".
 * - Kalau user punya toko, berarti dia punya akses SELLER.
 * - Tapi activeRole tetap menentukan mode yang sedang dipakai.
 */
const resolveUserRoles = (user: MiddlewareUserLike) => {
  const roleFromRelation = user.roles.map((item) => item.role);

  const collectedRoles: Role[] = [user.role, ...roleFromRelation];

  /**
   * Semua akun non-admin tetap punya akses USER/buyer.
   * Jadi walaupun role utama di database pernah berubah jadi SELLER,
   * login default tetap bisa diarahkan sebagai USER.
   */
  if (user.role !== Role.ADMIN && !collectedRoles.includes(Role.USER)) {
    collectedRoles.push(Role.USER);
  }

  /**
   * Kalau user punya toko, dia otomatis boleh punya akses SELLER.
   * Ini penting supaya:
   * - user daftar tetap USER
   * - buat toko
   * - klik "Masuk Toko Anda"
   * - activeRole bisa diganti ke SELLER
   */
  if (userHasStore(user) && !collectedRoles.includes(Role.SELLER)) {
    collectedRoles.push(Role.SELLER);
  }

  return uniqueRoles(collectedRoles);
};

const resolveActiveRole = (
  tokenActiveRole: unknown,
  userActiveRole: Role | null,
  userMainRole: Role,
  ownedRoles: Role[],
) => {
  /**
   * Prioritas 1:
   * Pakai activeRole dari token kalau valid.
   *
   * Contoh:
   * - Login default token activeRole USER
   * - Klik "Masuk Toko Anda" token baru activeRole SELLER
   */
  if (isValidRole(tokenActiveRole) && ownedRoles.includes(tokenActiveRole)) {
    return tokenActiveRole;
  }

  /**
   * Prioritas 2:
   * Kalau token lama/tidak cocok, fallback ke activeRole database.
   */
  if (userActiveRole && ownedRoles.includes(userActiveRole)) {
    return userActiveRole;
  }

  /**
   * Prioritas 3:
   * Fallback ke role utama lama.
   */
  if (ownedRoles.includes(userMainRole)) {
    return userMainRole;
  }

  /**
   * Prioritas terakhir:
   * Pakai role pertama yang user punya.
   */
  return ownedRoles[0];
};

const attachUserToRequest = async (
  req: Request,
  token: string,
): Promise<boolean> => {
  const decoded = verifyToken(token);

  const user = await prisma.user.findUnique({
    where: {
      id: decoded.id,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      activeRole: true,
      roles: {
        select: {
          role: true,
        },
      },
      store: {
        select: {
          id: true,
        },
      },
    },
  });

  if (!user) {
    return false;
  }

  const ownedRoles = resolveUserRoles(user);

  if (ownedRoles.length === 0) {
    return false;
  }

  const activeRole = resolveActiveRole(
    decoded.activeRole,
    user.activeRole,
    user.role,
    ownedRoles,
  );

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    activeRole,
    roles: ownedRoles,
  };

  return true;
};

export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const token = extractTokenFromHeader(req.headers.authorization);

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Akses ditolak. Token tidak ditemukan.",
      });
    }

    const isAuthenticated = await attachUserToRequest(req, token);

    if (!isAuthenticated) {
      return res.status(401).json({
        success: false,
        message: "Akses ditolak. User tidak ditemukan atau role tidak valid.",
      });
    }

    return next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Token tidak valid atau sudah kedaluwarsa.",
    });
  }
};

export const authorizeRoles = (...allowedRoles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Akses ditolak. Silakan login terlebih dahulu.",
      });
    }

    /**
     * Authorization berdasarkan activeRole.
     *
     * Contoh:
     * - User punya roles ["USER", "SELLER"]
     * - Tapi activeRole masih USER
     * - Maka endpoint SELLER tetap ditolak.
     *
     * User harus klik "Masuk Toko Anda" dulu,
     * lalu backend /auth/active-role akan memberi token activeRole SELLER.
     */
    if (!allowedRoles.includes(req.user.activeRole)) {
      return res.status(403).json({
        success: false,
        message: "Akses ditolak. Active role kamu tidak memiliki izin.",
        data: {
          activeRole: req.user.activeRole,
          allowedRoles,
          ownedRoles: req.user.roles,
        },
      });
    }

    return next();
  };
};

export const optionalAuthMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  try {
    const token = extractTokenFromHeader(req.headers.authorization);

    if (!token) {
      return next();
    }

    await attachUserToRequest(req, token);

    return next();
  } catch {
    return next();
  }
};
