"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.completeDeliveryJob = exports.takeDeliveryJob = exports.getDeliveryJobDetail = exports.getMyActiveDeliveryJob = exports.getMyDeliveryJobs = exports.getAvailableDeliveryJobs = exports.getDriverDashboard = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const error_middleware_1 = require("../middleware/error.middleware");
const sanitize_1 = require("../utils/sanitize");
const getAuthenticatedUser = (req) => {
    if (!req.user) {
        throw new error_middleware_1.AppError("Silakan login terlebih dahulu.", 401);
    }
    return req.user;
};
const ensureDriver = (req) => {
    const user = getAuthenticatedUser(req);
    if (user.activeRole !== client_1.Role.DRIVER) {
        throw new error_middleware_1.AppError("Akses ditolak. Fitur ini hanya tersedia untuk active role DRIVER.", 403);
    }
    return user;
};
const parseIdParam = (value, paramName = "id") => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        throw new error_middleware_1.AppError(`${paramName} tidak valid.`, 400);
    }
    return parsed;
};
const parsePositiveInt = (value, defaultValue, maxValue) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        return defaultValue;
    }
    if (maxValue && parsed > maxValue) {
        return maxValue;
    }
    return parsed;
};
const getPagination = (req) => {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, 10, 100);
    const skip = (page - 1) * limit;
    return { page, limit, skip };
};
const createPaginationMeta = (page, limit, total) => {
    const totalPages = Math.ceil(total / limit);
    return {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
    };
};
const isValidEnumValue = (enumObject, value) => {
    return typeof value === "string" && Object.values(enumObject).includes(value);
};
const toNumber = (value) => {
    if (value === null || value === undefined)
        return 0;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
};
const roundMoney = (value) => {
    return Math.max(Math.round(value), 0);
};
const getFirstText = (...values) => {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) {
            return value.trim();
        }
    }
    return "";
};
const deliveryJobInclude = {
    driver: { select: { id: true, name: true, email: true, phone: true } },
    order: {
        include: {
            user: { select: { id: true, name: true, email: true, phone: true } },
            store: {
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    logoUrl: true,
                    address: true,
                    status: true,
                    sellerId: true,
                },
            },
            items: {
                select: {
                    id: true,
                    productId: true,
                    productName: true,
                    productImage: true,
                    price: true,
                    quantity: true,
                    subtotal: true,
                },
            },
            statusHistories: {
                orderBy: { createdAt: "desc" },
                take: 5,
                include: {
                    changedBy: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            role: true,
                            activeRole: true,
                        },
                    },
                },
            },
        },
    },
};
const normalizeOrder = (order) => {
    if (!order)
        return null;
    const subtotalAmount = toNumber(order.subtotalAmount);
    const discountAmount = toNumber(order.discountAmount);
    const deliveryFee = toNumber(order.deliveryFee);
    const taxAmount = toNumber(order.taxAmount);
    const totalAmount = toNumber(order.totalAmount);
    return {
        ...order,
        storeName: order.store?.name || order.storeName || "Toko Seapedia",
        storeAddress: order.store?.address ||
            order.storeAddress ||
            order.pickupAddress ||
            "Alamat toko belum tersedia",
        subtotalAmount,
        discountAmount,
        deliveryFee,
        taxAmount,
        totalAmount,
        /** * Alias untuk frontend lama. */ subtotal: subtotalAmount,
        tax: taxAmount,
        total: totalAmount,
        items: order.items?.map((item) => ({
            ...item,
            price: toNumber(item.price),
            subtotal: toNumber(item.subtotal),
            imageUrl: item.productImage || item.imageUrl,
        })),
    };
};
const normalizeDeliveryJob = (job) => {
    const order = normalizeOrder(job.order);
    const store = job.order?.store;
    const deliveryFee = toNumber(job.deliveryFee || order?.deliveryFee);
    const driverEarning = toNumber(job.driverEarning ||
        job.earning ||
        job.commission ||
        (deliveryFee > 0 ? roundMoney(deliveryFee * 0.8) : 0));
    const storeName = getFirstText(job.storeName, job.pickupStoreName, order?.storeName, store?.name, "Toko Seapedia");
    const storeAddress = getFirstText(job.storeAddress, job.pickupAddress, order?.storeAddress, store?.address, "Alamat toko belum tersedia");
    const shippingAddress = getFirstText(job.shippingAddress, job.deliveryAddress, order?.shippingAddress, "Alamat pengiriman belum tersedia");
    const orderNumber = getFirstText(job.orderNumber, order?.orderNumber, `JOB-${job.id}`);
    const paymentMethod = getFirstText(job.paymentMethod, order?.paymentMethod, "ONLINE");
    const paymentStatus = getFirstText(job.paymentStatus, order?.paymentStatus, client_1.PaymentStatus.PAID);
    const totalAmount = toNumber(job.total || job.totalAmount || order?.totalAmount);
    return {
        ...job,
        deliveryFee,
        driverEarning,
        /** * Alias penting untuk frontend driver. */ earning: driverEarning,
        orderNumber,
        storeName,
        storeAddress,
        pickupAddress: storeAddress,
        shippingAddress,
        paymentMethod,
        paymentStatus,
        total: totalAmount,
        totalAmount,
        deliveryMethod: order?.deliveryMethod,
        order,
    };
};
const validateDriverCanTakeJob = (job) => {
    if (!job) {
        throw new error_middleware_1.AppError("Delivery job tidak ditemukan.", 404);
    }
    if (job.status !== client_1.DeliveryJobStatus.AVAILABLE) {
        throw new error_middleware_1.AppError("Delivery job ini sudah tidak tersedia.", 400);
    }
    if (job.driverId) {
        throw new error_middleware_1.AppError("Delivery job ini sudah diambil driver lain.", 400);
    }
    if (!job.order) {
        throw new error_middleware_1.AppError("Order untuk delivery job ini tidak ditemukan.", 404);
    }
    if (job.order.status !== client_1.OrderStatus.MENUNGGU_PENGIRIM) {
        throw new error_middleware_1.AppError("Delivery job hanya bisa diambil jika order berstatus MENUNGGU_PENGIRIM.", 400);
    }
    if (job.order.paymentStatus !== client_1.PaymentStatus.PAID) {
        throw new error_middleware_1.AppError("Delivery job belum bisa diambil karena pembayaran order belum PAID.", 400);
    }
};
const settleCompletedOrder = async ({ tx, orderId, }) => {
    const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { store: { select: { sellerId: true } }, deliveryJob: true },
    });
    if (!order) {
        throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
    }
    if (order.paymentStatus !== client_1.PaymentStatus.PAID) {
        return;
    }
    const existingSellerIncome = await tx.walletTransaction.findFirst({
        where: {
            orderId,
            type: client_1.WalletTransactionType.SELLER_INCOME,
            status: client_1.WalletTransactionStatus.SUCCESS,
        },
        select: { id: true },
    });
    if (!existingSellerIncome) {
        const sellerIncome = roundMoney(toNumber(order.subtotalAmount) - toNumber(order.discountAmount));
        if (sellerIncome > 0) {
            const sellerWallet = await tx.wallet.upsert({
                where: { userId: order.store.sellerId },
                update: {},
                create: { userId: order.store.sellerId, balance: 0 },
            });
            await tx.wallet.update({
                where: { id: sellerWallet.id },
                data: { balance: { increment: sellerIncome } },
            });
            await tx.walletTransaction.create({
                data: {
                    walletId: sellerWallet.id,
                    orderId,
                    type: client_1.WalletTransactionType.SELLER_INCOME,
                    status: client_1.WalletTransactionStatus.SUCCESS,
                    amount: sellerIncome,
                    description: `Pendapatan seller dari pesanan #${orderId}.`,
                },
            });
        }
    }
    if (order.deliveryJob?.driverId) {
        const existingDriverEarning = await tx.walletTransaction.findFirst({
            where: {
                orderId,
                type: client_1.WalletTransactionType.DRIVER_EARNING,
                status: client_1.WalletTransactionStatus.SUCCESS,
            },
            select: { id: true },
        });
        if (!existingDriverEarning) {
            const driverEarning = toNumber(order.deliveryJob.driverEarning);
            if (driverEarning > 0) {
                const driverWallet = await tx.wallet.upsert({
                    where: { userId: order.deliveryJob.driverId },
                    update: {},
                    create: { userId: order.deliveryJob.driverId, balance: 0 },
                });
                await tx.wallet.update({
                    where: { id: driverWallet.id },
                    data: { balance: { increment: driverEarning } },
                });
                await tx.walletTransaction.create({
                    data: {
                        walletId: driverWallet.id,
                        orderId,
                        type: client_1.WalletTransactionType.DRIVER_EARNING,
                        status: client_1.WalletTransactionStatus.SUCCESS,
                        amount: driverEarning,
                        description: `Pendapatan driver dari pesanan #${orderId}.`,
                    },
                });
            }
        }
    }
};
const getDriverDashboard = async (req, res, next) => {
    try {
        const driver = ensureDriver(req);
        const [availableJobs, activeJobs, completedJobs, cancelledJobs, totalEarningAggregate,] = await Promise.all([
            prisma_1.default.deliveryJob.count({
                where: {
                    status: client_1.DeliveryJobStatus.AVAILABLE,
                    driverId: null,
                    order: {
                        status: client_1.OrderStatus.MENUNGGU_PENGIRIM,
                        paymentStatus: client_1.PaymentStatus.PAID,
                    },
                },
            }),
            prisma_1.default.deliveryJob.count({
                where: { driverId: driver.id, status: client_1.DeliveryJobStatus.TAKEN },
            }),
            prisma_1.default.deliveryJob.count({
                where: { driverId: driver.id, status: client_1.DeliveryJobStatus.COMPLETED },
            }),
            prisma_1.default.deliveryJob.count({
                where: { driverId: driver.id, status: client_1.DeliveryJobStatus.CANCELLED },
            }),
            prisma_1.default.deliveryJob.aggregate({
                where: { driverId: driver.id, status: client_1.DeliveryJobStatus.COMPLETED },
                _sum: { driverEarning: true },
            }),
        ]);
        return res
            .status(200)
            .json({
            success: true,
            message: "Dashboard driver berhasil diambil.",
            data: {
                availableJobs,
                activeJobs,
                completedJobs,
                cancelledJobs,
                totalEarning: toNumber(totalEarningAggregate._sum.driverEarning),
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getDriverDashboard = getDriverDashboard;
const getAvailableDeliveryJobs = async (req, res, next) => {
    try {
        ensureDriver(req);
        const { page, limit, skip } = getPagination(req);
        const { deliveryMethod } = req.query;
        const where = {
            status: client_1.DeliveryJobStatus.AVAILABLE,
            driverId: null,
            order: {
                status: client_1.OrderStatus.MENUNGGU_PENGIRIM,
                paymentStatus: client_1.PaymentStatus.PAID,
            },
        };
        if (deliveryMethod) {
            if (!isValidEnumValue(client_1.DeliveryMethod, deliveryMethod)) {
                throw new error_middleware_1.AppError("Metode pengiriman tidak valid.", 400);
            }
            where.order = {
                ...where.order,
                deliveryMethod,
            };
        }
        const [jobs, total] = await prisma_1.default.$transaction([
            prisma_1.default.deliveryJob.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: deliveryJobInclude,
            }),
            prisma_1.default.deliveryJob.count({ where }),
        ]);
        return res
            .status(200)
            .json({
            success: true,
            message: "Daftar delivery job tersedia berhasil diambil.",
            data: jobs.map(normalizeDeliveryJob),
            meta: createPaginationMeta(page, limit, total),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getAvailableDeliveryJobs = getAvailableDeliveryJobs;
const getMyDeliveryJobs = async (req, res, next) => {
    try {
        const driver = ensureDriver(req);
        const { page, limit, skip } = getPagination(req);
        const { status, deliveryMethod } = req.query;
        const where = { driverId: driver.id };
        if (status) {
            if (!isValidEnumValue(client_1.DeliveryJobStatus, status)) {
                throw new error_middleware_1.AppError("Status delivery job tidak valid.", 400);
            }
            where.status = status;
        }
        if (deliveryMethod) {
            if (!isValidEnumValue(client_1.DeliveryMethod, deliveryMethod)) {
                throw new error_middleware_1.AppError("Metode pengiriman tidak valid.", 400);
            }
            where.order = { deliveryMethod };
        }
        const [jobs, total] = await prisma_1.default.$transaction([
            prisma_1.default.deliveryJob.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: deliveryJobInclude,
            }),
            prisma_1.default.deliveryJob.count({ where }),
        ]);
        return res
            .status(200)
            .json({
            success: true,
            message: "Daftar delivery job driver berhasil diambil.",
            data: jobs.map(normalizeDeliveryJob),
            meta: createPaginationMeta(page, limit, total),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyDeliveryJobs = getMyDeliveryJobs;
const getMyActiveDeliveryJob = async (req, res, next) => {
    try {
        const driver = ensureDriver(req);
        const job = await prisma_1.default.deliveryJob.findFirst({
            where: { driverId: driver.id, status: client_1.DeliveryJobStatus.TAKEN },
            orderBy: { takenAt: "desc" },
            include: deliveryJobInclude,
        });
        return res
            .status(200)
            .json({
            success: true,
            message: job
                ? "Delivery job aktif berhasil diambil."
                : "Tidak ada delivery job aktif.",
            data: job ? normalizeDeliveryJob(job) : null,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyActiveDeliveryJob = getMyActiveDeliveryJob;
const getDeliveryJobDetail = async (req, res, next) => {
    try {
        const driver = ensureDriver(req);
        const jobId = parseIdParam(req.params.id, "Delivery job ID");
        const job = await prisma_1.default.deliveryJob.findFirst({
            where: {
                id: jobId,
                OR: [
                    { driverId: driver.id },
                    { driverId: null, status: client_1.DeliveryJobStatus.AVAILABLE },
                ],
            },
            include: deliveryJobInclude,
        });
        if (!job) {
            throw new error_middleware_1.AppError("Delivery job tidak ditemukan.", 404);
        }
        return res
            .status(200)
            .json({
            success: true,
            message: "Detail delivery job berhasil diambil.",
            data: normalizeDeliveryJob(job),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getDeliveryJobDetail = getDeliveryJobDetail;
const takeDeliveryJob = async (req, res, next) => {
    try {
        const driver = ensureDriver(req);
        const jobId = parseIdParam(req.params.id, "Delivery job ID");
        const { notes } = req.body;
        const cleanNotes = (0, sanitize_1.sanitizeNullableText)(notes, {
            maxLength: 500,
            trim: true,
            allowNewLines: true,
        });
        const updatedJob = await prisma_1.default.$transaction(async (tx) => {
            const job = await tx.deliveryJob.findUnique({
                where: { id: jobId },
                include: {
                    order: {
                        include: {
                            store: { select: { id: true, name: true, address: true } },
                        },
                    },
                },
            });
            validateDriverCanTakeJob(job);
            const pickupAddress = getFirstText(job?.pickupAddress, job?.order?.store?.address, "Alamat toko belum tersedia");
            const takeResult = await tx.deliveryJob.updateMany({
                where: {
                    id: jobId,
                    status: client_1.DeliveryJobStatus.AVAILABLE,
                    driverId: null,
                },
                data: {
                    status: client_1.DeliveryJobStatus.TAKEN,
                    driverId: driver.id,
                    takenAt: new Date(),
                    cancelledAt: null,
                    pickupAddress,
                    notes: cleanNotes || "Delivery job diambil oleh driver.",
                },
            });
            if (takeResult.count === 0) {
                throw new error_middleware_1.AppError("Delivery job gagal diambil karena sudah diambil driver lain.", 409);
            }
            await tx.order.update({
                where: { id: job.orderId },
                data: {
                    status: client_1.OrderStatus.SEDANG_DIKIRIM,
                    statusHistories: {
                        create: {
                            oldStatus: client_1.OrderStatus.MENUNGGU_PENGIRIM,
                            newStatus: client_1.OrderStatus.SEDANG_DIKIRIM,
                            note: "Pesanan diambil driver dan sedang dikirim.",
                            changedById: driver.id,
                        },
                    },
                },
            });
            return tx.deliveryJob.findUniqueOrThrow({
                where: { id: jobId },
                include: deliveryJobInclude,
            });
        });
        return res
            .status(200)
            .json({
            success: true,
            message: "Delivery job berhasil diambil.",
            data: normalizeDeliveryJob(updatedJob),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.takeDeliveryJob = takeDeliveryJob;
const completeDeliveryJob = async (req, res, next) => {
    try {
        const driver = ensureDriver(req);
        const jobId = parseIdParam(req.params.id, "Delivery job ID");
        const { notes } = req.body;
        const cleanNotes = (0, sanitize_1.sanitizeNullableText)(notes, {
            maxLength: 500,
            trim: true,
            allowNewLines: true,
        });
        const completedJob = await prisma_1.default.$transaction(async (tx) => {
            const job = await tx.deliveryJob.findFirst({
                where: { id: jobId, driverId: driver.id },
                include: { order: true },
            });
            if (!job) {
                throw new error_middleware_1.AppError("Delivery job tidak ditemukan.", 404);
            }
            if (job.status !== client_1.DeliveryJobStatus.TAKEN) {
                throw new error_middleware_1.AppError("Delivery job hanya bisa diselesaikan jika status masih TAKEN.", 400);
            }
            if (job.order.status !== client_1.OrderStatus.SEDANG_DIKIRIM) {
                throw new error_middleware_1.AppError("Order hanya bisa diselesaikan driver jika status SEDANG_DIKIRIM.", 400);
            }
            if (job.order.paymentStatus !== client_1.PaymentStatus.PAID) {
                throw new error_middleware_1.AppError("Order belum bisa diselesaikan karena pembayaran belum PAID.", 400);
            }
            await tx.deliveryJob.update({
                where: { id: job.id },
                data: {
                    status: client_1.DeliveryJobStatus.COMPLETED,
                    completedAt: new Date(),
                    notes: cleanNotes || job.notes,
                },
            });
            await tx.order.update({
                where: { id: job.orderId },
                data: {
                    status: client_1.OrderStatus.PESANAN_SELESAI,
                    completedAt: new Date(),
                    statusHistories: {
                        create: {
                            oldStatus: client_1.OrderStatus.SEDANG_DIKIRIM,
                            newStatus: client_1.OrderStatus.PESANAN_SELESAI,
                            note: cleanNotes ||
                                "Pesanan selesai dikirim oleh driver dan diterima pembeli.",
                            changedById: driver.id,
                        },
                    },
                },
            });
            await settleCompletedOrder({ tx, orderId: job.orderId });
            return tx.deliveryJob.findUniqueOrThrow({
                where: { id: job.id },
                include: deliveryJobInclude,
            });
        });
        return res
            .status(200)
            .json({
            success: true,
            message: "Delivery job berhasil diselesaikan.",
            data: normalizeDeliveryJob(completedJob),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.completeDeliveryJob = completeDeliveryJob;
