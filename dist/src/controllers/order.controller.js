"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestReturnOrder = exports.markMyOrderAsCompleted = exports.updatePaymentStatus = exports.updateOrderStatus = exports.getSellerOrderDetail = exports.getSellerOrders = exports.getMyOrderDetail = exports.getMyOrders = exports.checkout = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const error_middleware_1 = require("../middleware/error.middleware");
const sanitize_1 = require("../utils/sanitize");
const DEFAULT_PPN_RATE = 0.12;
const DEFAULT_DELIVERY_FEES = {
    [client_1.DeliveryMethod.INSTANT]: 25000,
    [client_1.DeliveryMethod.NEXT_DAY]: 15000,
    [client_1.DeliveryMethod.REGULAR]: 10000,
};
const DELIVERY_DEADLINE_DAYS = {
    [client_1.DeliveryMethod.INSTANT]: 1,
    [client_1.DeliveryMethod.NEXT_DAY]: 2,
    [client_1.DeliveryMethod.REGULAR]: 4,
};
const getAuthenticatedUser = (req) => {
    if (!req.user) {
        throw new error_middleware_1.AppError("Silakan login terlebih dahulu.", 401);
    }
    return req.user;
};
const ensureActiveRole = (req, role) => {
    const user = getAuthenticatedUser(req);
    if (user.activeRole !== role) {
        throw new error_middleware_1.AppError(`Akses ditolak. Fitur ini hanya tersedia untuk active role ${role}.`, 403);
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
    return Number(value);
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
const getStorePickupAddress = (store) => {
    return getFirstText(store?.address, "Alamat toko belum tersedia");
};
const addDays = (date, days) => {
    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + days);
    return nextDate;
};
const generateOrderNumber = () => {
    const now = new Date();
    const datePart = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
    ].join("");
    const timePart = [
        String(now.getHours()).padStart(2, "0"),
        String(now.getMinutes()).padStart(2, "0"),
        String(now.getSeconds()).padStart(2, "0"),
    ].join("");
    const randomPart = Math.floor(1000 + Math.random() * 9000);
    return `SEA-${datePart}-${timePart}-${randomPart}`;
};
const normalizeDiscountCode = (value) => {
    const code = String(value || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
    if (!code)
        return null;
    if (code.length > 100) {
        throw new error_middleware_1.AppError("Kode diskon maksimal 100 karakter.", 400);
    }
    if (!/^[A-Z0-9_-]+$/.test(code)) {
        throw new error_middleware_1.AppError("Kode diskon hanya boleh berisi huruf, angka, underscore, atau strip.", 400);
    }
    return code;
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
const parseDeliveryMethod = (value) => {
    const deliveryMethod = String(value || client_1.DeliveryMethod.REGULAR)
        .trim()
        .toUpperCase();
    if (!Object.values(client_1.DeliveryMethod).includes(deliveryMethod)) {
        throw new error_middleware_1.AppError("Metode pengiriman tidak valid.", 400);
    }
    return deliveryMethod;
};
const parsePaymentMethod = (value) => {
    const paymentMethod = String(value || "WALLET")
        .trim()
        .toUpperCase();
    const allowedPaymentMethods = ["WALLET", "COD", "TRANSFER"];
    if (!allowedPaymentMethods.includes(paymentMethod)) {
        throw new error_middleware_1.AppError("Metode pembayaran tidak valid. Gunakan WALLET, COD, atau TRANSFER.", 400);
    }
    return paymentMethod;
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
    return roundMoney(discountAmount);
};
const getNumberSetting = async (tx, key, fallbackValue) => {
    const setting = await tx.systemSetting.findUnique({
        where: { key },
        select: { value: true },
    });
    if (!setting)
        return fallbackValue;
    const parsed = Number(setting.value);
    if (!Number.isFinite(parsed))
        return fallbackValue;
    return parsed;
};
const getCurrentBusinessDate = async (tx) => {
    const setting = await tx.systemSetting.findUnique({
        where: { key: "SIMULATED_DATE" },
        select: { value: true },
    });
    if (!setting)
        return new Date();
    const date = new Date(setting.value);
    if (Number.isNaN(date.getTime())) {
        return new Date();
    }
    return date;
};
const orderInclude = {
    user: {
        select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            address: true,
            role: true,
            activeRole: true,
        },
    },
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
        include: {
            product: {
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    imageUrl: true,
                    status: true,
                },
            },
        },
    },
    voucher: {
        select: {
            id: true,
            code: true,
            name: true,
            discountType: true,
            discountValue: true,
            maxDiscount: true,
            minPurchase: true,
        },
    },
    promo: {
        select: {
            id: true,
            code: true,
            name: true,
            discountType: true,
            discountValue: true,
            maxDiscount: true,
            minPurchase: true,
        },
    },
    discountUsage: true,
    deliveryJob: {
        include: {
            driver: { select: { id: true, name: true, email: true, phone: true } },
        },
    },
    walletTransactions: {
        orderBy: { createdAt: "desc" },
        select: {
            id: true,
            type: true,
            status: true,
            amount: true,
            description: true,
            createdAt: true,
            updatedAt: true,
        },
    },
    statusHistories: {
        orderBy: { createdAt: "desc" },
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
};
const normalizeOrder = (order) => {
    const subtotalAmount = toNumber(order.subtotalAmount);
    const discountAmount = toNumber(order.discountAmount);
    const deliveryFee = toNumber(order.deliveryFee);
    const taxAmount = toNumber(order.taxAmount);
    const totalAmount = toNumber(order.totalAmount);
    return {
        ...order,
        userName: order.user?.name || order.userName,
        storeName: order.store?.name || order.storeName,
        storeAddress: getFirstText(order.store?.address, order.storeAddress, order.deliveryJob?.pickupAddress, "Alamat toko belum tersedia"),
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
            imageUrl: item.productImage || item.product?.imageUrl,
        })),
        voucher: order.voucher
            ? {
                ...order.voucher,
                discountValue: toNumber(order.voucher.discountValue),
                maxDiscount: order.voucher.maxDiscount === null
                    ? null
                    : toNumber(order.voucher.maxDiscount),
                minPurchase: toNumber(order.voucher.minPurchase),
            }
            : null,
        promo: order.promo
            ? {
                ...order.promo,
                discountValue: toNumber(order.promo.discountValue),
                maxDiscount: order.promo.maxDiscount === null
                    ? null
                    : toNumber(order.promo.maxDiscount),
                minPurchase: toNumber(order.promo.minPurchase),
            }
            : null,
        deliveryJob: order.deliveryJob
            ? {
                ...order.deliveryJob,
                pickupAddress: getFirstText(order.deliveryJob.pickupAddress, order.store?.address, "Alamat toko belum tersedia"),
                storeAddress: getFirstText(order.deliveryJob.pickupAddress, order.store?.address, "Alamat toko belum tersedia"),
                deliveryFee: toNumber(order.deliveryJob.deliveryFee),
                driverEarning: toNumber(order.deliveryJob.driverEarning),
            }
            : null,
        walletTransactions: order.walletTransactions?.map((transaction) => ({
            ...transaction,
            amount: toNumber(transaction.amount),
        })),
        discountUsage: order.discountUsage
            ? {
                ...order.discountUsage,
                discountAmount: toNumber(order.discountUsage.discountAmount),
            }
            : null,
    };
};
const normalizeOrderSummary = (order) => {
    const subtotalAmount = toNumber(order.subtotalAmount);
    const discountAmount = toNumber(order.discountAmount);
    const deliveryFee = toNumber(order.deliveryFee);
    const taxAmount = toNumber(order.taxAmount);
    const totalAmount = toNumber(order.totalAmount);
    return {
        ...order,
        userName: order.user?.name || order.userName,
        storeName: order.store?.name || order.storeName,
        storeAddress: getFirstText(order.store?.address, order.storeAddress, "Alamat toko belum tersedia"),
        subtotalAmount,
        discountAmount,
        deliveryFee,
        taxAmount,
        totalAmount,
        /** * Alias untuk frontend lama. */ subtotal: subtotalAmount,
        tax: taxAmount,
        total: totalAmount,
    };
};
const validateOrderStatusTransition = (currentStatus, newStatus) => {
    if (currentStatus === newStatus) {
        return;
    }
    const allowedTransitions = {
        [client_1.OrderStatus.SEDANG_DIKEMAS]: [
            client_1.OrderStatus.MENUNGGU_PENGIRIM,
            client_1.OrderStatus.DIKEMBALIKAN,
        ],
        [client_1.OrderStatus.MENUNGGU_PENGIRIM]: [
            client_1.OrderStatus.SEDANG_DIKIRIM,
            client_1.OrderStatus.DIKEMBALIKAN,
        ],
        [client_1.OrderStatus.SEDANG_DIKIRIM]: [
            client_1.OrderStatus.PESANAN_SELESAI,
            client_1.OrderStatus.DIKEMBALIKAN,
        ],
        [client_1.OrderStatus.PESANAN_SELESAI]: [client_1.OrderStatus.DIKEMBALIKAN],
        [client_1.OrderStatus.DIKEMBALIKAN]: [],
    };
    if (!allowedTransitions[currentStatus].includes(newStatus)) {
        throw new error_middleware_1.AppError(`Status pesanan tidak bisa diubah dari ${currentStatus} ke ${newStatus}.`, 400);
    }
};
const getSellerStore = async (sellerId) => {
    const store = await prisma_1.default.store.findUnique({
        where: { sellerId },
        select: { id: true, name: true, slug: true, status: true, address: true },
    });
    if (!store) {
        throw new error_middleware_1.AppError("Seller belum memiliki toko.", 404);
    }
    return store;
};
const resolveShippingAddress = async ({ tx, userId, addressId, shippingAddress, }) => {
    if (addressId !== undefined && addressId !== null && addressId !== "") {
        const parsedAddressId = parseIdParam(addressId, "Address ID");
        const address = await tx.buyerAddress.findFirst({
            where: { id: parsedAddressId, userId },
        });
        if (!address) {
            throw new error_middleware_1.AppError("Alamat pengiriman tidak ditemukan.", 404);
        }
        return [
            address.receiverName,
            address.receiverPhone,
            address.fullAddress,
            address.city,
            address.province,
            address.postalCode,
        ]
            .filter(Boolean)
            .join(", ");
    }
    const cleanShippingAddress = (0, sanitize_1.sanitizeText)(shippingAddress, {
        maxLength: 1000,
        trim: true,
        allowNewLines: true,
    });
    if (cleanShippingAddress) {
        return cleanShippingAddress;
    }
    const defaultAddress = await tx.buyerAddress.findFirst({
        where: { userId, isDefault: true },
    });
    if (defaultAddress) {
        return [
            defaultAddress.receiverName,
            defaultAddress.receiverPhone,
            defaultAddress.fullAddress,
            defaultAddress.city,
            defaultAddress.province,
            defaultAddress.postalCode,
        ]
            .filter(Boolean)
            .join(", ");
    }
    throw new error_middleware_1.AppError("Alamat pengiriman wajib diisi atau pilih addressId yang valid.", 400);
};
const applyDiscount = async ({ tx, code, sourceType, subtotal, }) => {
    if (!code) {
        return {
            sourceType: null,
            code: null,
            discountAmount: 0,
            voucherId: null,
            promoId: null,
        };
    }
    const now = new Date();
    if (!sourceType || sourceType === client_1.DiscountSourceType.VOUCHER) {
        const voucher = await tx.voucher.findUnique({ where: { code } });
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
            if (subtotal < Number(voucher.minPurchase)) {
                throw new error_middleware_1.AppError(`Minimal pembelian untuk voucher ini adalah Rp${Number(voucher.minPurchase).toLocaleString("id-ID")}.`, 400);
            }
            const discountAmount = calculateDiscountAmount({
                subtotal,
                discountType: voucher.discountType,
                discountValue: voucher.discountValue,
                maxDiscount: voucher.maxDiscount,
            });
            return {
                sourceType: client_1.DiscountSourceType.VOUCHER,
                code: voucher.code,
                discountAmount,
                voucherId: voucher.id,
                promoId: null,
            };
        }
    }
    if (!sourceType || sourceType === client_1.DiscountSourceType.PROMO) {
        const promo = await tx.promo.findUnique({ where: { code } });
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
            if (subtotal < Number(promo.minPurchase)) {
                throw new error_middleware_1.AppError(`Minimal pembelian untuk promo ini adalah Rp${Number(promo.minPurchase).toLocaleString("id-ID")}.`, 400);
            }
            const discountAmount = calculateDiscountAmount({
                subtotal,
                discountType: promo.discountType,
                discountValue: promo.discountValue,
                maxDiscount: promo.maxDiscount,
            });
            return {
                sourceType: client_1.DiscountSourceType.PROMO,
                code: promo.code,
                discountAmount,
                voucherId: null,
                promoId: promo.id,
            };
        }
    }
    throw new error_middleware_1.AppError("Kode diskon tidak ditemukan.", 404);
};
const consumeDiscountUsage = async ({ tx, userId, orderId, discount, }) => {
    if (!discount.code || !discount.sourceType || discount.discountAmount <= 0) {
        return;
    }
    if (discount.sourceType === client_1.DiscountSourceType.VOUCHER &&
        discount.voucherId) {
        const voucherUpdate = await tx.voucher.updateMany({
            where: { id: discount.voucherId, remainingUsage: { gt: 0 } },
            data: { remainingUsage: { decrement: 1 } },
        });
        if (voucherUpdate.count === 0) {
            throw new error_middleware_1.AppError("Voucher sudah habis digunakan.", 400);
        }
    }
    if (discount.sourceType === client_1.DiscountSourceType.PROMO && discount.promoId) {
        const promo = await tx.promo.findUnique({
            where: { id: discount.promoId },
            select: { usageLimit: true, usedCount: true },
        });
        if (!promo) {
            throw new error_middleware_1.AppError("Promo tidak ditemukan.", 404);
        }
        if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
            throw new error_middleware_1.AppError("Promo sudah mencapai batas penggunaan.", 400);
        }
        await tx.promo.update({
            where: { id: discount.promoId },
            data: { usedCount: { increment: 1 } },
        });
    }
    await tx.discountUsage.create({
        data: {
            userId,
            orderId,
            sourceType: discount.sourceType,
            code: discount.code,
            discountAmount: discount.discountAmount,
            voucherId: discount.voucherId,
            promoId: discount.promoId,
        },
    });
};
const restoreOrderStock = async (tx, orderId) => {
    const items = await tx.orderItem.findMany({
        where: { orderId, productId: { not: null } },
        select: { productId: true, quantity: true },
    });
    for (const item of items) {
        if (!item.productId)
            continue;
        const updatedProduct = await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.quantity } },
            select: { id: true, stock: true, status: true },
        });
        if (updatedProduct.stock > 0 &&
            updatedProduct.status === client_1.ProductStatus.OUT_OF_STOCK) {
            await tx.product.update({
                where: { id: updatedProduct.id },
                data: { status: client_1.ProductStatus.ACTIVE },
            });
        }
    }
};
const refundOrderIfNeeded = async ({ tx, order, changedById, }) => {
    if (order.paymentStatus === client_1.PaymentStatus.REFUNDED) {
        return;
    }
    const existingRefund = await tx.walletTransaction.findFirst({
        where: {
            orderId: order.id,
            type: client_1.WalletTransactionType.REFUND,
            status: client_1.WalletTransactionStatus.SUCCESS,
        },
        select: { id: true },
    });
    if (existingRefund) {
        return;
    }
    const paymentTransaction = await tx.walletTransaction.findFirst({
        where: {
            orderId: order.id,
            type: client_1.WalletTransactionType.PAYMENT,
            status: client_1.WalletTransactionStatus.SUCCESS,
        },
        select: { id: true },
    });
    const shouldRefundWallet = order.paymentStatus === client_1.PaymentStatus.PAID &&
        (order.paymentMethod === "WALLET" || Boolean(paymentTransaction));
    if (!shouldRefundWallet) {
        return;
    }
    const totalAmount = toNumber(order.totalAmount);
    const wallet = await tx.wallet.upsert({
        where: { userId: order.userId },
        update: {},
        create: { userId: order.userId, balance: 0 },
    });
    await tx.wallet.update({
        where: { id: wallet.id },
        data: { balance: { increment: totalAmount } },
    });
    await tx.walletTransaction.create({
        data: {
            walletId: wallet.id,
            orderId: order.id,
            type: client_1.WalletTransactionType.REFUND,
            status: client_1.WalletTransactionStatus.SUCCESS,
            amount: totalAmount,
            description: `Refund pesanan #${order.id}. Diproses oleh user ID ${changedById}.`,
        },
    });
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
        await tx.deliveryJob.update({
            where: { orderId },
            data: { status: client_1.DeliveryJobStatus.COMPLETED, completedAt: new Date() },
        });
    }
};
const groupCartItemsByStore = (items) => {
    const groups = new Map();
    for (const item of items) {
        const storeId = Number(item.product.storeId);
        const price = Number(item.product.price);
        const itemSubtotal = price * item.quantity;
        const currentGroup = groups.get(storeId);
        if (currentGroup) {
            currentGroup.items.push(item);
            currentGroup.subtotalAmount += itemSubtotal;
            continue;
        }
        groups.set(storeId, {
            storeId,
            store: item.product.store,
            items: [item],
            subtotalAmount: itemSubtotal,
        });
    }
    return Array.from(groups.values()).map((group) => ({
        ...group,
        subtotalAmount: roundMoney(group.subtotalAmount),
    }));
};
const allocateDiscountByStore = ({ groups, totalDiscount, cartSubtotal, }) => {
    const allocation = new Map();
    if (totalDiscount <= 0 || cartSubtotal <= 0 || groups.length === 0) {
        groups.forEach((group) => allocation.set(group.storeId, 0));
        return allocation;
    }
    let remainingDiscount = totalDiscount;
    groups.forEach((group, index) => {
        if (index === groups.length - 1) {
            const lastDiscount = Math.min(remainingDiscount, group.subtotalAmount);
            allocation.set(group.storeId, roundMoney(lastDiscount));
            return;
        }
        const proportionalDiscount = roundMoney((group.subtotalAmount / cartSubtotal) * totalDiscount);
        const discountForStore = Math.min(proportionalDiscount, remainingDiscount, group.subtotalAmount);
        allocation.set(group.storeId, discountForStore);
        remainingDiscount -= discountForStore;
    });
    return allocation;
};
const checkout = async (req, res, next) => {
    try {
        const user = ensureActiveRole(req, client_1.Role.USER);
        const { addressId, shippingAddress, paymentMethod, deliveryMethod, discountCode, discountSourceType, sourceType, notes, } = req.body;
        const parsedDeliveryMethod = parseDeliveryMethod(deliveryMethod);
        const parsedPaymentMethod = parsePaymentMethod(paymentMethod);
        const parsedDiscountCode = normalizeDiscountCode(discountCode);
        const parsedDiscountSourceType = parseDiscountSourceType(discountSourceType || sourceType);
        const cleanNotes = (0, sanitize_1.sanitizeNullableText)(notes, {
            maxLength: 500,
            trim: true,
            allowNewLines: true,
        });
        const createdOrders = await prisma_1.default.$transaction(async (tx) => {
            const cart = await tx.cart.findUnique({
                where: { userId: user.id },
                include: {
                    items: { include: { product: { include: { store: true } } } },
                },
            });
            if (!cart || cart.items.length === 0) {
                throw new error_middleware_1.AppError("Cart masih kosong.", 400);
            }
            const cleanShippingAddress = await resolveShippingAddress({
                tx,
                userId: user.id,
                addressId,
                shippingAddress,
            });
            for (const item of cart.items) {
                if (item.product.status !== client_1.ProductStatus.ACTIVE) {
                    throw new error_middleware_1.AppError(`Produk ${item.product.name} sedang tidak aktif.`, 400);
                }
                if (item.product.store.status !== client_1.StoreStatus.ACTIVE) {
                    throw new error_middleware_1.AppError(`Toko dari produk ${item.product.name} sedang tidak aktif.`, 400);
                }
                if (item.product.stock < item.quantity) {
                    throw new error_middleware_1.AppError(`Stok produk ${item.product.name} tidak mencukupi. Stok tersedia hanya ${item.product.stock}.`, 400);
                }
            }
            const storeGroups = groupCartItemsByStore(cart.items);
            if (storeGroups.length === 0) {
                throw new error_middleware_1.AppError("Cart tidak memiliki produk valid.", 400);
            }
            const cartSubtotalAmount = roundMoney(storeGroups.reduce((sum, group) => sum + group.subtotalAmount, 0));
            const deliveryFeePerStore = roundMoney(await getNumberSetting(tx, `DELIVERY_FEE_${parsedDeliveryMethod}`, DEFAULT_DELIVERY_FEES[parsedDeliveryMethod]));
            const ppnRate = await getNumberSetting(tx, "PPN_RATE", DEFAULT_PPN_RATE);
            const discount = await applyDiscount({
                tx,
                code: parsedDiscountCode,
                sourceType: parsedDiscountSourceType,
                subtotal: cartSubtotalAmount,
            });
            const discountAllocation = allocateDiscountByStore({
                groups: storeGroups,
                totalDiscount: discount.discountAmount,
                cartSubtotal: cartSubtotalAmount,
            });
            const currentBusinessDate = await getCurrentBusinessDate(tx);
            const deliveryDeadline = addDays(currentBusinessDate, DELIVERY_DEADLINE_DAYS[parsedDeliveryMethod]);
            const orderCalculations = storeGroups.map((group) => {
                const discountAmount = discountAllocation.get(group.storeId) || 0;
                const afterDiscountAmount = roundMoney(group.subtotalAmount - discountAmount);
                const taxAmount = roundMoney(afterDiscountAmount * ppnRate);
                const totalAmount = roundMoney(afterDiscountAmount + deliveryFeePerStore + taxAmount);
                return {
                    group,
                    subtotalAmount: group.subtotalAmount,
                    discountAmount,
                    taxAmount,
                    deliveryFee: deliveryFeePerStore,
                    totalAmount,
                };
            });
            const grandTotalAmount = orderCalculations.reduce((sum, calculation) => sum + calculation.totalAmount, 0);
            let paymentStatus = client_1.PaymentStatus.PENDING;
            let paidAt = null;
            if (parsedPaymentMethod === "WALLET") {
                const wallet = await tx.wallet.upsert({
                    where: { userId: user.id },
                    update: {},
                    create: { userId: user.id, balance: 0 },
                });
                const walletUpdate = await tx.wallet.updateMany({
                    where: { id: wallet.id, balance: { gte: grandTotalAmount } },
                    data: { balance: { decrement: grandTotalAmount } },
                });
                if (walletUpdate.count === 0) {
                    throw new error_middleware_1.AppError(`Saldo wallet tidak mencukupi. Total pembayaran Rp${grandTotalAmount.toLocaleString("id-ID")}.`, 400);
                }
                paymentStatus = client_1.PaymentStatus.PAID;
                paidAt = new Date();
            }
            const createdOrderIds = [];
            for (const calculation of orderCalculations) {
                const { group } = calculation;
                const order = await tx.order.create({
                    data: {
                        orderNumber: generateOrderNumber(),
                        userId: user.id,
                        storeId: group.storeId,
                        status: client_1.OrderStatus.SEDANG_DIKEMAS,
                        paymentStatus,
                        paymentMethod: parsedPaymentMethod,
                        subtotalAmount: calculation.subtotalAmount,
                        discountAmount: calculation.discountAmount,
                        deliveryFee: calculation.deliveryFee,
                        taxAmount: calculation.taxAmount,
                        totalAmount: calculation.totalAmount,
                        deliveryMethod: parsedDeliveryMethod,
                        shippingAddress: cleanShippingAddress,
                        notes: cleanNotes,
                        discountCode: discount.code,
                        voucherId: discount.voucherId,
                        promoId: discount.promoId,
                        deliveryDeadline,
                        paidAt,
                        items: {
                            create: group.items.map((item) => {
                                const price = Number(item.product.price);
                                const itemSubtotal = price * item.quantity;
                                return {
                                    productId: item.productId,
                                    productName: item.product.name,
                                    productImage: item.product.imageUrl,
                                    price,
                                    quantity: item.quantity,
                                    subtotal: itemSubtotal,
                                };
                            }),
                        },
                        statusHistories: {
                            create: {
                                oldStatus: null,
                                newStatus: client_1.OrderStatus.SEDANG_DIKEMAS,
                                note: storeGroups.length > 1
                                    ? "Pesanan dibuat dari checkout multi-toko."
                                    : "Pesanan dibuat melalui checkout.",
                                changedById: user.id,
                            },
                        },
                    },
                });
                createdOrderIds.push(order.id);
                if (parsedPaymentMethod === "WALLET") {
                    const wallet = await tx.wallet.findUniqueOrThrow({
                        where: { userId: user.id },
                    });
                    await tx.walletTransaction.create({
                        data: {
                            walletId: wallet.id,
                            orderId: order.id,
                            type: client_1.WalletTransactionType.PAYMENT,
                            status: client_1.WalletTransactionStatus.SUCCESS,
                            amount: calculation.totalAmount,
                            description: `Pembayaran pesanan ${order.orderNumber}.`,
                        },
                    });
                }
            }
            const firstOrderId = createdOrderIds[0];
            if (firstOrderId) {
                await consumeDiscountUsage({
                    tx,
                    userId: user.id,
                    orderId: firstOrderId,
                    discount,
                });
            }
            for (const item of cart.items) {
                const stockUpdate = await tx.product.updateMany({
                    where: {
                        id: item.productId,
                        status: client_1.ProductStatus.ACTIVE,
                        stock: { gte: item.quantity },
                    },
                    data: { stock: { decrement: item.quantity } },
                });
                if (stockUpdate.count === 0) {
                    throw new error_middleware_1.AppError(`Stok produk ${item.product.name} tidak mencukupi.`, 400);
                }
                const updatedProduct = await tx.product.findUnique({
                    where: { id: item.productId },
                    select: { id: true, stock: true },
                });
                if (updatedProduct && updatedProduct.stock <= 0) {
                    await tx.product.update({
                        where: { id: updatedProduct.id },
                        data: { status: client_1.ProductStatus.OUT_OF_STOCK },
                    });
                }
            }
            await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
            await tx.cart.update({ where: { id: cart.id }, data: { storeId: null } });
            const fullOrders = await tx.order.findMany({
                where: { id: { in: createdOrderIds } },
                orderBy: { createdAt: "asc" },
                include: orderInclude,
            });
            return fullOrders;
        });
        const normalizedOrders = createdOrders.map(normalizeOrder);
        const firstOrder = normalizedOrders[0] || null;
        return res.status(201).json({
            success: true,
            message: normalizedOrders.length > 1
                ? `Checkout berhasil. ${normalizedOrders.length} pesanan berhasil dibuat dari beberapa toko.`
                : "Checkout berhasil. Pesanan berhasil dibuat.",
            data: normalizedOrders.length === 1
                ? firstOrder
                : {
                    order: firstOrder,
                    orders: normalizedOrders,
                    totalOrders: normalizedOrders.length,
                    totalAmount: normalizedOrders.reduce((sum, order) => sum + toNumber(order.totalAmount), 0),
                },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.checkout = checkout;
const getMyOrders = async (req, res, next) => {
    try {
        const user = ensureActiveRole(req, client_1.Role.USER);
        const { page, limit, skip } = getPagination(req);
        const { status, paymentStatus, deliveryMethod } = req.query;
        const where = { userId: user.id };
        if (status) {
            if (!isValidEnumValue(client_1.OrderStatus, status)) {
                throw new error_middleware_1.AppError("Status pesanan tidak valid.", 400);
            }
            where.status = status;
        }
        if (paymentStatus) {
            if (!isValidEnumValue(client_1.PaymentStatus, paymentStatus)) {
                throw new error_middleware_1.AppError("Status pembayaran tidak valid.", 400);
            }
            where.paymentStatus = paymentStatus;
        }
        if (deliveryMethod) {
            if (!isValidEnumValue(client_1.DeliveryMethod, deliveryMethod)) {
                throw new error_middleware_1.AppError("Metode pengiriman tidak valid.", 400);
            }
            where.deliveryMethod = deliveryMethod;
        }
        const [orders, total] = await prisma_1.default.$transaction([
            prisma_1.default.order.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: {
                    user: { select: { id: true, name: true, email: true, phone: true } },
                    store: {
                        select: {
                            id: true,
                            name: true,
                            slug: true,
                            logoUrl: true,
                            address: true,
                        },
                    },
                    deliveryJob: { select: { id: true, status: true, driverId: true } },
                    _count: { select: { items: true } },
                },
            }),
            prisma_1.default.order.count({ where }),
        ]);
        return res.status(200).json({
            success: true,
            message: "Data pesanan berhasil diambil.",
            data: orders.map(normalizeOrderSummary),
            meta: createPaginationMeta(page, limit, total),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyOrders = getMyOrders;
const getMyOrderDetail = async (req, res, next) => {
    try {
        const user = ensureActiveRole(req, client_1.Role.USER);
        const orderId = parseIdParam(req.params.id, "Order ID");
        const order = await prisma_1.default.order.findFirst({
            where: { id: orderId, userId: user.id },
            include: orderInclude,
        });
        if (!order) {
            throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
        }
        return res.status(200).json({
            success: true,
            message: "Detail pesanan berhasil diambil.",
            data: normalizeOrder(order),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyOrderDetail = getMyOrderDetail;
const getSellerOrders = async (req, res, next) => {
    try {
        const seller = ensureActiveRole(req, client_1.Role.SELLER);
        const { page, limit, skip } = getPagination(req);
        const { status, paymentStatus, deliveryMethod } = req.query;
        const store = await getSellerStore(seller.id);
        const where = { storeId: store.id };
        if (status) {
            if (!isValidEnumValue(client_1.OrderStatus, status)) {
                throw new error_middleware_1.AppError("Status pesanan tidak valid.", 400);
            }
            where.status = status;
        }
        if (paymentStatus) {
            if (!isValidEnumValue(client_1.PaymentStatus, paymentStatus)) {
                throw new error_middleware_1.AppError("Status pembayaran tidak valid.", 400);
            }
            where.paymentStatus = paymentStatus;
        }
        if (deliveryMethod) {
            if (!isValidEnumValue(client_1.DeliveryMethod, deliveryMethod)) {
                throw new error_middleware_1.AppError("Metode pengiriman tidak valid.", 400);
            }
            where.deliveryMethod = deliveryMethod;
        }
        const [orders, total] = await prisma_1.default.$transaction([
            prisma_1.default.order.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: "desc" },
                include: {
                    user: { select: { id: true, name: true, email: true, phone: true } },
                    store: {
                        select: {
                            id: true,
                            name: true,
                            slug: true,
                            logoUrl: true,
                            address: true,
                        },
                    },
                    deliveryJob: { select: { id: true, status: true, driverId: true } },
                    _count: { select: { items: true } },
                },
            }),
            prisma_1.default.order.count({ where }),
        ]);
        return res.status(200).json({
            success: true,
            message: "Data pesanan toko berhasil diambil.",
            data: orders.map(normalizeOrderSummary),
            meta: createPaginationMeta(page, limit, total),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getSellerOrders = getSellerOrders;
const getSellerOrderDetail = async (req, res, next) => {
    try {
        const seller = ensureActiveRole(req, client_1.Role.SELLER);
        const orderId = parseIdParam(req.params.id, "Order ID");
        const store = await getSellerStore(seller.id);
        const order = await prisma_1.default.order.findFirst({
            where: { id: orderId, storeId: store.id },
            include: orderInclude,
        });
        if (!order) {
            throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
        }
        return res.status(200).json({
            success: true,
            message: "Detail pesanan toko berhasil diambil.",
            data: normalizeOrder(order),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getSellerOrderDetail = getSellerOrderDetail;
const updateOrderStatus = async (req, res, next) => {
    try {
        const seller = ensureActiveRole(req, client_1.Role.SELLER);
        const orderId = parseIdParam(req.params.id, "Order ID");
        const { status, note } = req.body;
        if (!isValidEnumValue(client_1.OrderStatus, status)) {
            throw new error_middleware_1.AppError("Status pesanan tidak valid.", 400);
        }
        if (status !== client_1.OrderStatus.MENUNGGU_PENGIRIM &&
            status !== client_1.OrderStatus.DIKEMBALIKAN) {
            throw new error_middleware_1.AppError("Seller hanya boleh mengubah status ke MENUNGGU_PENGIRIM atau DIKEMBALIKAN.", 400);
        }
        const cleanNote = (0, sanitize_1.sanitizeNullableText)(note, {
            maxLength: 500,
            trim: true,
            allowNewLines: true,
        });
        const updatedOrder = await prisma_1.default.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id: orderId },
                include: {
                    store: {
                        select: {
                            id: true,
                            name: true,
                            sellerId: true,
                            address: true,
                        },
                    },
                },
            });
            if (!order) {
                throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
            }
            if (order.store.sellerId !== seller.id) {
                throw new error_middleware_1.AppError("Kamu tidak memiliki akses untuk mengubah pesanan toko ini.", 403);
            }
            validateOrderStatusTransition(order.status, status);
            if (status === client_1.OrderStatus.MENUNGGU_PENGIRIM &&
                order.paymentStatus !== client_1.PaymentStatus.PAID) {
                throw new error_middleware_1.AppError("Pesanan belum dibayar, seller belum bisa memproses pengiriman.", 400);
            }
            if (status === client_1.OrderStatus.DIKEMBALIKAN) {
                await restoreOrderStock(tx, order.id);
                await refundOrderIfNeeded({ tx, order, changedById: seller.id });
                await tx.deliveryJob.updateMany({
                    where: { orderId: order.id },
                    data: {
                        status: client_1.DeliveryJobStatus.CANCELLED,
                        cancelledAt: new Date(),
                    },
                });
            }
            await tx.order.update({
                where: { id: orderId },
                data: {
                    status,
                    paymentStatus: status === client_1.OrderStatus.DIKEMBALIKAN &&
                        order.paymentStatus === client_1.PaymentStatus.PAID
                        ? client_1.PaymentStatus.REFUNDED
                        : order.paymentStatus,
                    returnedAt: status === client_1.OrderStatus.DIKEMBALIKAN ? new Date() : order.returnedAt,
                    statusHistories: {
                        create: {
                            oldStatus: order.status,
                            newStatus: status,
                            note: cleanNote ||
                                (status === client_1.OrderStatus.MENUNGGU_PENGIRIM
                                    ? "Pesanan selesai dikemas dan menunggu driver."
                                    : "Pesanan dikembalikan oleh seller."),
                            changedById: seller.id,
                        },
                    },
                },
            });
            if (status === client_1.OrderStatus.MENUNGGU_PENGIRIM) {
                const deliveryFee = toNumber(order.deliveryFee);
                const driverEarning = roundMoney(deliveryFee * 0.8);
                const pickupAddress = getStorePickupAddress(order.store);
                await tx.deliveryJob.upsert({
                    where: { orderId: order.id },
                    update: {
                        status: client_1.DeliveryJobStatus.AVAILABLE,
                        driverId: null,
                        pickupAddress,
                        deliveryFee,
                        driverEarning,
                        takenAt: null,
                        completedAt: null,
                        cancelledAt: null,
                        notes: "Delivery job dibuat ulang oleh seller.",
                    },
                    create: {
                        orderId: order.id,
                        status: client_1.DeliveryJobStatus.AVAILABLE,
                        pickupAddress,
                        deliveryFee,
                        driverEarning,
                        notes: "Delivery job dibuat setelah seller memproses pesanan.",
                    },
                });
            }
            return tx.order.findUniqueOrThrow({
                where: { id: orderId },
                include: orderInclude,
            });
        });
        return res.status(200).json({
            success: true,
            message: "Status pesanan berhasil diperbarui.",
            data: normalizeOrder(updatedOrder),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updateOrderStatus = updateOrderStatus;
const updatePaymentStatus = async (req, res, next) => {
    try {
        const seller = ensureActiveRole(req, client_1.Role.SELLER);
        const orderId = parseIdParam(req.params.id, "Order ID");
        const { paymentStatus } = req.body;
        if (!isValidEnumValue(client_1.PaymentStatus, paymentStatus)) {
            throw new error_middleware_1.AppError("Status pembayaran tidak valid.", 400);
        }
        const updatedOrder = await prisma_1.default.$transaction(async (tx) => {
            const order = await tx.order.findUnique({
                where: { id: orderId },
                include: { store: { select: { id: true, sellerId: true } } },
            });
            if (!order) {
                throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
            }
            if (order.store.sellerId !== seller.id) {
                throw new error_middleware_1.AppError("Kamu tidak memiliki akses untuk mengubah pembayaran pesanan toko ini.", 403);
            }
            let paidAt = order.paidAt;
            if (paymentStatus === client_1.PaymentStatus.PAID) {
                paidAt = order.paidAt ?? new Date();
            }
            if (paymentStatus === client_1.PaymentStatus.PENDING ||
                paymentStatus === client_1.PaymentStatus.FAILED) {
                paidAt = null;
            }
            if (paymentStatus === client_1.PaymentStatus.REFUNDED) {
                await refundOrderIfNeeded({ tx, order, changedById: seller.id });
            }
            return tx.order.update({
                where: { id: orderId },
                data: { paymentStatus, paidAt },
                include: orderInclude,
            });
        });
        return res.status(200).json({
            success: true,
            message: "Status pembayaran berhasil diperbarui.",
            data: normalizeOrder(updatedOrder),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.updatePaymentStatus = updatePaymentStatus;
const markMyOrderAsCompleted = async (req, res, next) => {
    try {
        const user = ensureActiveRole(req, client_1.Role.USER);
        const orderId = parseIdParam(req.params.id, "Order ID");
        const updatedOrder = await prisma_1.default.$transaction(async (tx) => {
            const order = await tx.order.findFirst({
                where: { id: orderId, userId: user.id },
            });
            if (!order) {
                throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
            }
            if (order.status !== client_1.OrderStatus.SEDANG_DIKIRIM) {
                throw new error_middleware_1.AppError("Pesanan hanya bisa diselesaikan saat status Sedang Dikirim.", 400);
            }
            await tx.order.update({
                where: { id: orderId },
                data: {
                    status: client_1.OrderStatus.PESANAN_SELESAI,
                    completedAt: new Date(),
                    statusHistories: {
                        create: {
                            oldStatus: order.status,
                            newStatus: client_1.OrderStatus.PESANAN_SELESAI,
                            note: "Pesanan ditandai selesai oleh pembeli.",
                            changedById: user.id,
                        },
                    },
                },
            });
            await settleCompletedOrder({ tx, orderId });
            return tx.order.findUniqueOrThrow({
                where: { id: orderId },
                include: orderInclude,
            });
        });
        return res.status(200).json({
            success: true,
            message: "Pesanan berhasil ditandai selesai.",
            data: normalizeOrder(updatedOrder),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.markMyOrderAsCompleted = markMyOrderAsCompleted;
const requestReturnOrder = async (req, res, next) => {
    try {
        const user = ensureActiveRole(req, client_1.Role.USER);
        const orderId = parseIdParam(req.params.id, "Order ID");
        const { reason } = req.body;
        const cleanReason = (0, sanitize_1.sanitizeNullableText)(reason, {
            maxLength: 500,
            trim: true,
            allowNewLines: true,
        });
        const updatedOrder = await prisma_1.default.$transaction(async (tx) => {
            const order = await tx.order.findFirst({
                where: { id: orderId, userId: user.id },
            });
            if (!order) {
                throw new error_middleware_1.AppError("Pesanan tidak ditemukan.", 404);
            }
            if (order.status !== client_1.OrderStatus.SEDANG_DIKIRIM &&
                order.status !== client_1.OrderStatus.PESANAN_SELESAI) {
                throw new error_middleware_1.AppError("Pesanan hanya bisa dikembalikan saat status Sedang Dikirim atau Pesanan Selesai.", 400);
            }
            await restoreOrderStock(tx, order.id);
            await refundOrderIfNeeded({ tx, order, changedById: user.id });
            await tx.deliveryJob.updateMany({
                where: { orderId: order.id },
                data: { status: client_1.DeliveryJobStatus.CANCELLED, cancelledAt: new Date() },
            });
            return tx.order.update({
                where: { id: orderId },
                data: {
                    status: client_1.OrderStatus.DIKEMBALIKAN,
                    paymentStatus: order.paymentStatus === client_1.PaymentStatus.PAID
                        ? client_1.PaymentStatus.REFUNDED
                        : order.paymentStatus,
                    returnedAt: new Date(),
                    statusHistories: {
                        create: {
                            oldStatus: order.status,
                            newStatus: client_1.OrderStatus.DIKEMBALIKAN,
                            note: cleanReason || "Pembeli mengajukan pengembalian pesanan.",
                            changedById: user.id,
                        },
                    },
                },
                include: orderInclude,
            });
        });
        return res.status(200).json({
            success: true,
            message: "Pesanan berhasil diajukan sebagai dikembalikan.",
            data: normalizeOrder(updatedOrder),
        });
    }
    catch (error) {
        next(error);
    }
};
exports.requestReturnOrder = requestReturnOrder;
