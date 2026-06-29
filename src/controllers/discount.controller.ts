import type { NextFunction, Request, Response } from "express";
import {
  DiscountSourceType,
  DiscountValueType,
  Prisma,
  Role,
} from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";
import { sanitizeNullableText, sanitizeText } from "../utils/sanitize";

const parseId = (value: unknown, fieldName = "ID") => {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(`${fieldName} tidak valid.`, 400);
  }

  return id;
};

const parsePagination = (query: Request["query"]) => {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 100);
  const skip = (page - 1) * limit;

  return {
    page,
    limit,
    skip,
  };
};

const parseBoolean = (value: unknown, defaultValue = true) => {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }

  if (typeof value === "boolean") return value;

  if (typeof value === "string") {
    const cleanValue = value.trim().toLowerCase();

    if (cleanValue === "true") return true;
    if (cleanValue === "false") return false;
  }

  throw new AppError("Nilai boolean tidak valid.", 400);
};

const normalizeDiscountCode = (value: unknown) => {
  const code = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

  if (!code) {
    throw new AppError("Kode diskon wajib diisi.", 400);
  }

  if (code.length > 100) {
    throw new AppError("Kode diskon maksimal 100 karakter.", 400);
  }

  if (!/^[A-Z0-9_-]+$/.test(code)) {
    throw new AppError(
      "Kode diskon hanya boleh berisi huruf, angka, underscore, atau strip.",
      400,
    );
  }

  return code;
};

const parseDiscountType = (value: unknown) => {
  const discountType = String(value || "")
    .trim()
    .toUpperCase();

  if (
    !Object.values(DiscountValueType).includes(
      discountType as DiscountValueType,
    )
  ) {
    throw new AppError("Tipe diskon tidak valid.", 400);
  }

  return discountType as DiscountValueType;
};

const parseDiscountSourceType = (value: unknown) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const sourceType = String(value).trim().toUpperCase();

  if (
    !Object.values(DiscountSourceType).includes(
      sourceType as DiscountSourceType,
    )
  ) {
    throw new AppError("Sumber diskon tidak valid.", 400);
  }

  return sourceType as DiscountSourceType;
};

const parsePositiveNumber = (value: unknown, fieldName: string) => {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue)) {
    throw new AppError(`${fieldName} harus berupa angka yang valid.`, 400);
  }

  if (numberValue <= 0) {
    throw new AppError(`${fieldName} harus lebih dari 0.`, 400);
  }

  return numberValue;
};

const parseNonNegativeNumber = (value: unknown, fieldName: string) => {
  const numberValue = Number(value);

  if (!Number.isFinite(numberValue)) {
    throw new AppError(`${fieldName} harus berupa angka yang valid.`, 400);
  }

  if (numberValue < 0) {
    throw new AppError(`${fieldName} tidak boleh kurang dari 0.`, 400);
  }

  return numberValue;
};

const parseOptionalPositiveNumber = (
  value: unknown,
  fieldName: string,
): number | null => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return parsePositiveNumber(value, fieldName);
};

const parseOptionalNonNegativeNumber = (
  value: unknown,
  fieldName: string,
): number | null => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return parseNonNegativeNumber(value, fieldName);
};

const parsePositiveInteger = (value: unknown, fieldName: string) => {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue)) {
    throw new AppError(`${fieldName} harus berupa angka bulat.`, 400);
  }

  if (numberValue <= 0) {
    throw new AppError(`${fieldName} harus lebih dari 0.`, 400);
  }

  return numberValue;
};

const parseNonNegativeInteger = (value: unknown, fieldName: string) => {
  const numberValue = Number(value);

  if (!Number.isInteger(numberValue)) {
    throw new AppError(`${fieldName} harus berupa angka bulat.`, 400);
  }

  if (numberValue < 0) {
    throw new AppError(`${fieldName} tidak boleh kurang dari 0.`, 400);
  }

  return numberValue;
};

const parseOptionalPositiveInteger = (
  value: unknown,
  fieldName: string,
): number | null => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  return parsePositiveInteger(value, fieldName);
};

const parseDate = (value: unknown, fieldName = "Tanggal") => {
  const date = new Date(String(value || ""));

  if (Number.isNaN(date.getTime())) {
    throw new AppError(`${fieldName} tidak valid.`, 400);
  }

  return date;
};

