import type { NextFunction, Request, Response } from "express";
import {
  DeliveryJobStatus,
  DeliveryMethod,
  OrderStatus,
  PaymentStatus,
  Prisma,
  Role,
  WalletTransactionStatus,
  WalletTransactionType,
} from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";
import { sanitizeNullableText } from "../utils/sanitize";
const getAuthenticatedUser = (req: Request) => {
  if (!req.user) {
    throw new AppError("Silakan login terlebih dahulu.", 401);
  }
  return req.user;
};
const ensureDriver = (req: Request) => {
  const user = getAuthenticatedUser(req);
  if (user.activeRole !== Role.DRIVER) {
    throw new AppError(
      "Akses ditolak. Fitur ini hanya tersedia untuk active role DRIVER.",
      403,
    );
  }
  return user;
};
const parseIdParam = (value: unknown, paramName = "id") => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError(`${paramName} tidak valid.`, 400);
  }
  return parsed;
};
const parsePositiveInt = (
  value: unknown,
  defaultValue: number,
  maxValue?: number,
) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return defaultValue;
  }
  if (maxValue && parsed > maxValue) {
    return maxValue;
  }
  return parsed;
};
const getPagination = (req: Request) => {
  const page = parsePositiveInt(req.query.page, 1);
  const limit = parsePositiveInt(req.query.limit, 10, 100);
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};
const createPaginationMeta = (page: number, limit: number, total: number) => {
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
const isValidEnumValue = <T extends Record<string, string>>(
  enumObject: T,
  value: unknown,
): value is T[keyof T] => {
  return typeof value === "string" && Object.values(enumObject).includes(value);
};
const toNumber = (
  value: Prisma.Decimal | number | string | null | undefined,
) => {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const roundMoney = (value: number) => {
  return Math.max(Math.round(value), 0);
};
const getFirstText = (...values: unknown[]) => {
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
        orderBy: { createdAt: "desc" as const },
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
const normalizeOrder = (order: any) => {
  if (!order) return null;
  const subtotalAmount = toNumber(order.subtotalAmount);
  const discountAmount = toNumber(order.discountAmount);
  const deliveryFee = toNumber(order.deliveryFee);
  const taxAmount = toNumber(order.taxAmount);
  const totalAmount = toNumber(order.totalAmount);
  return {
    ...order,
    storeName: order.store?.name || order.storeName || "Toko Seapedia",
    storeAddress:
      order.store?.address ||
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
    items: order.items?.map((item: any) => ({
      ...item,
      price: toNumber(item.price),
      subtotal: toNumber(item.subtotal),
      imageUrl: item.productImage || item.imageUrl,
    })),
  };
};
const normalizeDeliveryJob = (job: any) => {
  const order = normalizeOrder(job.order);
  const store = job.order?.store;
  const deliveryFee = toNumber(job.deliveryFee || order?.deliveryFee);
  const driverEarning = toNumber(
    job.driverEarning ||
      job.earning ||
      job.commission ||
      (deliveryFee > 0 ? roundMoney(deliveryFee * 0.8) : 0),
  );
  const storeName = getFirstText(
    job.storeName,
    job.pickupStoreName,
    order?.storeName,
    store?.name,
    "Toko Seapedia",
  );
  const storeAddress = getFirstText(
    job.storeAddress,
    job.pickupAddress,
    order?.storeAddress,
    store?.address,
    "Alamat toko belum tersedia",
  );
  const shippingAddress = getFirstText(
    job.shippingAddress,
    job.deliveryAddress,
    order?.shippingAddress,
    "Alamat pengiriman belum tersedia",
  );
  const orderNumber = getFirstText(
    job.orderNumber,
    order?.orderNumber,
    `JOB-${job.id}`,
  );
  const paymentMethod = getFirstText(
    job.paymentMethod,
    order?.paymentMethod,
    "ONLINE",
  );
  const paymentStatus = getFirstText(
    job.paymentStatus,
    order?.paymentStatus,
    PaymentStatus.PAID,
  );
  const totalAmount = toNumber(
    job.total || job.totalAmount || order?.totalAmount,
  );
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
const validateDriverCanTakeJob = (job: any) => {
  if (!job) {
    throw new AppError("Delivery job tidak ditemukan.", 404);
  }
  if (job.status !== DeliveryJobStatus.AVAILABLE) {
    throw new AppError("Delivery job ini sudah tidak tersedia.", 400);
  }
  if (job.driverId) {
    throw new AppError("Delivery job ini sudah diambil driver lain.", 400);
  }
  if (!job.order) {
    throw new AppError("Order untuk delivery job ini tidak ditemukan.", 404);
  }
  if (job.order.status !== OrderStatus.MENUNGGU_PENGIRIM) {
    throw new AppError(
      "Delivery job hanya bisa diambil jika order berstatus MENUNGGU_PENGIRIM.",
      400,
    );
  }
  if (job.order.paymentStatus !== PaymentStatus.PAID) {
    throw new AppError(
      "Delivery job belum bisa diambil karena pembayaran order belum PAID.",
      400,
    );
  }
};
const settleCompletedOrder = async ({
  tx,
  orderId,
}: {
  tx: Prisma.TransactionClient;
  orderId: number;
}) => {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    include: { store: { select: { sellerId: true } }, deliveryJob: true },
  });
  if (!order) {
    throw new AppError("Pesanan tidak ditemukan.", 404);
  }
  if (order.paymentStatus !== PaymentStatus.PAID) {
    return;
  }
  const existingSellerIncome = await tx.walletTransaction.findFirst({
    where: {
      orderId,
      type: WalletTransactionType.SELLER_INCOME,
      status: WalletTransactionStatus.SUCCESS,
    },
    select: { id: true },
  });
  if (!existingSellerIncome) {
    const sellerIncome = roundMoney(
      toNumber(order.subtotalAmount) - toNumber(order.discountAmount),
    );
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
          type: WalletTransactionType.SELLER_INCOME,
          status: WalletTransactionStatus.SUCCESS,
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
        type: WalletTransactionType.DRIVER_EARNING,
        status: WalletTransactionStatus.SUCCESS,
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
            type: WalletTransactionType.DRIVER_EARNING,
            status: WalletTransactionStatus.SUCCESS,
            amount: driverEarning,
            description: `Pendapatan driver dari pesanan #${orderId}.`,
          },
        });
      }
    }
  }
};
export const getDriverDashboard = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const driver = ensureDriver(req);
    const [
      availableJobs,
      activeJobs,
      completedJobs,
      cancelledJobs,
      totalEarningAggregate,
    ] = await Promise.all([
      prisma.deliveryJob.count({
        where: {
          status: DeliveryJobStatus.AVAILABLE,
          driverId: null,
          order: {
            status: OrderStatus.MENUNGGU_PENGIRIM,
            paymentStatus: PaymentStatus.PAID,
          },
        },
      }),
      prisma.deliveryJob.count({
        where: { driverId: driver.id, status: DeliveryJobStatus.TAKEN },
      }),
      prisma.deliveryJob.count({
        where: { driverId: driver.id, status: DeliveryJobStatus.COMPLETED },
      }),
      prisma.deliveryJob.count({
        where: { driverId: driver.id, status: DeliveryJobStatus.CANCELLED },
      }),
      prisma.deliveryJob.aggregate({
        where: { driverId: driver.id, status: DeliveryJobStatus.COMPLETED },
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
  } catch (error) {
    next(error);
  }
};
export const getAvailableDeliveryJobs = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    ensureDriver(req);
    const { page, limit, skip } = getPagination(req);
    const { deliveryMethod } = req.query;
    const where: Prisma.DeliveryJobWhereInput = {
      status: DeliveryJobStatus.AVAILABLE,
      driverId: null,
      order: {
        status: OrderStatus.MENUNGGU_PENGIRIM,
        paymentStatus: PaymentStatus.PAID,
      },
    };
    if (deliveryMethod) {
      if (!isValidEnumValue(DeliveryMethod, deliveryMethod)) {
        throw new AppError("Metode pengiriman tidak valid.", 400);
      }
      where.order = {
        ...(where.order as Prisma.OrderWhereInput),
        deliveryMethod,
      };
    }
    const [jobs, total] = await prisma.$transaction([
      prisma.deliveryJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: deliveryJobInclude,
      }),
      prisma.deliveryJob.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Daftar delivery job tersedia berhasil diambil.",
        data: jobs.map(normalizeDeliveryJob),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const getMyDeliveryJobs = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const driver = ensureDriver(req);
    const { page, limit, skip } = getPagination(req);
    const { status, deliveryMethod } = req.query;
    const where: Prisma.DeliveryJobWhereInput = { driverId: driver.id };
    if (status) {
      if (!isValidEnumValue(DeliveryJobStatus, status)) {
        throw new AppError("Status delivery job tidak valid.", 400);
      }
      where.status = status;
    }
    if (deliveryMethod) {
      if (!isValidEnumValue(DeliveryMethod, deliveryMethod)) {
        throw new AppError("Metode pengiriman tidak valid.", 400);
      }
      where.order = { deliveryMethod };
    }
    const [jobs, total] = await prisma.$transaction([
      prisma.deliveryJob.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: deliveryJobInclude,
      }),
      prisma.deliveryJob.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Daftar delivery job driver berhasil diambil.",
        data: jobs.map(normalizeDeliveryJob),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const getMyActiveDeliveryJob = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const driver = ensureDriver(req);
    const job = await prisma.deliveryJob.findFirst({
      where: { driverId: driver.id, status: DeliveryJobStatus.TAKEN },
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
  } catch (error) {
    next(error);
  }
};
export const getDeliveryJobDetail = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const driver = ensureDriver(req);
    const jobId = parseIdParam(req.params.id, "Delivery job ID");
    const job = await prisma.deliveryJob.findFirst({
      where: {
        id: jobId,
        OR: [
          { driverId: driver.id },
          { driverId: null, status: DeliveryJobStatus.AVAILABLE },
        ],
      },
      include: deliveryJobInclude,
    });
    if (!job) {
      throw new AppError("Delivery job tidak ditemukan.", 404);
    }
    return res
      .status(200)
      .json({
        success: true,
        message: "Detail delivery job berhasil diambil.",
        data: normalizeDeliveryJob(job),
      });
  } catch (error) {
    next(error);
  }
};
export const takeDeliveryJob = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const driver = ensureDriver(req);
    const jobId = parseIdParam(req.params.id, "Delivery job ID");
    const { notes } = req.body;
    const cleanNotes = sanitizeNullableText(notes, {
      maxLength: 500,
      trim: true,
      allowNewLines: true,
    });
    const updatedJob = await prisma.$transaction(async (tx) => {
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
      const pickupAddress = getFirstText(
        job?.pickupAddress,
        job?.order?.store?.address,
        "Alamat toko belum tersedia",
      );
      const takeResult = await tx.deliveryJob.updateMany({
        where: {
          id: jobId,
          status: DeliveryJobStatus.AVAILABLE,
          driverId: null,
        },
        data: {
          status: DeliveryJobStatus.TAKEN,
          driverId: driver.id,
          takenAt: new Date(),
          cancelledAt: null,
          pickupAddress,
          notes: cleanNotes || "Delivery job diambil oleh driver.",
        },
      });
      if (takeResult.count === 0) {
        throw new AppError(
          "Delivery job gagal diambil karena sudah diambil driver lain.",
          409,
        );
      }
      await tx.order.update({
        where: { id: job!.orderId },
        data: {
          status: OrderStatus.SEDANG_DIKIRIM,
          statusHistories: {
            create: {
              oldStatus: OrderStatus.MENUNGGU_PENGIRIM,
              newStatus: OrderStatus.SEDANG_DIKIRIM,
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
  } catch (error) {
    next(error);
  }
};
export const completeDeliveryJob = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const driver = ensureDriver(req);
    const jobId = parseIdParam(req.params.id, "Delivery job ID");
    const { notes } = req.body;
    const cleanNotes = sanitizeNullableText(notes, {
      maxLength: 500,
      trim: true,
      allowNewLines: true,
    });
    const completedJob = await prisma.$transaction(async (tx) => {
      const job = await tx.deliveryJob.findFirst({
        where: { id: jobId, driverId: driver.id },
        include: { order: true },
      });
      if (!job) {
        throw new AppError("Delivery job tidak ditemukan.", 404);
      }
      if (job.status !== DeliveryJobStatus.TAKEN) {
        throw new AppError(
          "Delivery job hanya bisa diselesaikan jika status masih TAKEN.",
          400,
        );
      }
      if (job.order.status !== OrderStatus.SEDANG_DIKIRIM) {
        throw new AppError(
          "Order hanya bisa diselesaikan driver jika status SEDANG_DIKIRIM.",
          400,
        );
      }
      if (job.order.paymentStatus !== PaymentStatus.PAID) {
        throw new AppError(
          "Order belum bisa diselesaikan karena pembayaran belum PAID.",
          400,
        );
      }
      await tx.deliveryJob.update({
        where: { id: job.id },
        data: {
          status: DeliveryJobStatus.COMPLETED,
          completedAt: new Date(),
          notes: cleanNotes || job.notes,
        },
      });
      await tx.order.update({
        where: { id: job.orderId },
        data: {
          status: OrderStatus.PESANAN_SELESAI,
          completedAt: new Date(),
          statusHistories: {
            create: {
              oldStatus: OrderStatus.SEDANG_DIKIRIM,
              newStatus: OrderStatus.PESANAN_SELESAI,
              note:
                cleanNotes ||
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
  } catch (error) {
    next(error);
  }
};
