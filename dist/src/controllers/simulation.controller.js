"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetSimulationDate = exports.processOverdueOrders = exports.runNextDaySimulation = exports.advanceSimulationDate = exports.setSimulationDate = exports.getSimulationStatus = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const error_middleware_1 = require("../middleware/error.middleware");
const SIMULATED_DATE_KEY = "SIMULATED_DATE";
const LAST_OVERDUE_PROCESS_AT_KEY = "LAST_OVERDUE_PROCESS_AT";
const OVERDUE_ORDER_STATUSES = [
    client_1.OrderStatus.SEDANG_DIKEMAS,
    client_1.OrderStatus.MENUNGGU_PENGIRIM,
    client_1.OrderStatus.SEDANG_DIKIRIM,
];
const getAuthenticatedAdmin = (req) => {
    if (!req.user) {
        throw new error_middleware_1.AppError("Silakan login terlebih dahulu.", 401);
    }
    if (req.user.activeRole !== client_1.Role.ADMIN) {
        throw new error_middleware_1.AppError("Akses ditolak. Fitur simulasi hanya tersedia untuk active role ADMIN.", 403);
    }
    return req.user;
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
const parseBoolean = (value, defaultValue = false) => {
    if (typeof value === "boolean")
        return value;
    if (typeof value === "string") {
        const cleanValue = value.trim().toLowerCase();
        if (cleanValue === "true")
            return true;
        if (cleanValue === "false")
            return false;
    }
    return defaultValue;
};
const parseSimulationDate = (value, fieldName = "simulationDate") => {
    if (!value) {
        throw new error_middleware_1.AppError(`${fieldName} wajib diisi.`, 400);
    }
    const parsedDate = new Date(String(value));
    if (Number.isNaN(parsedDate.getTime())) {
        throw new error_middleware_1.AppError(`${fieldName} tidak valid.`, 400);
    }
    return parsedDate;
};
const addDays = (date, days) => {
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + days);
    return nextDate;
};
const toNumber = (value) => {
    if (value === null || value === undefined)
        return 0;
    return Number(value);
};
const formatDate = (date) => {
    if (!date)
        return null;
    const parsedDate = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
        return null;
    }
    return parsedDate.toISOString();
};
const normalizeOrder = (order) => {
    return {
        ...order,
        subtotalAmount: toNumber(order.subtotalAmount),
        discountAmount: toNumber(order.discountAmount),
        deliveryFee: toNumber(order.deliveryFee),
        taxAmount: toNumber(order.taxAmount),
        totalAmount: toNumber(order.totalAmount),
    };
};
const normalizeDeliveryJob = (job) => {
    if (!job)
        return null;
    return {
        ...job,
        deliveryFee: toNumber(job.deliveryFee),
        driverEarning: toNumber(job.driverEarning),
    };
};
const getSettingValue = async (tx, key) => {
    const setting = await tx.systemSetting.findUnique({
        where: {
            key,
        },
        select: {
            value: true,
        },
    });
    return setting?.value || null;
};
const upsertSettingValue = async (tx, key, value) => {
    return tx.systemSetting.upsert({
        where: {
            key,
        },
        update: {
            value,
        },
        create: {
            key,
            value,
        },
    });
};
const getCurrentSimulationDate = async (tx) => {
    const settingValue = await getSettingValue(tx, SIMULATED_DATE_KEY);
    if (!settingValue) {
        return new Date();
    }
    const parsedDate = new Date(settingValue);
    if (Number.isNaN(parsedDate.getTime())) {
        return new Date();
    }
    return parsedDate;
};
const setCurrentSimulationDate = async (simulationDate) => {
    return prisma_1.default.$transaction(async (tx) => {
        await upsertSettingValue(tx, SIMULATED_DATE_KEY, simulationDate.toISOString());
        return simulationDate;
    });
};
const createOverdueOrderWhere = (simulationDate) => {
    return {
        status: {
            in: OVERDUE_ORDER_STATUSES,
        },
        deliveryDeadline: {
            lt: simulationDate,
        },
        overdueHandledAt: null,
    };
};
const restoreOrderStock = async (tx, orderId) => {
    const items = await tx.orderItem.findMany({
        where: {
            orderId,
            productId: {
                not: null,
            },
        },
        select: {
            productId: true,
            quantity: true,
        },
    });
    for (const item of items) {
        if (!item.productId)
            continue;
        const updatedProduct = await tx.product.update({
            where: {
                id: item.productId,
            },
            data: {
                stock: {
                    increment: item.quantity,
                },
            },
            select: {
                id: true,
                stock: true,
                status: true,
            },
        });
        if (updatedProduct.stock > 0 &&
            updatedProduct.status === client_1.ProductStatus.OUT_OF_STOCK) {
            await tx.product.update({
                where: {
                    id: updatedProduct.id,
                },
                data: {
                    status: client_1.ProductStatus.ACTIVE,
                },
            });
        }
    }
};
const refundOrderIfNeeded = async ({ tx, order, changedById, }) => {
    if (order.paymentStatus === client_1.PaymentStatus.REFUNDED) {
        return false;
    }
    const existingRefund = await tx.walletTransaction.findFirst({
        where: {
            orderId: order.id,
            type: client_1.WalletTransactionType.REFUND,
            status: client_1.WalletTransactionStatus.SUCCESS,
        },
        select: {
            id: true,
        },
    });
    if (existingRefund) {
        return false;
    }
    const paymentTransaction = await tx.walletTransaction.findFirst({
        where: {
            orderId: order.id,
            type: client_1.WalletTransactionType.PAYMENT,
            status: client_1.WalletTransactionStatus.SUCCESS,
        },
        select: {
            id: true,
        },
    });
    const shouldRefundWallet = order.paymentStatus === client_1.PaymentStatus.PAID &&
        (order.paymentMethod === "WALLET" || Boolean(paymentTransaction));
    if (!shouldRefundWallet) {
        return false;
    }
    const totalAmount = toNumber(order.totalAmount);
    const wallet = await tx.wallet.upsert({
        where: {
            userId: order.userId,
        },
        update: {},
        create: {
            userId: order.userId,
            balance: 0,
        },
    });
    await tx.wallet.update({
        where: {
            id: wallet.id,
        },
        data: {
            balance: {
                increment: totalAmount,
            },
        },
    });
    await tx.walletTransaction.create({
        data: {
            walletId: wallet.id,
            orderId: order.id,
            type: client_1.WalletTransactionType.REFUND,
            status: client_1.WalletTransactionStatus.SUCCESS,
            amount: totalAmount,
            description: `Auto refund karena pesanan #${order.id} melewati batas pengiriman. Diproses oleh admin ID ${changedById}.`,
        },
    });
    return true;
};
const processSingleOverdueOrder = async ({ orderId, simulationDate, adminId, }) => {
    return prisma_1.default.$transaction(async (tx) => {
        const order = await tx.order.findFirst({
            where: {
                id: orderId,
                status: {
                    in: OVERDUE_ORDER_STATUSES,
                },
                deliveryDeadline: {
                    lt: simulationDate,
                },
                overdueHandledAt: null,
            },
            include: {
                deliveryJob: true,
            },
        });
        if (!order) {
            return null;
        }
        await restoreOrderStock(tx, order.id);
        const wasRefunded = await refundOrderIfNeeded({
            tx,
            order,
            changedById: adminId,
        });
        await tx.deliveryJob.updateMany({
            where: {
                orderId: order.id,
                status: {
                    in: [client_1.DeliveryJobStatus.AVAILABLE, client_1.DeliveryJobStatus.TAKEN],
                },
            },
            data: {
                status: client_1.DeliveryJobStatus.CANCELLED,
                cancelledAt: simulationDate,
            },
        });
        const updatedOrder = await tx.order.update({
            where: {
                id: order.id,
            },
            data: {
                status: client_1.OrderStatus.DIKEMBALIKAN,
                paymentStatus: order.paymentStatus === client_1.PaymentStatus.PAID
                    ? client_1.PaymentStatus.REFUNDED
                    : order.paymentStatus,
                returnedAt: simulationDate,
                overdueHandledAt: simulationDate,
                statusHistories: {
                    create: {
                        oldStatus: order.status,
                        newStatus: client_1.OrderStatus.DIKEMBALIKAN,
                        note: `Auto return/refund karena pesanan melewati deadline pengiriman pada ${formatDate(order.deliveryDeadline)}.`,
                        changedById: adminId,
                    },
                },
            },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                store: {
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                    },
                },
                deliveryJob: true,
            },
        });
        return {
            order: normalizeOrder(updatedOrder),
            deliveryJob: normalizeDeliveryJob(updatedOrder.deliveryJob),
            wasRefunded,
        };
    });
};
const processOverdueOrdersInternal = async ({ simulationDate, adminId, }) => {
    const overdueOrders = await prisma_1.default.order.findMany({
        where: createOverdueOrderWhere(simulationDate),
        orderBy: {
            deliveryDeadline: "asc",
        },
        select: {
            id: true,
        },
    });
    const processedOrders = [];
    for (const order of overdueOrders) {
        const result = await processSingleOverdueOrder({
            orderId: order.id,
            simulationDate,
            adminId,
        });
        if (result) {
            processedOrders.push(result);
        }
    }
    await prisma_1.default.$transaction(async (tx) => {
        await upsertSettingValue(tx, LAST_OVERDUE_PROCESS_AT_KEY, new Date().toISOString());
    });
    return {
        simulationDate,
        checkedOrders: overdueOrders.length,
        processedOrders,
        processedCount: processedOrders.length,
        refundedCount: processedOrders.filter((item) => item.wasRefunded).length,
    };
};
const getSimulationStatus = async (req, res, next) => {
    try {
        getAuthenticatedAdmin(req);
        const result = await prisma_1.default.$transaction(async (tx) => {
            const simulationDate = await getCurrentSimulationDate(tx);
            const lastOverdueProcessAt = await getSettingValue(tx, LAST_OVERDUE_PROCESS_AT_KEY);
            const [overdueOrdersCount, activeOrdersCount, completedOrdersCount, returnedOrdersCount, deliveryJobsByStatus, ordersByDeliveryMethod,] = await Promise.all([
                tx.order.count({
                    where: createOverdueOrderWhere(simulationDate),
                }),
                tx.order.count({
                    where: {
                        status: {
                            in: OVERDUE_ORDER_STATUSES,
                        },
                    },
                }),
                tx.order.count({
                    where: {
                        status: client_1.OrderStatus.PESANAN_SELESAI,
                    },
                }),
                tx.order.count({
                    where: {
                        status: client_1.OrderStatus.DIKEMBALIKAN,
                    },
                }),
                tx.deliveryJob.groupBy({
                    by: ["status"],
                    _count: {
                        status: true,
                    },
                    orderBy: {
                        status: "asc",
                    },
                }),
                tx.order.groupBy({
                    by: ["deliveryMethod"],
                    _count: {
                        deliveryMethod: true,
                    },
                    orderBy: {
                        deliveryMethod: "asc",
                    },
                }),
            ]);
            return {
                simulationDate,
                lastOverdueProcessAt,
                overdueOrdersCount,
                activeOrdersCount,
                completedOrdersCount,
                returnedOrdersCount,
                deliveryJobsByStatus,
                ordersByDeliveryMethod,
            };
        });
        return res.status(200).json({
            success: true,
            message: "Status simulasi berhasil diambil.",
            data: {
                simulationDate: formatDate(result.simulationDate),
                lastOverdueProcessAt: result.lastOverdueProcessAt,
                overdueOrdersCount: result.overdueOrdersCount,
                activeOrdersCount: result.activeOrdersCount,
                completedOrdersCount: result.completedOrdersCount,
                returnedOrdersCount: result.returnedOrdersCount,
                deliveryJobsByStatus: result.deliveryJobsByStatus,
                ordersByDeliveryMethod: result.ordersByDeliveryMethod,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getSimulationStatus = getSimulationStatus;
const setSimulationDate = async (req, res, next) => {
    try {
        const admin = getAuthenticatedAdmin(req);
        const simulationDate = parseSimulationDate(req.body.simulationDate || req.body.date, "simulationDate");
        const shouldProcessOverdue = parseBoolean(req.body.processOverdue, false);
        const savedDate = await setCurrentSimulationDate(simulationDate);
        let overdueResult = null;
        if (shouldProcessOverdue) {
            overdueResult = await processOverdueOrdersInternal({
                simulationDate: savedDate,
                adminId: admin.id,
            });
        }
        return res.status(200).json({
            success: true,
            message: "Tanggal simulasi berhasil diperbarui.",
            data: {
                simulationDate: formatDate(savedDate),
                overdueResult: overdueResult
                    ? {
                        checkedOrders: overdueResult.checkedOrders,
                        processedCount: overdueResult.processedCount,
                        refundedCount: overdueResult.refundedCount,
                        processedOrders: overdueResult.processedOrders,
                    }
                    : null,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.setSimulationDate = setSimulationDate;
const advanceSimulationDate = async (req, res, next) => {
    try {
        const admin = getAuthenticatedAdmin(req);
        const days = parsePositiveInt(req.body.days, 1, 365);
        const shouldProcessOverdue = parseBoolean(req.body.processOverdue, true);
        const currentDate = await prisma_1.default.$transaction(async (tx) => {
            return getCurrentSimulationDate(tx);
        });
        const nextDate = addDays(currentDate, days);
        const savedDate = await setCurrentSimulationDate(nextDate);
        let overdueResult = null;
        if (shouldProcessOverdue) {
            overdueResult = await processOverdueOrdersInternal({
                simulationDate: savedDate,
                adminId: admin.id,
            });
        }
        return res.status(200).json({
            success: true,
            message: `Simulasi berhasil dimajukan ${days} hari.`,
            data: {
                previousSimulationDate: formatDate(currentDate),
                simulationDate: formatDate(savedDate),
                days,
                overdueResult: overdueResult
                    ? {
                        checkedOrders: overdueResult.checkedOrders,
                        processedCount: overdueResult.processedCount,
                        refundedCount: overdueResult.refundedCount,
                        processedOrders: overdueResult.processedOrders,
                    }
                    : null,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.advanceSimulationDate = advanceSimulationDate;
const runNextDaySimulation = async (req, res, next) => {
    try {
        const admin = getAuthenticatedAdmin(req);
        const currentDate = await prisma_1.default.$transaction(async (tx) => {
            return getCurrentSimulationDate(tx);
        });
        const nextDate = addDays(currentDate, 1);
        const savedDate = await setCurrentSimulationDate(nextDate);
        const overdueResult = await processOverdueOrdersInternal({
            simulationDate: savedDate,
            adminId: admin.id,
        });
        return res.status(200).json({
            success: true,
            message: "Simulasi next day berhasil dijalankan.",
            data: {
                previousSimulationDate: formatDate(currentDate),
                simulationDate: formatDate(savedDate),
                checkedOrders: overdueResult.checkedOrders,
                processedCount: overdueResult.processedCount,
                refundedCount: overdueResult.refundedCount,
                processedOrders: overdueResult.processedOrders,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.runNextDaySimulation = runNextDaySimulation;
const processOverdueOrders = async (req, res, next) => {
    try {
        const admin = getAuthenticatedAdmin(req);
        const simulationDateFromBody = req.body.simulationDate || req.body.date;
        const simulationDate = simulationDateFromBody
            ? parseSimulationDate(simulationDateFromBody, "simulationDate")
            : await prisma_1.default.$transaction(async (tx) => getCurrentSimulationDate(tx));
        const shouldSaveSimulationDate = parseBoolean(req.body.saveSimulationDate, false);
        if (shouldSaveSimulationDate) {
            await setCurrentSimulationDate(simulationDate);
        }
        const overdueResult = await processOverdueOrdersInternal({
            simulationDate,
            adminId: admin.id,
        });
        return res.status(200).json({
            success: true,
            message: "Proses overdue order berhasil dijalankan.",
            data: {
                simulationDate: formatDate(simulationDate),
                checkedOrders: overdueResult.checkedOrders,
                processedCount: overdueResult.processedCount,
                refundedCount: overdueResult.refundedCount,
                processedOrders: overdueResult.processedOrders,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.processOverdueOrders = processOverdueOrders;
const resetSimulationDate = async (req, res, next) => {
    try {
        getAuthenticatedAdmin(req);
        const now = new Date();
        const savedDate = await setCurrentSimulationDate(now);
        return res.status(200).json({
            success: true,
            message: "Tanggal simulasi berhasil di-reset ke tanggal saat ini.",
            data: {
                simulationDate: formatDate(savedDate),
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.resetSimulationDate = resetSimulationDate;
