import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import { Prisma, Role } from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";
import { generateToken } from "../utils/jwt";
import { sanitizeNullableText, sanitizeText } from "../utils/sanitize";

type UserRoleLike = {
  role: Role;
};

type UserAccessLike = {
  id?: number;
  role: Role;
  activeRole?: Role;
  roles?: UserRoleLike[];
  store?: unknown | null;
};

const isValidEmail = (email: string) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const isValidRole = (role: unknown): role is Role => {
  return typeof role === "string" && Object.values(Role).includes(role as Role);
};

const parseRole = (value: unknown, fieldName = "Role"): Role => {
  const cleanRole = String(value || "")
    .trim()
    .toUpperCase();

  if (!isValidRole(cleanRole)) {
    throw new AppError(`${fieldName} tidak valid.`, 400);
  }

  return cleanRole;
};

const uniqueRoles = (roles: Role[]) => {
  return Array.from(new Set(roles));
};

const userHasStore = (user: UserAccessLike) => {
  return Boolean(user.store);
};

/**
 * Konsep role project:
 * - USER = mode buyer/default login.
 * - SELLER = akses tambahan kalau user punya toko.
 * - DRIVER/ADMIN = akses khusus sesuai data akun.
 *
 * Jadi user yang punya toko tidak harus default login sebagai SELLER.
 * Dia tetap bisa login sebagai USER, lalu klik "Masuk Toko Anda"
 * untuk switch activeRole ke SELLER.
 */
const getOwnedRoles = (user: UserAccessLike) => {
  const collectedRoles: Role[] = [];

  if (user.role) {
    collectedRoles.push(user.role);
  }

  if (Array.isArray(user.roles)) {
    collectedRoles.push(...user.roles.map((item) => item.role));
  }

  /**
   * Semua akun non-admin tetap punya akses buyer/USER.
   * Ini menjaga alur: logout lalu login ulang tetap masuk mode USER.
   */
  if (user.role !== Role.ADMIN && !collectedRoles.includes(Role.USER)) {
    collectedRoles.push(Role.USER);
  }

  /**
   * Kalau user punya toko, dia otomatis punya akses SELLER.
   * Tidak harus menjadikan SELLER sebagai default login.
   */
  if (userHasStore(user) && !collectedRoles.includes(Role.SELLER)) {
    collectedRoles.push(Role.SELLER);
  }

  return uniqueRoles(collectedRoles);
};

const getDefaultLoginActiveRole = (user: UserAccessLike) => {
  const ownedRoles = getOwnedRoles(user);

  /**
   * Sesuai request:
   * walaupun user punya toko / role SELLER,
   * saat login ulang tetap masuk sebagai USER.
   */
  if (ownedRoles.includes(Role.USER)) {
    return Role.USER;
  }

  if (ownedRoles.includes(user.role)) {
    return user.role;
  }

  return ownedRoles[0];
};

const resolveActiveRole = (
  user: UserAccessLike,
  requestedActiveRole?: Role | null,
) => {
  const ownedRoles = getOwnedRoles(user);

  if (requestedActiveRole) {
    if (!ownedRoles.includes(requestedActiveRole)) {
      throw new AppError(
        "Role yang dipilih tidak termasuk role yang kamu miliki.",
        403,
      );
    }

    return requestedActiveRole;
  }

  if (user.activeRole && ownedRoles.includes(user.activeRole)) {
    return user.activeRole;
  }

  return getDefaultLoginActiveRole(user);
};

const ensureUserRole = async (
  tx: Prisma.TransactionClient,
  userId: number,
  role: Role,
) => {
  const existingRole = await tx.userRole.findFirst({
    where: {
      userId,
      role,
    },
    select: {
      id: true,
    },
  });

  if (!existingRole) {
    await tx.userRole.create({
      data: {
        userId,
        role,
      },
    });
  }
};

const ensureBuyerResources = async (
  tx: Prisma.TransactionClient,
  userId: number,
) => {
  const existingWallet = await tx.wallet.findUnique({
    where: {
      userId,
    },
    select: {
      id: true,
    },
  });

  if (!existingWallet) {
    await tx.wallet.create({
      data: {
        userId,
        balance: 0,
      },
    });
  }

  const existingCart = await tx.cart.findUnique({
    where: {
      userId,
    },
    select: {
      id: true,
    },
  });

  if (!existingCart) {
    await tx.cart.create({
      data: {
        userId,
      },
    });
  }
};