const ensureAdmin = (req: Request) => {
  if (!req.user) {
    throw new AppError("Silakan login terlebih dahulu.", 401);
  }

  if (req.user.activeRole !== Role.ADMIN) {
    throw new AppError("Akses ditolak. Fitur ini hanya untuk Admin.", 403);
  }

  return req.user;
};

const toNumber = (value: Prisma.Decimal | number | string | null) => {
  if (value === null) return null;

  return Number(value);
};

const calculateDiscountAmount = ({
  subtotal,
  discountType,
  discountValue,
  maxDiscount,
}: {
  subtotal: number;
  discountType: DiscountValueType;
  discountValue: Prisma.Decimal | number;
  maxDiscount?: Prisma.Decimal | number | null;
}) => {
  const cleanSubtotal = Math.max(subtotal, 0);
  const cleanDiscountValue = Number(discountValue);
  const cleanMaxDiscount =
    maxDiscount === null || maxDiscount === undefined
      ? null
      : Number(maxDiscount);

  let discountAmount = 0;

  if (discountType === DiscountValueType.FIXED) {
    discountAmount = cleanDiscountValue;
  }

  if (discountType === DiscountValueType.PERCENTAGE) {
    discountAmount = (cleanSubtotal * cleanDiscountValue) / 100;
  }

  if (cleanMaxDiscount !== null) {
    discountAmount = Math.min(discountAmount, cleanMaxDiscount);
  }

  discountAmount = Math.min(discountAmount, cleanSubtotal);

  return Math.max(Math.floor(discountAmount), 0);
};

const validateDiscountPayload = ({
  discountType,
  discountValue,
  maxDiscount,
}: {
  discountType: DiscountValueType;
  discountValue: number;
  maxDiscount?: number | null;
}) => {
  if (discountType === DiscountValueType.PERCENTAGE && discountValue > 100) {
    throw new AppError("Diskon percentage tidak boleh lebih dari 100%.", 400);
  }

  if (discountType === DiscountValueType.FIXED && maxDiscount !== null) {
    if (maxDiscount !== undefined && maxDiscount < discountValue) {
      throw new AppError(
        "Max discount tidak boleh lebih kecil dari nilai diskon fixed.",
        400,
      );
    }
  }
};

const getValidateSubtotal = (body: Record<string, unknown>) => {
  const rawSubtotal =
    body.subtotal ??
    body.purchaseAmount ??
    body.amount ??
    body.totalAmount ??
    body.cartSubtotal ??
    body.orderSubtotal;

  return parseNonNegativeNumber(rawSubtotal, "Subtotal");
};

const formatVoucher = (voucher: any) => {
  return {
    id: voucher.id,
    code: voucher.code,
    type: "VOUCHER",
    sourceType: DiscountSourceType.VOUCHER,
    name: voucher.name,
    description: voucher.description,
    discountType: voucher.discountType,
    discountValue: toNumber(voucher.discountValue),
    maxDiscount: toNumber(voucher.maxDiscount),
    minPurchase: toNumber(voucher.minPurchase),
    remainingUsage: voucher.remainingUsage,
    expiresAt: voucher.expiresAt,
    isActive: voucher.isActive,
    createdById: voucher.createdById,
    createdBy: voucher.createdBy || null,
    totalOrders: voucher._count?.orders ?? undefined,
    totalUsages: voucher._count?.usages ?? undefined,
    createdAt: voucher.createdAt,
    updatedAt: voucher.updatedAt,
  };
};

const formatPromo = (promo: any) => {
  return {
    id: promo.id,
    code: promo.code,
    type: "PROMO",
    sourceType: DiscountSourceType.PROMO,
    name: promo.name,
    description: promo.description,
    discountType: promo.discountType,
    discountValue: toNumber(promo.discountValue),
    maxDiscount: toNumber(promo.maxDiscount),
    minPurchase: toNumber(promo.minPurchase),
    usageLimit: promo.usageLimit,
    usedCount: promo.usedCount,
    expiresAt: promo.expiresAt,
    isActive: promo.isActive,
    createdById: promo.createdById,
    createdBy: promo.createdBy || null,
    totalOrders: promo._count?.orders ?? undefined,
    totalUsages: promo._count?.usages ?? undefined,
    createdAt: promo.createdAt,
    updatedAt: promo.updatedAt,
  };
};

