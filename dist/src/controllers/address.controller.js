"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAddress = exports.setDefaultAddress = exports.updateAddress = exports.createAddress = exports.getMyAddressById = exports.getMyAddresses = void 0;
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
const parseBoolean = (value) => {
    if (typeof value === "boolean")
        return value;
    if (typeof value === "string") {
        const cleanValue = value.trim().toLowerCase();
        if (cleanValue === "true")
            return true;
        if (cleanValue === "false")
            return false;
    }
    return false;
};
const ensureAuthenticatedUser = (req) => {
    if (!req.user) {
        throw new error_middleware_1.AppError("Silakan login terlebih dahulu.", 401);
    }
    return req.user;
};
const ensureBuyerCapability = (req) => {
    const user = ensureAuthenticatedUser(req);
    /**
     * Di project ini USER merepresentasikan Buyer/Pembeli.
     * Address digunakan untuk kebutuhan checkout buyer.
     */
    const hasBuyerRole = user.role === client_1.Role.USER ||
        user.activeRole === client_1.Role.USER ||
        user.roles.includes(client_1.Role.USER);
    if (!hasBuyerRole) {
        throw new error_middleware_1.AppError("Akses ditolak. Fitur alamat hanya tersedia untuk Buyer.", 403);
    }
    return user;
};
const formatAddress = (address) => {
    return {
        id: address.id,
        label: address.label,
        receiverName: address.receiverName,
        receiverPhone: address.receiverPhone,
        fullAddress: address.fullAddress,
        city: address.city,
        province: address.province,
        postalCode: address.postalCode,
        isDefault: address.isDefault,
        userId: address.userId,
        createdAt: address.createdAt,
        updatedAt: address.updatedAt,
    };
};
const getAddressByOwner = async (addressId, userId) => {
    const address = await prisma_1.default.buyerAddress.findFirst({
        where: {
            id: addressId,
            userId,
        },
    });
    if (!address) {
        throw new error_middleware_1.AppError("Alamat tidak ditemukan.", 404);
    }
    return address;
};
const getMyAddresses = async (req, res, next) => {
    try {
        const user = ensureBuyerCapability(req);
        const addresses = await prisma_1.default.buyerAddress.findMany({
            where: {
                userId: user.id,
            },
            orderBy: [
                {
                    isDefault: "desc",
                },
                {
                    createdAt: "desc",
                },
            ],
        });
        return res.status(200).json({
            success: true,
            message: "Daftar alamat berhasil diambil.",
            data: addresses.map(formatAddress),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyAddresses = getMyAddresses;
const getMyAddressById = async (req, res, next) => {
    try {
        const user = ensureBuyerCapability(req);
        const addressId = parseId(req.params.id, "ID alamat");
        const address = await getAddressByOwner(addressId, user.id);
        return res.status(200).json({
            success: true,
            message: "Detail alamat berhasil diambil.",
            data: formatAddress(address),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyAddressById = getMyAddressById;
const createAddress = async (req, res, next) => {
    try {
        const user = ensureBuyerCapability(req);
        const { label, receiverName, receiverPhone, fullAddress, city, province, postalCode, isDefault, } = req.body;
        const cleanLabel = (0, sanitize_1.sanitizeText)(label, {
            maxLength: 100,
            trim: true,
            allowNewLines: false,
        });
        const cleanReceiverName = (0, sanitize_1.sanitizeText)(receiverName, {
            maxLength: 100,
            trim: true,
            allowNewLines: false,
        });
        const cleanReceiverPhone = (0, sanitize_1.sanitizeText)(receiverPhone, {
            maxLength: 30,
            trim: true,
            allowNewLines: false,
        });
        const cleanFullAddress = (0, sanitize_1.sanitizeText)(fullAddress, {
            maxLength: 1000,
            trim: true,
            allowNewLines: true,
        });
        const cleanCity = (0, sanitize_1.sanitizeNullableText)(city, {
            maxLength: 100,
            trim: true,
            allowNewLines: false,
        });
        const cleanProvince = (0, sanitize_1.sanitizeNullableText)(province, {
            maxLength: 100,
            trim: true,
            allowNewLines: false,
        });
        const cleanPostalCode = (0, sanitize_1.sanitizeNullableText)(postalCode, {
            maxLength: 20,
            trim: true,
            allowNewLines: false,
        });
        if (!cleanLabel) {
            throw new error_middleware_1.AppError("Label alamat wajib diisi.", 400);
        }
        if (!cleanReceiverName) {
            throw new error_middleware_1.AppError("Nama penerima wajib diisi.", 400);
        }
        if (!cleanReceiverPhone) {
            throw new error_middleware_1.AppError("Nomor telepon penerima wajib diisi.", 400);
        }
        if (!cleanFullAddress) {
            throw new error_middleware_1.AppError("Alamat lengkap wajib diisi.", 400);
        }
        const addressCount = await prisma_1.default.buyerAddress.count({
            where: {
                userId: user.id,
            },
        });
        /**
         * Kalau alamat pertama, otomatis jadi default.
         * Kalau user mengirim isDefault true, alamat baru jadi default.
         */
        const shouldBeDefault = addressCount === 0 || parseBoolean(isDefault);
        const createdAddress = await prisma_1.default.$transaction(async (tx) => {
            if (shouldBeDefault) {
                await tx.buyerAddress.updateMany({
                    where: {
                        userId: user.id,
                    },
                    data: {
                        isDefault: false,
                    },
                });
            }
            return tx.buyerAddress.create({
                data: {
                    userId: user.id,
                    label: cleanLabel,
                    receiverName: cleanReceiverName,
                    receiverPhone: cleanReceiverPhone,
                    fullAddress: cleanFullAddress,
                    city: cleanCity,
                    province: cleanProvince,
                    postalCode: cleanPostalCode,
                    isDefault: shouldBeDefault,
                },
            });
        });
        return res.status(201).json({
            success: true,
            message: "Alamat berhasil ditambahkan.",
            data: formatAddress(createdAddress),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.createAddress = createAddress;
const updateAddress = async (req, res, next) => {
    try {
        const user = ensureBuyerCapability(req);
        const addressId = parseId(req.params.id, "ID alamat");
        await getAddressByOwner(addressId, user.id);
        const { label, receiverName, receiverPhone, fullAddress, city, province, postalCode, isDefault, } = req.body;
        const updateData = {};
        if (label !== undefined) {
            const cleanLabel = (0, sanitize_1.sanitizeText)(label, {
                maxLength: 100,
                trim: true,
                allowNewLines: false,
            });
            if (!cleanLabel) {
                throw new error_middleware_1.AppError("Label alamat tidak boleh kosong.", 400);
            }
            updateData.label = cleanLabel;
        }
        if (receiverName !== undefined) {
            const cleanReceiverName = (0, sanitize_1.sanitizeText)(receiverName, {
                maxLength: 100,
                trim: true,
                allowNewLines: false,
            });
            if (!cleanReceiverName) {
                throw new error_middleware_1.AppError("Nama penerima tidak boleh kosong.", 400);
            }
            updateData.receiverName = cleanReceiverName;
        }
        if (receiverPhone !== undefined) {
            const cleanReceiverPhone = (0, sanitize_1.sanitizeText)(receiverPhone, {
                maxLength: 30,
                trim: true,
                allowNewLines: false,
            });
            if (!cleanReceiverPhone) {
                throw new error_middleware_1.AppError("Nomor telepon penerima tidak boleh kosong.", 400);
            }
            updateData.receiverPhone = cleanReceiverPhone;
        }
        if (fullAddress !== undefined) {
            const cleanFullAddress = (0, sanitize_1.sanitizeText)(fullAddress, {
                maxLength: 1000,
                trim: true,
                allowNewLines: true,
            });
            if (!cleanFullAddress) {
                throw new error_middleware_1.AppError("Alamat lengkap tidak boleh kosong.", 400);
            }
            updateData.fullAddress = cleanFullAddress;
        }
        if (city !== undefined) {
            updateData.city = (0, sanitize_1.sanitizeNullableText)(city, {
                maxLength: 100,
                trim: true,
                allowNewLines: false,
            });
        }
        if (province !== undefined) {
            updateData.province = (0, sanitize_1.sanitizeNullableText)(province, {
                maxLength: 100,
                trim: true,
                allowNewLines: false,
            });
        }
        if (postalCode !== undefined) {
            updateData.postalCode = (0, sanitize_1.sanitizeNullableText)(postalCode, {
                maxLength: 20,
                trim: true,
                allowNewLines: false,
            });
        }
        if (isDefault !== undefined) {
            updateData.isDefault = parseBoolean(isDefault);
        }
        if (Object.keys(updateData).length === 0) {
            throw new error_middleware_1.AppError("Tidak ada data alamat yang diperbarui.", 400);
        }
        const updatedAddress = await prisma_1.default.$transaction(async (tx) => {
            if (updateData.isDefault === true) {
                await tx.buyerAddress.updateMany({
                    where: {
                        userId: user.id,
                        id: {
                            not: addressId,
                        },
                    },
                    data: {
                        isDefault: false,
                    },
                });
            }
            return tx.buyerAddress.update({
                where: {
                    id: addressId,
                },
                data: updateData,
            });
        });
        return res.status(200).json({
            success: true,
            message: "Alamat berhasil diperbarui.",
            data: formatAddress(updatedAddress),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateAddress = updateAddress;
const setDefaultAddress = async (req, res, next) => {
    try {
        const user = ensureBuyerCapability(req);
        const addressId = parseId(req.params.id, "ID alamat");
        await getAddressByOwner(addressId, user.id);
        const updatedAddress = await prisma_1.default.$transaction(async (tx) => {
            await tx.buyerAddress.updateMany({
                where: {
                    userId: user.id,
                },
                data: {
                    isDefault: false,
                },
            });
            return tx.buyerAddress.update({
                where: {
                    id: addressId,
                },
                data: {
                    isDefault: true,
                },
            });
        });
        return res.status(200).json({
            success: true,
            message: "Alamat utama berhasil diperbarui.",
            data: formatAddress(updatedAddress),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.setDefaultAddress = setDefaultAddress;
const deleteAddress = async (req, res, next) => {
    try {
        const user = ensureBuyerCapability(req);
        const addressId = parseId(req.params.id, "ID alamat");
        const address = await getAddressByOwner(addressId, user.id);
        const result = await prisma_1.default.$transaction(async (tx) => {
            await tx.buyerAddress.delete({
                where: {
                    id: addressId,
                },
            });
            /**
             * Kalau alamat yang dihapus adalah default,
             * jadikan alamat terbaru lainnya sebagai default.
             */
            let newDefaultAddress = null;
            if (address.isDefault) {
                newDefaultAddress = await tx.buyerAddress.findFirst({
                    where: {
                        userId: user.id,
                    },
                    orderBy: {
                        createdAt: "desc",
                    },
                });
                if (newDefaultAddress) {
                    newDefaultAddress = await tx.buyerAddress.update({
                        where: {
                            id: newDefaultAddress.id,
                        },
                        data: {
                            isDefault: true,
                        },
                    });
                }
            }
            const remainingAddresses = await tx.buyerAddress.count({
                where: {
                    userId: user.id,
                },
            });
            return {
                newDefaultAddress,
                remainingAddresses,
            };
        });
        return res.status(200).json({
            success: true,
            message: "Alamat berhasil dihapus.",
            data: {
                deletedAddressId: addressId,
                remainingAddresses: result.remainingAddresses,
                newDefaultAddress: result.newDefaultAddress
                    ? formatAddress(result.newDefaultAddress)
                    : null,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.deleteAddress = deleteAddress;
