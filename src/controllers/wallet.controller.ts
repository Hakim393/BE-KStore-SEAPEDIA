import type { NextFunction, Request, Response } from "express";
import {
  Prisma,
  WalletTransactionStatus,
  WalletTransactionType,
} from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";
import { sanitizeNullableText } from "../utils/sanitize";

const MIN_TOP_UP_AMOUNT = 1000;
const MAX_TOP_UP_AMOUNT = 100_000_000;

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

const isValidTransactionType = (
  value: unknown,
): value is WalletTransactionType => {
  return (
    typeof value === "string" &&
    Object.values(WalletTransactionType).includes(
      value as WalletTransactionType,
    )
  );
};

const isValidTransactionStatus = (
  value: unknown,
): value is WalletTransactionStatus => {
  return (
    typeof value === "string" &&
    Object.values(WalletTransactionStatus).includes(
      value as WalletTransactionStatus,
    )
  );
};

const formatMoney = (value: Prisma.Decimal | number | string | null) => {
  if (value === null) return 0;

  return Number(value);
};

const formatWalletTransaction = (transaction: {
  id: number;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amount: Prisma.Decimal;
  description: string | null;
  orderId: number | null;
  createdAt: Date;
  updatedAt: Date;
}) => {
  return {
    ...transaction,
    amount: formatMoney(transaction.amount),
  };
};

const formatWallet = (wallet: {
  id: number;
  balance: Prisma.Decimal;
  userId: number;
  createdAt: Date;
  updatedAt: Date;
}) => {
  return {
    ...wallet,
    balance: formatMoney(wallet.balance),
  };
};

const ensureAuthenticatedUser = (req: Request) => {
  if (!req.user) {
    throw new AppError("Silakan login terlebih dahulu.", 401);
  }

  return req.user;
};

const ensureWallet = async (userId: number) => {
  return prisma.wallet.upsert({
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

export const getMyWallet = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureAuthenticatedUser(req);

    const wallet = await prisma.wallet.upsert({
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
  } catch (error) {
    next(error);
  }
};

export const getWalletTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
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

    const where: Prisma.WalletTransactionWhereInput = {
      walletId: wallet.id,
    };

    if (typeQuery) {
      if (!isValidTransactionType(typeQuery)) {
        throw new AppError("Tipe transaksi wallet tidak valid.", 400);
      }

      where.type = typeQuery;
    }

    if (statusQuery) {
      if (!isValidTransactionStatus(statusQuery)) {
        throw new AppError("Status transaksi wallet tidak valid.", 400);
      }

      where.status = statusQuery;
    }

    const [transactions, totalItems] = await Promise.all([
      prisma.walletTransaction.findMany({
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
      prisma.walletTransaction.count({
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
  } catch (error) {
    next(error);
  }
};

export const topUpWallet = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureAuthenticatedUser(req);
    const { amount, description } = req.body;

    const topUpAmount = parsePositiveNumber(amount, "Nominal top up");

    if (topUpAmount < MIN_TOP_UP_AMOUNT) {
      throw new AppError(
        `Minimal top up adalah Rp${MIN_TOP_UP_AMOUNT.toLocaleString("id-ID")}.`,
        400,
      );
    }

    if (topUpAmount > MAX_TOP_UP_AMOUNT) {
      throw new AppError(
        `Maksimal top up adalah Rp${MAX_TOP_UP_AMOUNT.toLocaleString(
          "id-ID",
        )}.`,
        400,
      );
    }

    const cleanDescription =
      sanitizeNullableText(description, {
        maxLength: 255,
        trim: true,
        allowNewLines: false,
      }) || "Top up saldo wallet.";

    const result = await prisma.$transaction(async (tx) => {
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

      const amountDecimal = new Prisma.Decimal(topUpAmount);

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
          type: WalletTransactionType.TOP_UP,
          status: WalletTransactionStatus.SUCCESS,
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
  } catch (error) {
    next(error);
  }
};

export const getWalletSummary = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureAuthenticatedUser(req);

    const wallet = await ensureWallet(user.id);

    const transactions = await prisma.walletTransaction.findMany({
      where: {
        walletId: wallet.id,
        status: WalletTransactionStatus.SUCCESS,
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

      if (transaction.type === WalletTransactionType.TOP_UP) {
        summary.totalTopUp += amount;
      }

      if (transaction.type === WalletTransactionType.PAYMENT) {
        summary.totalPayment += amount;
      }

      if (transaction.type === WalletTransactionType.REFUND) {
        summary.totalRefund += amount;
      }

      if (transaction.type === WalletTransactionType.SELLER_INCOME) {
        summary.totalSellerIncome += amount;
      }

      if (transaction.type === WalletTransactionType.DRIVER_EARNING) {
        summary.totalDriverEarning += amount;
      }

      if (transaction.type === WalletTransactionType.ADJUSTMENT) {
        summary.totalAdjustment += amount;
      }
    }

    return res.status(200).json({
      success: true,
      message: "Ringkasan wallet berhasil diambil.",
      data: summary,
    });
  } catch (error) {
    next(error);
  }
};