const getVoucherInclude = {
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  _count: {
    select: {
      orders: true,
      usages: true,
    },
  },
};

const getPromoInclude = {
  createdBy: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  _count: {
    select: {
      orders: true,
      usages: true,
    },
  },
};

export const getAllVouchers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const search = String(req.query.search || "").trim();
    const isActiveQuery = req.query.isActive;
    const onlyAvailable = String(req.query.onlyAvailable || "")
      .trim()
      .toLowerCase();

    const where: Prisma.VoucherWhereInput = {};

    if (search) {
      where.OR = [
        {
          code: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          name: {
            contains: search,
            mode: "insensitive",
          },
        },
      ];
    }

    if (isActiveQuery !== undefined) {
      where.isActive = parseBoolean(isActiveQuery);
    }

    if (onlyAvailable === "true") {
      where.isActive = true;
      where.expiresAt = {
        gte: new Date(),
      };
      where.remainingUsage = {
        gt: 0,
      };
    }

    const [vouchers, totalItems] = await Promise.all([
      prisma.voucher.findMany({
        where,
        include: getVoucherInclude,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),
      prisma.voucher.count({
        where,
      }),
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return res.status(200).json({
      success: true,
      message: "Daftar voucher berhasil diambil.",
      data: {
        vouchers: vouchers.map(formatVoucher),
        pagination: {
          page,
          limit,
          totalItems,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getVoucherById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const voucherId = parseId(req.params.id, "ID voucher");

    const voucher = await prisma.voucher.findUnique({
      where: {
        id: voucherId,
      },
      include: getVoucherInclude,
    });

    if (!voucher) {
      throw new AppError("Voucher tidak ditemukan.", 404);
    }

    return res.status(200).json({
      success: true,
      message: "Detail voucher berhasil diambil.",
      data: formatVoucher(voucher),
    });
  } catch (error) {
    next(error);
  }
};

export const createVoucher = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const admin = ensureAdmin(req);

    const {
      code,
      name,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minPurchase,
      remainingUsage,
      expiresAt,
      isActive,
    } = req.body;

    const cleanCode = normalizeDiscountCode(code);

    const cleanName = sanitizeText(name, {
      maxLength: 150,
      trim: true,
      allowNewLines: false,
    });

    const cleanDescription = sanitizeNullableText(description, {
      maxLength: 1000,
      trim: true,
      allowNewLines: true,
    });

    if (!cleanName) {
      throw new AppError("Nama voucher wajib diisi.", 400);
    }

    const parsedDiscountType = parseDiscountType(discountType);
    const parsedDiscountValue = parsePositiveNumber(
      discountValue,
      "Nilai diskon",
    );
    const parsedMaxDiscount = parseOptionalPositiveNumber(
      maxDiscount,
      "Maksimal diskon",
    );
    const parsedMinPurchase = parseNonNegativeNumber(
      minPurchase ?? 0,
      "Minimal pembelian",
    );
    const parsedRemainingUsage = parseNonNegativeInteger(
      remainingUsage ?? 1,
      "Sisa penggunaan",
    );
    const parsedExpiresAt = parseDate(expiresAt, "Tanggal kedaluwarsa");
    const parsedIsActive = parseBoolean(isActive, true);

    validateDiscountPayload({
      discountType: parsedDiscountType,
      discountValue: parsedDiscountValue,
      maxDiscount: parsedMaxDiscount,
    });

    const existingVoucher = await prisma.voucher.findUnique({
      where: {
        code: cleanCode,
      },
      select: {
        id: true,
      },
    });

    if (existingVoucher) {
      throw new AppError("Kode voucher sudah digunakan.", 409);
    }

    const voucher = await prisma.voucher.create({
      data: {
        code: cleanCode,
        name: cleanName,
        description: cleanDescription,
        discountType: parsedDiscountType,
        discountValue: parsedDiscountValue,
        maxDiscount: parsedMaxDiscount,
        minPurchase: parsedMinPurchase,
        remainingUsage: parsedRemainingUsage,
        expiresAt: parsedExpiresAt,
        isActive: parsedIsActive,
        createdById: admin.id,
      },
      include: getVoucherInclude,
    });

    return res.status(201).json({
      success: true,
      message: "Voucher berhasil dibuat.",
      data: formatVoucher(voucher),
    });
  } catch (error) {
    next(error);
  }
};

export const updateVoucher = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    ensureAdmin(req);

    const voucherId = parseId(req.params.id, "ID voucher");

    const existingVoucher = await prisma.voucher.findUnique({
      where: {
        id: voucherId,
      },
    });

    if (!existingVoucher) {
      throw new AppError("Voucher tidak ditemukan.", 404);
    }

    const {
      code,
      name,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minPurchase,
      remainingUsage,
      expiresAt,
      isActive,
    } = req.body;

    const updateData: Prisma.VoucherUpdateInput = {};

    let nextDiscountType = existingVoucher.discountType;
    let nextDiscountValue = Number(existingVoucher.discountValue);
    let nextMaxDiscount =
      existingVoucher.maxDiscount === null
        ? null
        : Number(existingVoucher.maxDiscount);

    if (code !== undefined) {
      const cleanCode = normalizeDiscountCode(code);

      const duplicateCode = await prisma.voucher.findFirst({
        where: {
          code: cleanCode,
          id: {
            not: voucherId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicateCode) {
        throw new AppError("Kode voucher sudah digunakan.", 409);
      }

      updateData.code = cleanCode;
    }

    if (name !== undefined) {
      const cleanName = sanitizeText(name, {
        maxLength: 150,
        trim: true,
        allowNewLines: false,
      });

      if (!cleanName) {
        throw new AppError("Nama voucher tidak boleh kosong.", 400);
      }

      updateData.name = cleanName;
    }

    if (description !== undefined) {
      updateData.description = sanitizeNullableText(description, {
        maxLength: 1000,
        trim: true,
        allowNewLines: true,
      });
    }

    if (discountType !== undefined) {
      nextDiscountType = parseDiscountType(discountType);
      updateData.discountType = nextDiscountType;
    }

    if (discountValue !== undefined) {
      nextDiscountValue = parsePositiveNumber(discountValue, "Nilai diskon");
      updateData.discountValue = nextDiscountValue;
    }

    if (maxDiscount !== undefined) {
      nextMaxDiscount = parseOptionalPositiveNumber(
        maxDiscount,
        "Maksimal diskon",
      );
      updateData.maxDiscount = nextMaxDiscount;
    }

    if (minPurchase !== undefined) {
      updateData.minPurchase = parseNonNegativeNumber(
        minPurchase,
        "Minimal pembelian",
      );
    }

    if (remainingUsage !== undefined) {
      updateData.remainingUsage = parseNonNegativeInteger(
        remainingUsage,
        "Sisa penggunaan",
      );
    }

    if (expiresAt !== undefined) {
      updateData.expiresAt = parseDate(expiresAt, "Tanggal kedaluwarsa");
    }

    if (isActive !== undefined) {
      updateData.isActive = parseBoolean(isActive);
    }

    validateDiscountPayload({
      discountType: nextDiscountType,
      discountValue: nextDiscountValue,
      maxDiscount: nextMaxDiscount,
    });

    if (Object.keys(updateData).length === 0) {
      throw new AppError("Tidak ada data voucher yang diperbarui.", 400);
    }

    const voucher = await prisma.voucher.update({
      where: {
        id: voucherId,
      },
      data: updateData,
      include: getVoucherInclude,
    });

    return res.status(200).json({
      success: true,
      message: "Voucher berhasil diperbarui.",
      data: formatVoucher(voucher),
    });
  } catch (error) {
    next(error);
  }
};

export const deleteVoucher = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    ensureAdmin(req);

    const voucherId = parseId(req.params.id, "ID voucher");

    const voucher = await prisma.voucher.findUnique({
      where: {
        id: voucherId,
      },
      select: {
        id: true,
        code: true,
      },
    });

    if (!voucher) {
      throw new AppError("Voucher tidak ditemukan.", 404);
    }

    await prisma.voucher.delete({
      where: {
        id: voucherId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Voucher berhasil dihapus.",
      data: {
        deletedVoucherId: voucher.id,
        code: voucher.code,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAllPromos = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);

    const search = String(req.query.search || "").trim();
    const isActiveQuery = req.query.isActive;
    const onlyAvailable = String(req.query.onlyAvailable || "")
      .trim()
      .toLowerCase();

    const where: Prisma.PromoWhereInput = {};

    if (search) {
      where.OR = [
        {
          code: {
            contains: search,
            mode: "insensitive",
          },
        },
        {
          name: {
            contains: search,
            mode: "insensitive",
          },
        },
      ];
    }

    if (isActiveQuery !== undefined) {
      where.isActive = parseBoolean(isActiveQuery);
    }

    if (onlyAvailable === "true") {
      where.isActive = true;
      where.expiresAt = {
        gte: new Date(),
      };
      where.OR = [
        {
          usageLimit: null,
        },
        {
          usedCount: {
            lt: prisma.promo.fields.usageLimit,
          },
        },
      ];
    }

    const [promos, totalItems] = await Promise.all([
      prisma.promo.findMany({
        where,
        include: getPromoInclude,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
      }),
      prisma.promo.count({
        where,
      }),
    ]);

    const totalPages = Math.ceil(totalItems / limit);

    return res.status(200).json({
      success: true,
      message: "Daftar promo berhasil diambil.",
      data: {
        promos: promos.map(formatPromo),
        pagination: {
          page,
          limit,
          totalItems,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getPromoById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const promoId = parseId(req.params.id, "ID promo");

    const promo = await prisma.promo.findUnique({
      where: {
        id: promoId,
      },
      include: getPromoInclude,
    });

    if (!promo) {
      throw new AppError("Promo tidak ditemukan.", 404);
    }

    return res.status(200).json({
      success: true,
      message: "Detail promo berhasil diambil.",
      data: formatPromo(promo),
    });
  } catch (error) {
    next(error);
  }
};

export const createPromo = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const admin = ensureAdmin(req);

    const {
      code,
      name,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minPurchase,
      usageLimit,
      expiresAt,
      isActive,
    } = req.body;

    const cleanCode = normalizeDiscountCode(code);

    const cleanName = sanitizeText(name, {
      maxLength: 150,
      trim: true,
      allowNewLines: false,
    });

    const cleanDescription = sanitizeNullableText(description, {
      maxLength: 1000,
      trim: true,
      allowNewLines: true,
    });

    if (!cleanName) {
      throw new AppError("Nama promo wajib diisi.", 400);
    }

    const parsedDiscountType = parseDiscountType(discountType);
    const parsedDiscountValue = parsePositiveNumber(
      discountValue,
      "Nilai diskon",
    );
    const parsedMaxDiscount = parseOptionalPositiveNumber(
      maxDiscount,
      "Maksimal diskon",
    );
    const parsedMinPurchase = parseNonNegativeNumber(
      minPurchase ?? 0,
      "Minimal pembelian",
    );
    const parsedUsageLimit = parseOptionalPositiveInteger(
      usageLimit,
      "Batas penggunaan",
    );
    const parsedExpiresAt = parseDate(expiresAt, "Tanggal kedaluwarsa");
    const parsedIsActive = parseBoolean(isActive, true);

    validateDiscountPayload({
      discountType: parsedDiscountType,
      discountValue: parsedDiscountValue,
      maxDiscount: parsedMaxDiscount,
    });

    const existingPromo = await prisma.promo.findUnique({
      where: {
        code: cleanCode,
      },
      select: {
        id: true,
      },
    });

    if (existingPromo) {
      throw new AppError("Kode promo sudah digunakan.", 409);
    }

    const promo = await prisma.promo.create({
      data: {
        code: cleanCode,
        name: cleanName,
        description: cleanDescription,
        discountType: parsedDiscountType,
        discountValue: parsedDiscountValue,
        maxDiscount: parsedMaxDiscount,
        minPurchase: parsedMinPurchase,
        usageLimit: parsedUsageLimit,
        usedCount: 0,
        expiresAt: parsedExpiresAt,
        isActive: parsedIsActive,
        createdById: admin.id,
      },
      include: getPromoInclude,
    });

    return res.status(201).json({
      success: true,
      message: "Promo berhasil dibuat.",
      data: formatPromo(promo),
    });
  } catch (error) {
    next(error);
  }
};

export const updatePromo = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    ensureAdmin(req);

    const promoId = parseId(req.params.id, "ID promo");

    const existingPromo = await prisma.promo.findUnique({
      where: {
        id: promoId,
      },
    });

    if (!existingPromo) {
      throw new AppError("Promo tidak ditemukan.", 404);
    }

    const {
      code,
      name,
      description,
      discountType,
      discountValue,
      maxDiscount,
      minPurchase,
      usageLimit,
      expiresAt,
      isActive,
    } = req.body;

    const updateData: Prisma.PromoUpdateInput = {};

    let nextDiscountType = existingPromo.discountType;
    let nextDiscountValue = Number(existingPromo.discountValue);
    let nextMaxDiscount =
      existingPromo.maxDiscount === null
        ? null
        : Number(existingPromo.maxDiscount);

    if (code !== undefined) {
      const cleanCode = normalizeDiscountCode(code);

      const duplicateCode = await prisma.promo.findFirst({
        where: {
          code: cleanCode,
          id: {
            not: promoId,
          },
        },
        select: {
          id: true,
        },
      });

      if (duplicateCode) {
        throw new AppError("Kode promo sudah digunakan.", 409);
      }

      updateData.code = cleanCode;
    }

    if (name !== undefined) {
      const cleanName = sanitizeText(name, {
        maxLength: 150,
        trim: true,
        allowNewLines: false,
      });

      if (!cleanName) {
        throw new AppError("Nama promo tidak boleh kosong.", 400);
      }

      updateData.name = cleanName;
    }

    if (description !== undefined) {
      updateData.description = sanitizeNullableText(description, {
        maxLength: 1000,
        trim: true,
        allowNewLines: true,
      });
    }

    if (discountType !== undefined) {
      nextDiscountType = parseDiscountType(discountType);
      updateData.discountType = nextDiscountType;
    }

    if (discountValue !== undefined) {
      nextDiscountValue = parsePositiveNumber(discountValue, "Nilai diskon");
      updateData.discountValue = nextDiscountValue;
    }

    if (maxDiscount !== undefined) {
      nextMaxDiscount = parseOptionalPositiveNumber(
        maxDiscount,
        "Maksimal diskon",
      );
      updateData.maxDiscount = nextMaxDiscount;
    }

    if (minPurchase !== undefined) {
      updateData.minPurchase = parseNonNegativeNumber(
        minPurchase,
        "Minimal pembelian",
      );
    }

    if (usageLimit !== undefined) {
      updateData.usageLimit = parseOptionalPositiveInteger(
        usageLimit,
        "Batas penggunaan",
      );
    }

    if (expiresAt !== undefined) {
      updateData.expiresAt = parseDate(expiresAt, "Tanggal kedaluwarsa");
    }

    if (isActive !== undefined) {
      updateData.isActive = parseBoolean(isActive);
    }

    validateDiscountPayload({
      discountType: nextDiscountType,
      discountValue: nextDiscountValue,
      maxDiscount: nextMaxDiscount,
    });

    if (Object.keys(updateData).length === 0) {
      throw new AppError("Tidak ada data promo yang diperbarui.", 400);
    }

    const promo = await prisma.promo.update({
      where: {
        id: promoId,
      },
      data: updateData,
      include: getPromoInclude,
    });

    return res.status(200).json({
      success: true,
      message: "Promo berhasil diperbarui.",
      data: formatPromo(promo),
    });
  } catch (error) {
    next(error);
  }
};

export const deletePromo = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    ensureAdmin(req);

    const promoId = parseId(req.params.id, "ID promo");

    const promo = await prisma.promo.findUnique({
      where: {
        id: promoId,
      },
      select: {
        id: true,
        code: true,
      },
    });

    if (!promo) {
      throw new AppError("Promo tidak ditemukan.", 404);
    }

    await prisma.promo.delete({
      where: {
        id: promoId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Promo berhasil dihapus.",
      data: {
        deletedPromoId: promo.id,
        code: promo.code,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const validateDiscountCode = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { code, sourceType, discountSourceType } = req.body;

    const cleanCode = normalizeDiscountCode(code);
    const cleanSubtotal = getValidateSubtotal(req.body);
    const selectedSourceType = parseDiscountSourceType(
      sourceType || discountSourceType,
    );

    const now = new Date();

    let result: {
      sourceType: DiscountSourceType;
      id: number;
      code: string;
      name: string;
      description: string | null;
      discountType: DiscountValueType;
      discountValue: number | null;
      maxDiscount: number | null;
      minPurchase: number | null;
      discountAmount: number;
      finalSubtotalAfterDiscount: number;
      message: string;
    } | null = null;

    if (
      !selectedSourceType ||
      selectedSourceType === DiscountSourceType.VOUCHER
    ) {
      const voucher = await prisma.voucher.findUnique({
        where: {
          code: cleanCode,
        },
      });

      if (voucher) {
        if (!voucher.isActive) {
          throw new AppError("Voucher tidak aktif.", 400);
        }

        if (voucher.expiresAt < now) {
          throw new AppError("Voucher sudah kedaluwarsa.", 400);
        }

        if (voucher.remainingUsage <= 0) {
          throw new AppError("Voucher sudah habis digunakan.", 400);
        }

        if (cleanSubtotal < Number(voucher.minPurchase)) {
          throw new AppError(
            `Minimal pembelian untuk voucher ini adalah Rp${Number(
              voucher.minPurchase,
            ).toLocaleString("id-ID")}.`,
            400,
          );
        }

        const discountAmount = calculateDiscountAmount({
          subtotal: cleanSubtotal,
          discountType: voucher.discountType,
          discountValue: voucher.discountValue,
          maxDiscount: voucher.maxDiscount,
        });

        result = {
          sourceType: DiscountSourceType.VOUCHER,
          id: voucher.id,
          code: voucher.code,
          name: voucher.name,
          description: voucher.description,
          discountType: voucher.discountType,
          discountValue: toNumber(voucher.discountValue),
          maxDiscount: toNumber(voucher.maxDiscount),
          minPurchase: toNumber(voucher.minPurchase),
          discountAmount,
          finalSubtotalAfterDiscount: Math.max(
            cleanSubtotal - discountAmount,
            0,
          ),
          message: "Voucher valid dan bisa digunakan.",
        };
      }
    }

    if (
      !result &&
      (!selectedSourceType || selectedSourceType === DiscountSourceType.PROMO)
    ) {
      const promo = await prisma.promo.findUnique({
        where: {
          code: cleanCode,
        },
      });

      if (promo) {
        if (!promo.isActive) {
          throw new AppError("Promo tidak aktif.", 400);
        }

        if (promo.expiresAt < now) {
          throw new AppError("Promo sudah kedaluwarsa.", 400);
        }

        if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
          throw new AppError("Promo sudah mencapai batas penggunaan.", 400);
        }

        if (cleanSubtotal < Number(promo.minPurchase)) {
          throw new AppError(
            `Minimal pembelian untuk promo ini adalah Rp${Number(
              promo.minPurchase,
            ).toLocaleString("id-ID")}.`,
            400,
          );
        }

        const discountAmount = calculateDiscountAmount({
          subtotal: cleanSubtotal,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          maxDiscount: promo.maxDiscount,
        });

        result = {
          sourceType: DiscountSourceType.PROMO,
          id: promo.id,
          code: promo.code,
          name: promo.name,
          description: promo.description,
          discountType: promo.discountType,
          discountValue: toNumber(promo.discountValue),
          maxDiscount: toNumber(promo.maxDiscount),
          minPurchase: toNumber(promo.minPurchase),
          discountAmount,
          finalSubtotalAfterDiscount: Math.max(
            cleanSubtotal - discountAmount,
            0,
          ),
          message: "Promo valid dan bisa digunakan.",
        };
      }
    }

    if (!result) {
      throw new AppError("Kode diskon tidak ditemukan.", 404);
    }

    return res.status(200).json({
      success: true,
      message: result.message,
      data: {
        ...result,
        subtotal: cleanSubtotal,
        purchaseAmount: cleanSubtotal,
        amount: cleanSubtotal,
        totalAmount: cleanSubtotal,
        finalAmount: result.finalSubtotalAfterDiscount,
        discount: result,
      },
    });
  } catch (error) {
    next(error);
  }
};