const getSafeUserSelect: Prisma.UserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  activeRole: true,
  phone: true,
  address: true,
  createdAt: true,
  updatedAt: true,
  roles: {
    select: {
      role: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  },
  wallet: {
    select: {
      id: true,
      balance: true,
      createdAt: true,
      updatedAt: true,
    },
  },
  store: {
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  },
  addresses: {
    select: {
      id: true,
      label: true,
      receiverName: true,
      receiverPhone: true,
      fullAddress: true,
      city: true,
      province: true,
      postalCode: true,
      isDefault: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: [
      {
        isDefault: "desc",
      },
      {
        createdAt: "desc",
      },
    ],
  },
  cart: {
    select: {
      id: true,
      createdAt: true,
      updatedAt: true,
    },
  },
};

const getSafeUserById = async (userId: number) => {
  return prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: getSafeUserSelect,
  });
};

const formatUserResponse = (user: any) => {
  const ownedRoles = getOwnedRoles(user);

  const activeRole =
    user.activeRole && ownedRoles.includes(user.activeRole)
      ? user.activeRole
      : getDefaultLoginActiveRole(user);

  const walletBalance = user.wallet ? Number(user.wallet.balance) : 0;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    activeRole,
    roles: ownedRoles,
    phone: user.phone,
    address: user.address,
    wallet: user.wallet
      ? {
          ...user.wallet,
          balance: walletBalance,
        }
      : null,
    addresses: user.addresses || [],
    store: user.store || null,
    hasStore: Boolean(user.store),
    canAccessSeller: ownedRoles.includes(Role.SELLER),
    cart: user.cart || null,
    financialSummary: {
      walletBalance,
      sellerIncome: 0,
      driverEarnings: 0,
    },
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

const createAuthToken = (user: any, activeRole?: Role) => {
  const ownedRoles = getOwnedRoles(user);
  const selectedActiveRole = activeRole || resolveActiveRole(user);

  return generateToken({
    id: user.id,
    email: user.email,
    role: user.role,
    activeRole: selectedActiveRole,
    roles: ownedRoles,
  });
};

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { name, email, password, phone, address } = req.body;

    const cleanName = sanitizeText(name, {
      maxLength: 100,
      trim: true,
      allowNewLines: false,
    });

    const cleanEmail = String(email || "")
      .trim()
      .toLowerCase();

    const cleanPhone = sanitizeNullableText(phone, {
      maxLength: 30,
      trim: true,
      allowNewLines: false,
    });

    const cleanAddress = sanitizeNullableText(address, {
      maxLength: 500,
      trim: true,
      allowNewLines: true,
    });

    if (!cleanName) {
      throw new AppError("Nama wajib diisi.", 400);
    }

    if (!cleanEmail) {
      throw new AppError("Email wajib diisi.", 400);
    }

    if (!isValidEmail(cleanEmail)) {
      throw new AppError("Format email tidak valid.", 400);
    }

    if (!password) {
      throw new AppError("Password wajib diisi.", 400);
    }

    if (String(password).length < 6) {
      throw new AppError("Password minimal 6 karakter.", 400);
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        email: cleanEmail,
      },
      select: {
        id: true,
      },
    });

    if (existingUser) {
      throw new AppError("Email sudah digunakan.", 409);
    }

    const passwordHash = await bcrypt.hash(String(password), 10);

    /**
     * Register publik selalu USER.
     * Tidak menerima role SELLER/DRIVER/ADMIN dari request publik.
     */
    const createdUser = await prisma.user.create({
      data: {
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        role: Role.USER,
        activeRole: Role.USER,
        phone: cleanPhone,
        address: cleanAddress,
        roles: {
          create: [
            {
              role: Role.USER,
            },
          ],
        },
        wallet: {
          create: {
            balance: 0,
          },
        },
        cart: {
          create: {},
        },
      },
      select: getSafeUserSelect,
    });

    const token = createAuthToken(createdUser, Role.USER);

    return res.status(201).json({
      success: true,
      message: "Register berhasil.",
      data: {
        token,
        requiresRoleSelection: false,
        user: formatUserResponse(createdUser),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { email, password, activeRole } = req.body;

    const cleanEmail = String(email || "")
      .trim()
      .toLowerCase();

    if (!cleanEmail) {
      throw new AppError("Email wajib diisi.", 400);
    }

    if (!password) {
      throw new AppError("Password wajib diisi.", 400);
    }

    const userWithPassword = await prisma.user.findUnique({
      where: {
        email: cleanEmail,
      },
      include: {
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

    if (!userWithPassword) {
      throw new AppError("Email atau password salah.", 401);
    }

    const isPasswordValid = await bcrypt.compare(
      String(password),
      userWithPassword.passwordHash,
    );

    if (!isPasswordValid) {
      throw new AppError("Email atau password salah.", 401);
    }

    const requestedActiveRole = activeRole
      ? parseRole(activeRole, "Active role")
      : null;

    /**
     * Sesuai flow:
     * - Kalau login biasa tanpa activeRole, selalu masuk sebagai USER jika punya akses USER.
     * - Kalau frontend eksplisit minta SELLER, baru validasi akses SELLER.
     */
    const selectedActiveRole = requestedActiveRole
      ? resolveActiveRole(userWithPassword, requestedActiveRole)
      : getDefaultLoginActiveRole(userWithPassword);

    const updatedUser = await prisma.user.update({
      where: {
        id: userWithPassword.id,
      },
      data: {
        activeRole: selectedActiveRole,
      },
      select: getSafeUserSelect,
    });

    const token = createAuthToken(updatedUser, selectedActiveRole);

    return res.status(200).json({
      success: true,
      message: "Login berhasil.",
      data: {
        requiresRoleSelection: false,
        token,
        user: formatUserResponse(updatedUser),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const selectActiveRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) {
      throw new AppError("Silakan login terlebih dahulu.", 401);
    }

    const selectedRole = parseRole(req.body.activeRole, "Active role");

    const user = await prisma.user.findUnique({
      where: {
        id: req.user.id,
      },
      select: getSafeUserSelect,
    });

    if (!user) {
      throw new AppError("User tidak ditemukan.", 404);
    }

    const ownedRoles = getOwnedRoles(user);

    if (!ownedRoles.includes(selectedRole)) {
      throw new AppError(
        selectedRole === Role.SELLER
          ? "Kamu belum memiliki toko. Buat toko terlebih dahulu untuk masuk sebagai seller."
          : "Role yang dipilih tidak termasuk role yang kamu miliki.",
        403,
      );
    }

    /**
     * Kalau masuk SELLER karena punya toko, pastikan role SELLER
     * juga tersimpan di tabel userRole supaya frontend/profile konsisten.
     */
    const updatedUser = await prisma.$transaction(async (tx) => {
      if (selectedRole === Role.SELLER) {
        if (!user.store) {
          throw new AppError(
            "Kamu belum memiliki toko. Buat toko terlebih dahulu untuk masuk sebagai seller.",
            403,
          );
        }

        await ensureUserRole(tx, user.id, Role.SELLER);
      }

      if (selectedRole === Role.USER) {
        await ensureUserRole(tx, user.id, Role.USER);
        await ensureBuyerResources(tx, user.id);
      }

      return tx.user.update({
        where: {
          id: user.id,
        },
        data: {
          activeRole: selectedRole,
        },
        select: getSafeUserSelect,
      });
    });

    const token = createAuthToken(updatedUser, selectedRole);

    return res.status(200).json({
      success: true,
      message: "Active role berhasil dipilih.",
      data: {
        token,
        user: formatUserResponse(updatedUser),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const addMyRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) {
      throw new AppError("Silakan login terlebih dahulu.", 401);
    }

    const selectedRole = parseRole(req.body.role);

    if (selectedRole === Role.ADMIN) {
      throw new AppError("Role ADMIN tidak bisa ditambahkan sendiri.", 403);
    }

    if (req.user.roles.includes(Role.ADMIN)) {
      throw new AppError(
        "Akun ADMIN tidak menggunakan fitur tambah role non-admin.",
        403,
      );
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      const currentUser = await tx.user.findUnique({
        where: {
          id: req.user!.id,
        },
        include: {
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

      if (!currentUser) {
        throw new AppError("User tidak ditemukan.", 404);
      }

      if (selectedRole === Role.SELLER && !currentUser.store) {
        throw new AppError(
          "Kamu belum memiliki toko. Buat toko terlebih dahulu untuk mendapatkan akses seller.",
          403,
        );
      }

      await ensureUserRole(tx, currentUser.id, selectedRole);

      if (selectedRole === Role.USER) {
        await ensureBuyerResources(tx, currentUser.id);
      }

      return tx.user.findUnique({
        where: {
          id: currentUser.id,
        },
        select: getSafeUserSelect,
      });
    });

    if (!updatedUser) {
      throw new AppError("User tidak ditemukan.", 404);
    }

    const token = createAuthToken(updatedUser, updatedUser.activeRole);

    return res.status(200).json({
      success: true,
      message: "Role berhasil ditambahkan ke akun.",
      data: {
        token,
        user: formatUserResponse(updatedUser),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getProfile = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) {
      throw new AppError("Silakan login terlebih dahulu.", 401);
    }

    const user = await getSafeUserById(req.user.id);

    if (!user) {
      throw new AppError("User tidak ditemukan.", 404);
    }

    return res.status(200).json({
      success: true,
      message: "Profile berhasil diambil.",
      data: formatUserResponse(user),
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) {
      throw new AppError("Silakan login terlebih dahulu.", 401);
    }

    const { name, phone, address } = req.body;

    const updateData: {
      name?: string;
      phone?: string | null;
      address?: string | null;
    } = {};

    if (name !== undefined) {
      const cleanName = sanitizeText(name, {
        maxLength: 100,
        trim: true,
        allowNewLines: false,
      });

      if (!cleanName) {
        throw new AppError("Nama tidak boleh kosong.", 400);
      }

      updateData.name = cleanName;
    }

    if (phone !== undefined) {
      updateData.phone = sanitizeNullableText(phone, {
        maxLength: 30,
        trim: true,
        allowNewLines: false,
      });
    }

    if (address !== undefined) {
      updateData.address = sanitizeNullableText(address, {
        maxLength: 500,
        trim: true,
        allowNewLines: true,
      });
    }

    const updatedUser = await prisma.user.update({
      where: {
        id: req.user.id,
      },
      data: updateData,
      select: getSafeUserSelect,
    });

    return res.status(200).json({
      success: true,
      message: "Profile berhasil diperbarui.",
      data: formatUserResponse(updatedUser),
    });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    if (!req.user) {
      throw new AppError("Silakan login terlebih dahulu.", 401);
    }

    const { oldPassword, currentPassword, newPassword, confirmPassword } =
      req.body;

    const cleanOldPassword = oldPassword || currentPassword;

    if (!cleanOldPassword) {
      throw new AppError("Password lama wajib diisi.", 400);
    }

    if (!newPassword) {
      throw new AppError("Password baru wajib diisi.", 400);
    }

    if (String(newPassword).length < 6) {
      throw new AppError("Password baru minimal 6 karakter.", 400);
    }

    if (
      confirmPassword !== undefined &&
      confirmPassword !== null &&
      String(confirmPassword) !== String(newPassword)
    ) {
      throw new AppError("Konfirmasi password tidak sama.", 400);
    }

    const user = await prisma.user.findUnique({
      where: {
        id: req.user.id,
      },
    });

    if (!user) {
      throw new AppError("User tidak ditemukan.", 404);
    }

    const isOldPasswordValid = await bcrypt.compare(
      String(cleanOldPassword),
      user.passwordHash,
    );

    if (!isOldPasswordValid) {
      throw new AppError("Password lama salah.", 401);
    }

    const newPasswordHash = await bcrypt.hash(String(newPassword), 10);

    await prisma.user.update({
      where: {
        id: req.user.id,
      },
      data: {
        passwordHash: newPasswordHash,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Password berhasil diubah.",
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (_req: Request, res: Response) => {
  return res.status(200).json({
    success: true,
    message:
      "Logout berhasil. Silakan hapus token dari localStorage/sessionStorage di frontend.",
  });
};
