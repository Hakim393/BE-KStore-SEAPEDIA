"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateDiscountCode = exports.deletePromo = exports.updatePromo = exports.createPromo = exports.getPromoById = exports.getAllPromos = exports.deleteVoucher = exports.updateVoucher = exports.createVoucher = exports.getVoucherById = exports.getAllVouchers = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const error_middleware_1 = require("../middleware/error.middleware");
const sanitize_1 = require("../utils/sanitize");
const parseId = (value, fieldName = "ID") => {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
        throw new error_middleware_1.AppError(`${fieldName} tidak valid.`, 400);
    }
    return id;
};
const parsePagination = (query) => {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 10, 1), 100);
    const skip = (page - 1) * limit;
    return {
        page,
        limit,
        skip,
    };
};
const parseBoolean = (value, defaultValue = true) => {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }
    if (typeof value === "boolean")
        return value;
    if (typeof value === "string") {
        const cleanValue = value.trim().toLowerCase();
        if (cleanValue === "true")
            return true;
        if (cleanValue === "false")
            return false;
    }
    throw new error_middleware_1.AppError("Nilai boolean tidak valid.", 400);
};
const normalizeDiscountCode = (value) => {
    const code = String(value || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
    if (!code) {
        throw new error_middleware_1.AppError("Kode diskon wajib diisi.", 400);
    }
    if (code.length > 100) {
        throw new error_middleware_1.AppError("Kode diskon maksimal 100 karakter.", 400);
    }
    if (!/^[A-Z0-9_-]+$/.test(code)) {
        throw new error_middleware_1.AppError("Kode diskon hanya boleh berisi huruf, angka, underscore, atau strip.", 400);
    }
    return code;
};
const parseDiscountType = (value) => {
    const discountType = String(value || "")
        .trim()
        .toUpperCase();
    if (!Object.values(client_1.DiscountValueType).includes(discountType)) {
        throw new error_middleware_1.AppError("Tipe diskon tidak valid.", 400);
    }
    return discountType;
};
const parseDiscountSourceType = (value) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    const sourceType = String(value).trim().toUpperCase();
    if (!Object.values(client_1.DiscountSourceType).includes(sourceType)) {
        throw new error_middleware_1.AppError("Sumber diskon tidak valid.", 400);
    }
    return sourceType;
};
const parsePositiveNumber = (value, fieldName) => {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) {
        throw new error_middleware_1.AppError(`${fieldName} harus berupa angka yang valid.`, 400);
    }
    if (numberValue <= 0) {
        throw new error_middleware_1.AppError(`${fieldName} harus lebih dari 0.`, 400);
    }
    return numberValue;
};
const parseNonNegativeNumber = (value, fieldName) => {
    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) {
        throw new error_middleware_1.AppError(`${fieldName} harus berupa angka yang valid.`, 400);
    }
    if (numberValue < 0) {
        throw new error_middleware_1.AppError(`${fieldName} tidak boleh kurang dari 0.`, 400);
    }
    return numberValue;
};
const parseOptionalPositiveNumber = (value, fieldName) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    return parsePositiveNumber(value, fieldName);
};
const parseOptionalNonNegativeNumber = (value, fieldName) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    return parseNonNegativeNumber(value, fieldName);
};
const parsePositiveInteger = (value, fieldName) => {
    const numberValue = Number(value);
    if (!Number.isInteger(numberValue)) {
        throw new error_middleware_1.AppError(`${fieldName} harus berupa angka bulat.`, 400);
    }
    if (numberValue <= 0) {
        throw new error_middleware_1.AppError(`${fieldName} harus lebih dari 0.`, 400);
    }
    return numberValue;
};
const parseNonNegativeInteger = (value, fieldName) => {
    const numberValue = Number(value);
    if (!Number.isInteger(numberValue)) {
        throw new error_middleware_1.AppError(`${fieldName} harus berupa angka bulat.`, 400);
    }
    if (numberValue < 0) {
        throw new error_middleware_1.AppError(`${fieldName} tidak boleh kurang dari 0.`, 400);
    }
    return numberValue;
};
const parseOptionalPositiveInteger = (value, fieldName) => {
    if (value === undefined || value === null || value === "") {
        return null;
    }
    return parsePositiveInteger(value, fieldName);
};
const parseDate = (value, fieldName = "Tanggal") => {
    const date = new Date(String(value || ""));
    if (Number.isNaN(date.getTime())) {
        throw new error_middleware_1.AppError(`${fieldName} tidak valid.`, 400);
    }
    return date;
};
const ensureAdmin = (req) => {
    if (!req.user) {
        throw new error_middleware_1.AppError("Silakan login terlebih dahulu.", 401);
    }
    if (req.user.activeRole !== client_1.Role.ADMIN) {
        throw new error_middleware_1.AppError("Akses ditolak. Fitur ini hanya untuk Admin.", 403);
    }
    return req.user;
};
const toNumber = (value) => {
    if (value === null)
        return null;
    return Number(value);
};
const calculateDiscountAmount = ({ subtotal, discountType, discountValue, maxDiscount, }) => {
    const cleanSubtotal = Math.max(subtotal, 0);
    const cleanDiscountValue = Number(discountValue);
    const cleanMaxDiscount = maxDiscount === null || maxDiscount === undefined
        ? null
        : Number(maxDiscount);
    let discountAmount = 0;
    if (discountType === client_1.DiscountValueType.FIXED) {
        discountAmount = cleanDiscountValue;
    }
    if (discountType === client_1.DiscountValueType.PERCENTAGE) {
        discountAmount = (cleanSubtotal * cleanDiscountValue) / 100;
    }
    if (cleanMaxDiscount !== null) {
        discountAmount = Math.min(discountAmount, cleanMaxDiscount);
    }
    discountAmount = Math.min(discountAmount, cleanSubtotal);
    return Math.max(Math.floor(discountAmount), 0);
};
const validateDiscountPayload = ({ discountType, discountValue, maxDiscount, }) => {
    if (discountType === client_1.DiscountValueType.PERCENTAGE && discountValue > 100) {
        throw new error_middleware_1.AppError("Diskon percentage tidak boleh lebih dari 100%.", 400);
    }
    if (discountType === client_1.DiscountValueType.FIXED && maxDiscount !== null) {
        if (maxDiscount !== undefined && maxDiscount < discountValue) {
            throw new error_middleware_1.AppError("Max discount tidak boleh lebih kecil dari nilai diskon fixed.", 400);
        }
    }
};
const getValidateSubtotal = (body) => {
    const rawSubtotal = body.subtotal ??
        body.purchaseAmount ??
        body.amount ??
        body.totalAmount ??
        body.cartSubtotal ??
        body.orderSubtotal;
    return parseNonNegativeNumber(rawSubtotal, "Subtotal");
};
const formatVoucher = (voucher) => {
    return {
        id: voucher.id,
        code: voucher.code,
        type: "VOUCHER",
        sourceType: client_1.DiscountSourceType.VOUCHER,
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
const formatPromo = (promo) => {
    return {
        id: promo.id,
        code: promo.code,
        type: "PROMO",
        sourceType: client_1.DiscountSourceType.PROMO,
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
const getAllVouchers = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const search = String(req.query.search || "").trim();
        const isActiveQuery = req.query.isActive;
        const onlyAvailable = String(req.query.onlyAvailable || "")
            .trim()
            .toLowerCase();
        const where = {};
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
            prisma_1.default.voucher.findMany({
                where,
                include: getVoucherInclude,
                orderBy: {
                    createdAt: "desc",
                },
                skip,
                take: limit,
            }),
            prisma_1.default.voucher.count({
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
    }
    catch (error) {
        next(error);
    }
};
exports.getAllVouchers = getAllVouchers;
const getVoucherById = async (req, res, next) => {
    try {
        const voucherId = parseId(req.params.id, "ID voucher");
        const voucher = await prisma_1.default.voucher.findUnique({
            where: {
                id: voucherId,
            },
            include: getVoucherInclude,
        });
        if (!voucher) {
            throw new error_middleware_1.AppError("Voucher tidak ditemukan.", 404);
        }
        return res.status(200).json({
            success: true,
            message: "Detail voucher berhasil diambil.",
            data: formatVoucher(voucher),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getVoucherById = getVoucherById;
const createVoucher = async (req, res, next) => {
    try {
        const admin = ensureAdmin(req);
        const { code, name, description, discountType, discountValue, maxDiscount, minPurchase, remainingUsage, expiresAt, isActive, } = req.body;
        const cleanCode = normalizeDiscountCode(code);
        const cleanName = (0, sanitize_1.sanitizeText)(name, {
            maxLength: 150,
            trim: true,
            allowNewLines: false,
        });
        const cleanDescription = (0, sanitize_1.sanitizeNullableText)(description, {
            maxLength: 1000,
            trim: true,
            allowNewLines: true,
        });
        if (!cleanName) {
            throw new error_middleware_1.AppError("Nama voucher wajib diisi.", 400);
        }
        const parsedDiscountType = parseDiscountType(discountType);
        const parsedDiscountValue = parsePositiveNumber(discountValue, "Nilai diskon");
        const parsedMaxDiscount = parseOptionalPositiveNumber(maxDiscount, "Maksimal diskon");
        const parsedMinPurchase = parseNonNegativeNumber(minPurchase ?? 0, "Minimal pembelian");
        const parsedRemainingUsage = parseNonNegativeInteger(remainingUsage ?? 1, "Sisa penggunaan");
        const parsedExpiresAt = parseDate(expiresAt, "Tanggal kedaluwarsa");
        const parsedIsActive = parseBoolean(isActive, true);
        validateDiscountPayload({
            discountType: parsedDiscountType,
            discountValue: parsedDiscountValue,
            maxDiscount: parsedMaxDiscount,
        });
        const existingVoucher = await prisma_1.default.voucher.findUnique({
            where: {
                code: cleanCode,
            },
            select: {
                id: true,
            },
        });
        if (existingVoucher) {
            throw new error_middleware_1.AppError("Kode voucher sudah digunakan.", 409);
        }
        const voucher = await prisma_1.default.voucher.create({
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
    }
    catch (error) {
        next(error);
    }
};
exports.createVoucher = createVoucher;
const updateVoucher = async (req, res, next) => {
    try {
        ensureAdmin(req);
        const voucherId = parseId(req.params.id, "ID voucher");
        const existingVoucher = await prisma_1.default.voucher.findUnique({
            where: {
                id: voucherId,
            },
        });
        if (!existingVoucher) {
            throw new error_middleware_1.AppError("Voucher tidak ditemukan.", 404);
        }
        const { code, name, description, discountType, discountValue, maxDiscount, minPurchase, remainingUsage, expiresAt, isActive, } = req.body;
        const updateData = {};
        let nextDiscountType = existingVoucher.discountType;
        let nextDiscountValue = Number(existingVoucher.discountValue);
        let nextMaxDiscount = existingVoucher.maxDiscount === null
            ? null
            : Number(existingVoucher.maxDiscount);
        if (code !== undefined) {
            const cleanCode = normalizeDiscountCode(code);
            const duplicateCode = await prisma_1.default.voucher.findFirst({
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
                throw new error_middleware_1.AppError("Kode voucher sudah digunakan.", 409);
            }
            updateData.code = cleanCode;
        }
        if (name !== undefined) {
            const cleanName = (0, sanitize_1.sanitizeText)(name, {
                maxLength: 150,
                trim: true,
                allowNewLines: false,
            });
            if (!cleanName) {
                throw new error_middleware_1.AppError("Nama voucher tidak boleh kosong.", 400);
            }
            updateData.name = cleanName;
        }
        if (description !== undefined) {
            updateData.description = (0, sanitize_1.sanitizeNullableText)(description, {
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
            nextMaxDiscount = parseOptionalPositiveNumber(maxDiscount, "Maksimal diskon");
            updateData.maxDiscount = nextMaxDiscount;
        }
        if (minPurchase !== undefined) {
            updateData.minPurchase = parseNonNegativeNumber(minPurchase, "Minimal pembelian");
        }
        if (remainingUsage !== undefined) {
            updateData.remainingUsage = parseNonNegativeInteger(remainingUsage, "Sisa penggunaan");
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
            throw new error_middleware_1.AppError("Tidak ada data voucher yang diperbarui.", 400);
        }
        const voucher = await prisma_1.default.voucher.update({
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
    }
    catch (error) {
        next(error);
    }
};
exports.updateVoucher = updateVoucher;
const deleteVoucher = async (req, res, next) => {
    try {
        ensureAdmin(req);
        const voucherId = parseId(req.params.id, "ID voucher");
        const voucher = await prisma_1.default.voucher.findUnique({
            where: {
                id: voucherId,
            },
            select: {
                id: true,
                code: true,
            },
        });
        if (!voucher) {
            throw new error_middleware_1.AppError("Voucher tidak ditemukan.", 404);
        }
        await prisma_1.default.voucher.delete({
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
    }
    catch (error) {
        next(error);
    }
};
exports.deleteVoucher = deleteVoucher;
const getAllPromos = async (req, res, next) => {
    try {
        const { page, limit, skip } = parsePagination(req.query);
        const search = String(req.query.search || "").trim();
        const isActiveQuery = req.query.isActive;
        const onlyAvailable = String(req.query.onlyAvailable || "")
            .trim()
            .toLowerCase();
        const where = {};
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
                        lt: prisma_1.default.promo.fields.usageLimit,
                    },
                },
            ];
        }
        const [promos, totalItems] = await Promise.all([
            prisma_1.default.promo.findMany({
                where,
                include: getPromoInclude,
                orderBy: {
                    createdAt: "desc",
                },
                skip,
                take: limit,
            }),
            prisma_1.default.promo.count({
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
    }
    catch (error) {
        next(error);
    }
};
exports.getAllPromos = getAllPromos;
const getPromoById = async (req, res, next) => {
    try {
        const promoId = parseId(req.params.id, "ID promo");
        const promo = await prisma_1.default.promo.findUnique({
            where: {
                id: promoId,
            },
            include: getPromoInclude,
        });
        if (!promo) {
            throw new error_middleware_1.AppError("Promo tidak ditemukan.", 404);
        }
        return res.status(200).json({
            success: true,
            message: "Detail promo berhasil diambil.",
            data: formatPromo(promo),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getPromoById = getPromoById;
const createPromo = async (req, res, next) => {
    try {
        const admin = ensureAdmin(req);
        const { code, name, description, discountType, discountValue, maxDiscount, minPurchase, usageLimit, expiresAt, isActive, } = req.body;
        const cleanCode = normalizeDiscountCode(code);
        const cleanName = (0, sanitize_1.sanitizeText)(name, {
            maxLength: 150,
            trim: true,
            allowNewLines: false,
        });
        const cleanDescription = (0, sanitize_1.sanitizeNullableText)(description, {
            maxLength: 1000,
            trim: true,
            allowNewLines: true,
        });
        if (!cleanName) {
            throw new error_middleware_1.AppError("Nama promo wajib diisi.", 400);
        }
        const parsedDiscountType = parseDiscountType(discountType);
        const parsedDiscountValue = parsePositiveNumber(discountValue, "Nilai diskon");
        const parsedMaxDiscount = parseOptionalPositiveNumber(maxDiscount, "Maksimal diskon");
        const parsedMinPurchase = parseNonNegativeNumber(minPurchase ?? 0, "Minimal pembelian");
        const parsedUsageLimit = parseOptionalPositiveInteger(usageLimit, "Batas penggunaan");
        const parsedExpiresAt = parseDate(expiresAt, "Tanggal kedaluwarsa");
        const parsedIsActive = parseBoolean(isActive, true);
        validateDiscountPayload({
            discountType: parsedDiscountType,
            discountValue: parsedDiscountValue,
            maxDiscount: parsedMaxDiscount,
        });
        const existingPromo = await prisma_1.default.promo.findUnique({
            where: {
                code: cleanCode,
            },
            select: {
                id: true,
            },
        });
        if (existingPromo) {
            throw new error_middleware_1.AppError("Kode promo sudah digunakan.", 409);
        }
        const promo = await prisma_1.default.promo.create({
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
    }
    catch (error) {
        next(error);
    }
};
exports.createPromo = createPromo;
const updatePromo = async (req, res, next) => {
    try {
        ensureAdmin(req);
        const promoId = parseId(req.params.id, "ID promo");
        const existingPromo = await prisma_1.default.promo.findUnique({
            where: {
                id: promoId,
            },
        });
        if (!existingPromo) {
            throw new error_middleware_1.AppError("Promo tidak ditemukan.", 404);
        }
        const { code, name, description, discountType, discountValue, maxDiscount, minPurchase, usageLimit, expiresAt, isActive, } = req.body;
        const updateData = {};
        let nextDiscountType = existingPromo.discountType;
        let nextDiscountValue = Number(existingPromo.discountValue);
        let nextMaxDiscount = existingPromo.maxDiscount === null
            ? null
            : Number(existingPromo.maxDiscount);
        if (code !== undefined) {
            const cleanCode = normalizeDiscountCode(code);
            const duplicateCode = await prisma_1.default.promo.findFirst({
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
                throw new error_middleware_1.AppError("Kode promo sudah digunakan.", 409);
            }
            updateData.code = cleanCode;
        }
        if (name !== undefined) {
            const cleanName = (0, sanitize_1.sanitizeText)(name, {
                maxLength: 150,
                trim: true,
                allowNewLines: false,
            });
            if (!cleanName) {
                throw new error_middleware_1.AppError("Nama promo tidak boleh kosong.", 400);
            }
            updateData.name = cleanName;
        }
        if (description !== undefined) {
            updateData.description = (0, sanitize_1.sanitizeNullableText)(description, {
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
            nextMaxDiscount = parseOptionalPositiveNumber(maxDiscount, "Maksimal diskon");
            updateData.maxDiscount = nextMaxDiscount;
        }
        if (minPurchase !== undefined) {
            updateData.minPurchase = parseNonNegativeNumber(minPurchase, "Minimal pembelian");
        }
        if (usageLimit !== undefined) {
            updateData.usageLimit = parseOptionalPositiveInteger(usageLimit, "Batas penggunaan");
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
            throw new error_middleware_1.AppError("Tidak ada data promo yang diperbarui.", 400);
        }
        const promo = await prisma_1.default.promo.update({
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
    }
    catch (error) {
        next(error);
    }
};
exports.updatePromo = updatePromo;
const deletePromo = async (req, res, next) => {
    try {
        ensureAdmin(req);
        const promoId = parseId(req.params.id, "ID promo");
        const promo = await prisma_1.default.promo.findUnique({
            where: {
                id: promoId,
            },
            select: {
                id: true,
                code: true,
            },
        });
        if (!promo) {
            throw new error_middleware_1.AppError("Promo tidak ditemukan.", 404);
        }
        await prisma_1.default.promo.delete({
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
    }
    catch (error) {
        next(error);
    }
};
exports.deletePromo = deletePromo;
const validateDiscountCode = async (req, res, next) => {
    try {
        const { code, sourceType, discountSourceType } = req.body;
        const cleanCode = normalizeDiscountCode(code);
        const cleanSubtotal = getValidateSubtotal(req.body);
        const selectedSourceType = parseDiscountSourceType(sourceType || discountSourceType);
        const now = new Date();
        let result = null;
        if (!selectedSourceType ||
            selectedSourceType === client_1.DiscountSourceType.VOUCHER) {
            const voucher = await prisma_1.default.voucher.findUnique({
                where: {
                    code: cleanCode,
                },
            });
            if (voucher) {
                if (!voucher.isActive) {
                    throw new error_middleware_1.AppError("Voucher tidak aktif.", 400);
                }
                if (voucher.expiresAt < now) {
                    throw new error_middleware_1.AppError("Voucher sudah kedaluwarsa.", 400);
                }
                if (voucher.remainingUsage <= 0) {
                    throw new error_middleware_1.AppError("Voucher sudah habis digunakan.", 400);
                }
                if (cleanSubtotal < Number(voucher.minPurchase)) {
                    throw new error_middleware_1.AppError(`Minimal pembelian untuk voucher ini adalah Rp${Number(voucher.minPurchase).toLocaleString("id-ID")}.`, 400);
                }
                const discountAmount = calculateDiscountAmount({
                    subtotal: cleanSubtotal,
                    discountType: voucher.discountType,
                    discountValue: voucher.discountValue,
                    maxDiscount: voucher.maxDiscount,
                });
                result = {
                    sourceType: client_1.DiscountSourceType.VOUCHER,
                    id: voucher.id,
                    code: voucher.code,
                    name: voucher.name,
                    description: voucher.description,
                    discountType: voucher.discountType,
                    discountValue: toNumber(voucher.discountValue),
                    maxDiscount: toNumber(voucher.maxDiscount),
                    minPurchase: toNumber(voucher.minPurchase),
                    discountAmount,
                    finalSubtotalAfterDiscount: Math.max(cleanSubtotal - discountAmount, 0),
                    message: "Voucher valid dan bisa digunakan.",
                };
            }
        }
        if (!result &&
            (!selectedSourceType || selectedSourceType === client_1.DiscountSourceType.PROMO)) {
            const promo = await prisma_1.default.promo.findUnique({
                where: {
                    code: cleanCode,
                },
            });
            if (promo) {
                if (!promo.isActive) {
                    throw new error_middleware_1.AppError("Promo tidak aktif.", 400);
                }
                if (promo.expiresAt < now) {
                    throw new error_middleware_1.AppError("Promo sudah kedaluwarsa.", 400);
                }
                if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
                    throw new error_middleware_1.AppError("Promo sudah mencapai batas penggunaan.", 400);
                }
                if (cleanSubtotal < Number(promo.minPurchase)) {
                    throw new error_middleware_1.AppError(`Minimal pembelian untuk promo ini adalah Rp${Number(promo.minPurchase).toLocaleString("id-ID")}.`, 400);
                }
                const discountAmount = calculateDiscountAmount({
                    subtotal: cleanSubtotal,
                    discountType: promo.discountType,
                    discountValue: promo.discountValue,
                    maxDiscount: promo.maxDiscount,
                });
                result = {
                    sourceType: client_1.DiscountSourceType.PROMO,
                    id: promo.id,
                    code: promo.code,
                    name: promo.name,
                    description: promo.description,
                    discountType: promo.discountType,
                    discountValue: toNumber(promo.discountValue),
                    maxDiscount: toNumber(promo.maxDiscount),
                    minPurchase: toNumber(promo.minPurchase),
                    discountAmount,
                    finalSubtotalAfterDiscount: Math.max(cleanSubtotal - discountAmount, 0),
                    message: "Promo valid dan bisa digunakan.",
                };
            }
        }
        if (!result) {
            throw new error_middleware_1.AppError("Kode diskon tidak ditemukan.", 404);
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
    }
    catch (error) {
        next(error);
    }
};
exports.validateDiscountCode = validateDiscountCode;
