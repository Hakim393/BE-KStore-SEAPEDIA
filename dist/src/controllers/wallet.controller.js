"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWalletSummary = exports.topUpWallet = exports.getWalletTransactions = exports.getMyWallet = void 0;
const client_1 = require("@prisma/client");
const prisma_1 = __importDefault(require("../config/prisma"));
const error_middleware_1 = require("../middleware/error.middleware");
const sanitize_1 = require("../utils/sanitize");
const MIN_TOP_UP_AMOUNT = 1000;
const MAX_TOP_UP_AMOUNT = 100000000;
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
const isValidTransactionType = (value) => {
    return (typeof value === "string" &&
        Object.values(client_1.WalletTransactionType).includes(value));
};
const isValidTransactionStatus = (value) => {
    return (typeof value === "string" &&
        Object.values(client_1.WalletTransactionStatus).includes(value));
};
const formatMoney = (value) => {
    if (value === null)
        return 0;
    return Number(value);
};
const formatWalletTransaction = (transaction) => {
    return {
        ...transaction,
        amount: formatMoney(transaction.amount),
    };
};
const formatWallet = (wallet) => {
    return {
        ...wallet,
        balance: formatMoney(wallet.balance),
    };
};
const ensureAuthenticatedUser = (req) => {
    if (!req.user) {
        throw new error_middleware_1.AppError("Silakan login terlebih dahulu.", 401);
    }
    return req.user;
};
const ensureWallet = async (userId) => {
    return prisma_1.default.wallet.upsert({
        where: {
            userId,
        },
        update: {},
        create: {
            userId,
            balance: 0,
        },
    });
};
const getMyWallet = async (req, res, next) => {
    try {
        const user = ensureAuthenticatedUser(req);
        const wallet = await prisma_1.default.wallet.upsert({
            where: {
                userId: user.id,
            },
            update: {},
            create: {
                userId: user.id,
                balance: 0,
            },
            include: {
                transactions: {
                    orderBy: {
                        createdAt: "desc",
                    },
                    take: 10,
                    select: {
                        id: true,
                        type: true,
                        status: true,
                        amount: true,
                        description: true,
                        orderId: true,
                        createdAt: true,
                        updatedAt: true,
                    },
                },
            },
        });
        return res.status(200).json({
            success: true,
            message: "Wallet berhasil diambil.",
            data: {
                wallet: formatWallet(wallet),
                latestTransactions: wallet.transactions.map(formatWalletTransaction),
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getMyWallet = getMyWallet;
const getWalletTransactions = async (req, res, next) => {
    try {
        const user = ensureAuthenticatedUser(req);
        const { page, limit, skip } = parsePagination(req.query);
        const wallet = await ensureWallet(user.id);
        const typeQuery = String(req.query.type || "")
            .trim()
            .toUpperCase();
        const statusQuery = String(req.query.status || "")
            .trim()
            .toUpperCase();
        const where = {
            walletId: wallet.id,
        };
        if (typeQuery) {
            if (!isValidTransactionType(typeQuery)) {
                throw new error_middleware_1.AppError("Tipe transaksi wallet tidak valid.", 400);
            }
            where.type = typeQuery;
        }
        if (statusQuery) {
            if (!isValidTransactionStatus(statusQuery)) {
                throw new error_middleware_1.AppError("Status transaksi wallet tidak valid.", 400);
            }
            where.status = statusQuery;
        }
        const [transactions, totalItems] = await Promise.all([
            prisma_1.default.walletTransaction.findMany({
                where,
                orderBy: {
                    createdAt: "desc",
                },
                skip,
                take: limit,
                select: {
                    id: true,
                    type: true,
                    status: true,
                    amount: true,
                    description: true,
                    orderId: true,
                    createdAt: true,
                    updatedAt: true,
                },
            }),
            prisma_1.default.walletTransaction.count({
                where,
            }),
        ]);
        const totalPages = Math.ceil(totalItems / limit);
        return res.status(200).json({
            success: true,
            message: "Riwayat transaksi wallet berhasil diambil.",
            data: {
                transactions: transactions.map(formatWalletTransaction),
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
exports.getWalletTransactions = getWalletTransactions;
const topUpWallet = async (req, res, next) => {
    try {
        const user = ensureAuthenticatedUser(req);
        const { amount, description } = req.body;
        const topUpAmount = parsePositiveNumber(amount, "Nominal top up");
        if (topUpAmount < MIN_TOP_UP_AMOUNT) {
            throw new error_middleware_1.AppError(`Minimal top up adalah Rp${MIN_TOP_UP_AMOUNT.toLocaleString("id-ID")}.`, 400);
        }
        if (topUpAmount > MAX_TOP_UP_AMOUNT) {
            throw new error_middleware_1.AppError(`Maksimal top up adalah Rp${MAX_TOP_UP_AMOUNT.toLocaleString("id-ID")}.`, 400);
        }
        const cleanDescription = (0, sanitize_1.sanitizeNullableText)(description, {
            maxLength: 255,
            trim: true,
            allowNewLines: false,
        }) || "Top up saldo wallet.";
        const result = await prisma_1.default.$transaction(async (tx) => {
            const wallet = await tx.wallet.upsert({
                where: {
                    userId: user.id,
                },
                update: {},
                create: {
                    userId: user.id,
                    balance: 0,
                },
            });
            const amountDecimal = new client_1.Prisma.Decimal(topUpAmount);
            const updatedWallet = await tx.wallet.update({
                where: {
                    id: wallet.id,
                },
                data: {
                    balance: {
                        increment: amountDecimal,
                    },
                },
            });
            const transaction = await tx.walletTransaction.create({
                data: {
                    walletId: wallet.id,
                    type: client_1.WalletTransactionType.TOP_UP,
                    status: client_1.WalletTransactionStatus.SUCCESS,
                    amount: amountDecimal,
                    description: cleanDescription,
                },
                select: {
                    id: true,
                    type: true,
                    status: true,
                    amount: true,
                    description: true,
                    orderId: true,
                    createdAt: true,
                    updatedAt: true,
                },
            });
            return {
                wallet: updatedWallet,
                transaction,
            };
        });
        return res.status(200).json({
            success: true,
            message: "Top up wallet berhasil.",
            data: {
                wallet: formatWallet(result.wallet),
                transaction: formatWalletTransaction(result.transaction),
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.topUpWallet = topUpWallet;
const getWalletSummary = async (req, res, next) => {
    try {
        const user = ensureAuthenticatedUser(req);
        const wallet = await ensureWallet(user.id);
        const transactions = await prisma_1.default.walletTransaction.findMany({
            where: {
                walletId: wallet.id,
                status: client_1.WalletTransactionStatus.SUCCESS,
            },
            select: {
                type: true,
                amount: true,
            },
        });
        const summary = {
            balance: formatMoney(wallet.balance),
            totalTopUp: 0,
            totalPayment: 0,
            totalRefund: 0,
            totalSellerIncome: 0,
            totalDriverEarning: 0,
            totalAdjustment: 0,
            totalTransactions: transactions.length,
        };
        for (const transaction of transactions) {
            const amount = formatMoney(transaction.amount);
            if (transaction.type === client_1.WalletTransactionType.TOP_UP) {
                summary.totalTopUp += amount;
            }
            if (transaction.type === client_1.WalletTransactionType.PAYMENT) {
                summary.totalPayment += amount;
            }
            if (transaction.type === client_1.WalletTransactionType.REFUND) {
                summary.totalRefund += amount;
            }
            if (transaction.type === client_1.WalletTransactionType.SELLER_INCOME) {
                summary.totalSellerIncome += amount;
            }
            if (transaction.type === client_1.WalletTransactionType.DRIVER_EARNING) {
                summary.totalDriverEarning += amount;
            }
            if (transaction.type === client_1.WalletTransactionType.ADJUSTMENT) {
                summary.totalAdjustment += amount;
            }
        }
        return res.status(200).json({
            success: true,
            message: "Ringkasan wallet berhasil diambil.",
            data: summary,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getWalletSummary = getWalletSummary;
