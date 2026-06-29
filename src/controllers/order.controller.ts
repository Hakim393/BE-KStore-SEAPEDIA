import type { NextFunction, Request, Response } from "express";
import {
  DeliveryJobStatus,
  DeliveryMethod,
  DiscountSourceType,
  DiscountValueType,
  OrderStatus,
  PaymentStatus,
  Prisma,
  ProductStatus,
  Role,
  StoreStatus,
  WalletTransactionStatus,
  WalletTransactionType,
} from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";
import { sanitizeNullableText, sanitizeText } from "../utils/sanitize";
type PaymentMethod = "WALLET" | "COD" | "TRANSFER";
type AppliedDiscount = {
  sourceType: DiscountSourceType | null;
  code: string | null;
  discountAmount: number;
  voucherId: number | null;
  promoId: number | null;
};
type StoreCartGroup = {
  storeId: number;
  store: any;
  items: any[];
  subtotalAmount: number;
};
const DEFAULT_PPN_RATE = 0.12;
const DEFAULT_DELIVERY_FEES: Record<DeliveryMethod, number> = {
  [DeliveryMethod.INSTANT]: 25000,
  [DeliveryMethod.NEXT_DAY]: 15000,
  [DeliveryMethod.REGULAR]: 10000,
};
const DELIVERY_DEADLINE_DAYS: Record<DeliveryMethod, number> = {
  [DeliveryMethod.INSTANT]: 1,
  [DeliveryMethod.NEXT_DAY]: 2,
  [DeliveryMethod.REGULAR]: 4,
};
const getAuthenticatedUser = (req: Request) => {
  if (!req.user) {
    throw new AppError("Silakan login terlebih dahulu.", 401);
  }
  return req.user;
};
const ensureActiveRole = (req: Request, role: Role) => {
  const user = getAuthenticatedUser(req);
  if (user.activeRole !== role) {
    throw new AppError(
      `Akses ditolak. Fitur ini hanya tersedia untuk active role ${role}.`,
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
  return Number(value);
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

const getStorePickupAddress = (store: { address?: string | null } | null) => {
  return getFirstText(store?.address, "Alamat toko belum tersedia");
};

const addDays = (date: Date, days: number) => {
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
const normalizeDiscountCode = (value: unknown) => {
  const code = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (!code) return null;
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
const parseDeliveryMethod = (value: unknown) => {
  const deliveryMethod = String(value || DeliveryMethod.REGULAR)
    .trim()
    .toUpperCase();
  if (
    !Object.values(DeliveryMethod).includes(deliveryMethod as DeliveryMethod)
  ) {
    throw new AppError("Metode pengiriman tidak valid.", 400);
  }
  return deliveryMethod as DeliveryMethod;
};
const parsePaymentMethod = (value: unknown): PaymentMethod => {
  const paymentMethod = String(value || "WALLET")
    .trim()
    .toUpperCase();
  const allowedPaymentMethods: PaymentMethod[] = ["WALLET", "COD", "TRANSFER"];
  if (!allowedPaymentMethods.includes(paymentMethod as PaymentMethod)) {
    throw new AppError(
      "Metode pembayaran tidak valid. Gunakan WALLET, COD, atau TRANSFER.",
      400,
    );
  }
  return paymentMethod as PaymentMethod;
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
  return roundMoney(discountAmount);
};
const getNumberSetting = async (
  tx: Prisma.TransactionClient,
  key: string,
  fallbackValue: number,
) => {
  const setting = await tx.systemSetting.findUnique({
    where: { key },
    select: { value: true },
  });
  if (!setting) return fallbackValue;
  const parsed = Number(setting.value);
  if (!Number.isFinite(parsed)) return fallbackValue;
  return parsed;
};
const getCurrentBusinessDate = async (tx: Prisma.TransactionClient) => {
  const setting = await tx.systemSetting.findUnique({
    where: { key: "SIMULATED_DATE" },
    select: { value: true },
  });
  if (!setting) return new Date();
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
    orderBy: { createdAt: "desc" as const },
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
    orderBy: { createdAt: "desc" as const },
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
const normalizeOrder = (order: any) => {
  const subtotalAmount = toNumber(order.subtotalAmount);
  const discountAmount = toNumber(order.discountAmount);
  const deliveryFee = toNumber(order.deliveryFee);
  const taxAmount = toNumber(order.taxAmount);
  const totalAmount = toNumber(order.totalAmount);
  return {
    ...order,
    userName: order.user?.name || order.userName,
    storeName: order.store?.name || order.storeName,
    storeAddress: getFirstText(
      order.store?.address,
      order.storeAddress,
      order.deliveryJob?.pickupAddress,
      "Alamat toko belum tersedia",
    ),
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
      imageUrl: item.productImage || item.product?.imageUrl,
    })),
    voucher: order.voucher
      ? {
          ...order.voucher,
          discountValue: toNumber(order.voucher.discountValue),
          maxDiscount:
            order.voucher.maxDiscount === null
              ? null
              : toNumber(order.voucher.maxDiscount),
          minPurchase: toNumber(order.voucher.minPurchase),
        }
      : null,
    promo: order.promo
      ? {
          ...order.promo,
          discountValue: toNumber(order.promo.discountValue),
          maxDiscount:
            order.promo.maxDiscount === null
              ? null
              : toNumber(order.promo.maxDiscount),
          minPurchase: toNumber(order.promo.minPurchase),
        }
      : null,
    deliveryJob: order.deliveryJob
      ? {
          ...order.deliveryJob,
          pickupAddress: getFirstText(
            order.deliveryJob.pickupAddress,
            order.store?.address,
            "Alamat toko belum tersedia",
          ),
          storeAddress: getFirstText(
            order.deliveryJob.pickupAddress,
            order.store?.address,
            "Alamat toko belum tersedia",
          ),
          deliveryFee: toNumber(order.deliveryJob.deliveryFee),
          driverEarning: toNumber(order.deliveryJob.driverEarning),
        }
      : null,
    walletTransactions: order.walletTransactions?.map((transaction: any) => ({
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
const normalizeOrderSummary = (order: any) => {
  const subtotalAmount = toNumber(order.subtotalAmount);
  const discountAmount = toNumber(order.discountAmount);
  const deliveryFee = toNumber(order.deliveryFee);
  const taxAmount = toNumber(order.taxAmount);
  const totalAmount = toNumber(order.totalAmount);
  return {
    ...order,
    userName: order.user?.name || order.userName,
    storeName: order.store?.name || order.storeName,
    storeAddress: getFirstText(
      order.store?.address,
      order.storeAddress,
      "Alamat toko belum tersedia",
    ),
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
const validateOrderStatusTransition = (
  currentStatus: OrderStatus,
  newStatus: OrderStatus,
) => {
  if (currentStatus === newStatus) {
    return;
  }
  const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
    [OrderStatus.SEDANG_DIKEMAS]: [
      OrderStatus.MENUNGGU_PENGIRIM,
      OrderStatus.DIKEMBALIKAN,
    ],
    [OrderStatus.MENUNGGU_PENGIRIM]: [
      OrderStatus.SEDANG_DIKIRIM,
      OrderStatus.DIKEMBALIKAN,
    ],
    [OrderStatus.SEDANG_DIKIRIM]: [
      OrderStatus.PESANAN_SELESAI,
      OrderStatus.DIKEMBALIKAN,
    ],
    [OrderStatus.PESANAN_SELESAI]: [OrderStatus.DIKEMBALIKAN],
    [OrderStatus.DIKEMBALIKAN]: [],
  };
  if (!allowedTransitions[currentStatus].includes(newStatus)) {
    throw new AppError(
      `Status pesanan tidak bisa diubah dari ${currentStatus} ke ${newStatus}.`,
      400,
    );
  }
};
const getSellerStore = async (sellerId: number) => {
  const store = await prisma.store.findUnique({
    where: { sellerId },
    select: { id: true, name: true, slug: true, status: true, address: true },
  });
  if (!store) {
    throw new AppError("Seller belum memiliki toko.", 404);
  }
  return store;
};
const resolveShippingAddress = async ({
  tx,
  userId,
  addressId,
  shippingAddress,
}: {
  tx: Prisma.TransactionClient;
  userId: number;
  addressId?: unknown;
  shippingAddress?: unknown;
}) => {
  if (addressId !== undefined && addressId !== null && addressId !== "") {
    const parsedAddressId = parseIdParam(addressId, "Address ID");
    const address = await tx.buyerAddress.findFirst({
      where: { id: parsedAddressId, userId },
    });
    if (!address) {
      throw new AppError("Alamat pengiriman tidak ditemukan.", 404);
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
  const cleanShippingAddress = sanitizeText(shippingAddress, {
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
  throw new AppError(
    "Alamat pengiriman wajib diisi atau pilih addressId yang valid.",
    400,
  );
};
const applyDiscount = async ({
  tx,
  code,
  sourceType,
  subtotal,
}: {
  tx: Prisma.TransactionClient;
  code: string | null;
  sourceType: DiscountSourceType | null;
  subtotal: number;
}): Promise<AppliedDiscount> => {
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
  if (!sourceType || sourceType === DiscountSourceType.VOUCHER) {
    const voucher = await tx.voucher.findUnique({ where: { code } });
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
      if (subtotal < Number(voucher.minPurchase)) {
        throw new AppError(
          `Minimal pembelian untuk voucher ini adalah Rp${Number(voucher.minPurchase).toLocaleString("id-ID")}.`,
          400,
        );
      }
      const discountAmount = calculateDiscountAmount({
        subtotal,
        discountType: voucher.discountType,
        discountValue: voucher.discountValue,
        maxDiscount: voucher.maxDiscount,
      });
      return {
        sourceType: DiscountSourceType.VOUCHER,
        code: voucher.code,
        discountAmount,
        voucherId: voucher.id,
        promoId: null,
      };
    }
  }
  if (!sourceType || sourceType === DiscountSourceType.PROMO) {
    const promo = await tx.promo.findUnique({ where: { code } });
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
      if (subtotal < Number(promo.minPurchase)) {
        throw new AppError(
          `Minimal pembelian untuk promo ini adalah Rp${Number(promo.minPurchase).toLocaleString("id-ID")}.`,
          400,
        );
      }
      const discountAmount = calculateDiscountAmount({
        subtotal,
        discountType: promo.discountType,
        discountValue: promo.discountValue,
        maxDiscount: promo.maxDiscount,
      });
      return {
        sourceType: DiscountSourceType.PROMO,
        code: promo.code,
        discountAmount,
        voucherId: null,
        promoId: promo.id,
      };
    }
  }
  throw new AppError("Kode diskon tidak ditemukan.", 404);
};
const consumeDiscountUsage = async ({
  tx,
  userId,
  orderId,
  discount,
}: {
  tx: Prisma.TransactionClient;
  userId: number;
  orderId: number;
  discount: AppliedDiscount;
}) => {
  if (!discount.code || !discount.sourceType || discount.discountAmount <= 0) {
    return;
  }
  if (
    discount.sourceType === DiscountSourceType.VOUCHER &&
    discount.voucherId
  ) {
    const voucherUpdate = await tx.voucher.updateMany({
      where: { id: discount.voucherId, remainingUsage: { gt: 0 } },
      data: { remainingUsage: { decrement: 1 } },
    });
    if (voucherUpdate.count === 0) {
      throw new AppError("Voucher sudah habis digunakan.", 400);
    }
  }
  if (discount.sourceType === DiscountSourceType.PROMO && discount.promoId) {
    const promo = await tx.promo.findUnique({
      where: { id: discount.promoId },
      select: { usageLimit: true, usedCount: true },
    });
    if (!promo) {
      throw new AppError("Promo tidak ditemukan.", 404);
    }
    if (promo.usageLimit !== null && promo.usedCount >= promo.usageLimit) {
      throw new AppError("Promo sudah mencapai batas penggunaan.", 400);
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
const restoreOrderStock = async (
  tx: Prisma.TransactionClient,
  orderId: number,
) => {
  const items = await tx.orderItem.findMany({
    where: { orderId, productId: { not: null } },
    select: { productId: true, quantity: true },
  });
  for (const item of items) {
    if (!item.productId) continue;
    const updatedProduct = await tx.product.update({
      where: { id: item.productId },
      data: { stock: { increment: item.quantity } },
      select: { id: true, stock: true, status: true },
    });
    if (
      updatedProduct.stock > 0 &&
      updatedProduct.status === ProductStatus.OUT_OF_STOCK
    ) {
      await tx.product.update({
        where: { id: updatedProduct.id },
        data: { status: ProductStatus.ACTIVE },
      });
    }
  }
};
const refundOrderIfNeeded = async ({
  tx,
  order,
  changedById,
}: {
  tx: Prisma.TransactionClient;
  order: {
    id: number;
    userId: number;
    paymentMethod: string | null;
    paymentStatus: PaymentStatus;
    totalAmount: Prisma.Decimal;
  };
  changedById: number;
}) => {
  if (order.paymentStatus === PaymentStatus.REFUNDED) {
    return;
  }
  const existingRefund = await tx.walletTransaction.findFirst({
    where: {
      orderId: order.id,
      type: WalletTransactionType.REFUND,
      status: WalletTransactionStatus.SUCCESS,
    },
    select: { id: true },
  });
  if (existingRefund) {
    return;
  }
  const paymentTransaction = await tx.walletTransaction.findFirst({
    where: {
      orderId: order.id,
      type: WalletTransactionType.PAYMENT,
      status: WalletTransactionStatus.SUCCESS,
    },
    select: { id: true },
  });
  const shouldRefundWallet =
    order.paymentStatus === PaymentStatus.PAID &&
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
      type: WalletTransactionType.REFUND,
      status: WalletTransactionStatus.SUCCESS,
      amount: totalAmount,
      description: `Refund pesanan #${order.id}. Diproses oleh user ID ${changedById}.`,
    },
  });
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
    await tx.deliveryJob.update({
      where: { orderId },
      data: { status: DeliveryJobStatus.COMPLETED, completedAt: new Date() },
    });
  }
};
const groupCartItemsByStore = (items: any[]): StoreCartGroup[] => {
  const groups = new Map<number, StoreCartGroup>();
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
const allocateDiscountByStore = ({
  groups,
  totalDiscount,
  cartSubtotal,
}: {
  groups: StoreCartGroup[];
  totalDiscount: number;
  cartSubtotal: number;
}) => {
  const allocation = new Map<number, number>();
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
    const proportionalDiscount = roundMoney(
      (group.subtotalAmount / cartSubtotal) * totalDiscount,
    );
    const discountForStore = Math.min(
      proportionalDiscount,
      remainingDiscount,
      group.subtotalAmount,
    );
    allocation.set(group.storeId, discountForStore);
    remainingDiscount -= discountForStore;
  });
  return allocation;
};
export const checkout = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureActiveRole(req, Role.USER);
    const {
      addressId,
      shippingAddress,
      paymentMethod,
      deliveryMethod,
      discountCode,
      discountSourceType,
      sourceType,
      notes,
    } = req.body;
    const parsedDeliveryMethod = parseDeliveryMethod(deliveryMethod);
    const parsedPaymentMethod = parsePaymentMethod(paymentMethod);
    const parsedDiscountCode = normalizeDiscountCode(discountCode);
    const parsedDiscountSourceType = parseDiscountSourceType(
      discountSourceType || sourceType,
    );
    const cleanNotes = sanitizeNullableText(notes, {
      maxLength: 500,
      trim: true,
      allowNewLines: true,
    });
    const createdOrders = await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findUnique({
        where: { userId: user.id },
        include: {
          items: { include: { product: { include: { store: true } } } },
        },
      });
      if (!cart || cart.items.length === 0) {
        throw new AppError("Cart masih kosong.", 400);
      }
      const cleanShippingAddress = await resolveShippingAddress({
        tx,
        userId: user.id,
        addressId,
        shippingAddress,
      });
      for (const item of cart.items) {
        if (item.product.status !== ProductStatus.ACTIVE) {
          throw new AppError(
            `Produk ${item.product.name} sedang tidak aktif.`,
            400,
          );
        }
        if (item.product.store.status !== StoreStatus.ACTIVE) {
          throw new AppError(
            `Toko dari produk ${item.product.name} sedang tidak aktif.`,
            400,
          );
        }
        if (item.product.stock < item.quantity) {
          throw new AppError(
            `Stok produk ${item.product.name} tidak mencukupi. Stok tersedia hanya ${item.product.stock}.`,
            400,
          );
        }
      }
      const storeGroups = groupCartItemsByStore(cart.items);
      if (storeGroups.length === 0) {
        throw new AppError("Cart tidak memiliki produk valid.", 400);
      }
      const cartSubtotalAmount = roundMoney(
        storeGroups.reduce((sum, group) => sum + group.subtotalAmount, 0),
      );
      const deliveryFeePerStore = roundMoney(
        await getNumberSetting(
          tx,
          `DELIVERY_FEE_${parsedDeliveryMethod}`,
          DEFAULT_DELIVERY_FEES[parsedDeliveryMethod],
        ),
      );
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
      const deliveryDeadline = addDays(
        currentBusinessDate,
        DELIVERY_DEADLINE_DAYS[parsedDeliveryMethod],
      );
      const orderCalculations = storeGroups.map((group) => {
        const discountAmount = discountAllocation.get(group.storeId) || 0;
        const afterDiscountAmount = roundMoney(
          group.subtotalAmount - discountAmount,
        );
        const taxAmount = roundMoney(afterDiscountAmount * ppnRate);
        const totalAmount = roundMoney(
          afterDiscountAmount + deliveryFeePerStore + taxAmount,
        );
        return {
          group,
          subtotalAmount: group.subtotalAmount,
          discountAmount,
          taxAmount,
          deliveryFee: deliveryFeePerStore,
          totalAmount,
        };
      });
      const grandTotalAmount = orderCalculations.reduce(
        (sum, calculation) => sum + calculation.totalAmount,
        0,
      );
      let paymentStatus: PaymentStatus = PaymentStatus.PENDING;
      let paidAt: Date | null = null;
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
          throw new AppError(
            `Saldo wallet tidak mencukupi. Total pembayaran Rp${grandTotalAmount.toLocaleString("id-ID")}.`,
            400,
          );
        }
        paymentStatus = PaymentStatus.PAID;
        paidAt = new Date();
      }
      const createdOrderIds: number[] = [];
      for (const calculation of orderCalculations) {
        const { group } = calculation;
        const order = await tx.order.create({
          data: {
            orderNumber: generateOrderNumber(),
            userId: user.id,
            storeId: group.storeId,
            status: OrderStatus.SEDANG_DIKEMAS,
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
                newStatus: OrderStatus.SEDANG_DIKEMAS,
                note:
                  storeGroups.length > 1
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
              type: WalletTransactionType.PAYMENT,
              status: WalletTransactionStatus.SUCCESS,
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
            status: ProductStatus.ACTIVE,
            stock: { gte: item.quantity },
          },
          data: { stock: { decrement: item.quantity } },
        });
        if (stockUpdate.count === 0) {
          throw new AppError(
            `Stok produk ${item.product.name} tidak mencukupi.`,
            400,
          );
        }
        const updatedProduct = await tx.product.findUnique({
          where: { id: item.productId },
          select: { id: true, stock: true },
        });
        if (updatedProduct && updatedProduct.stock <= 0) {
          await tx.product.update({
            where: { id: updatedProduct.id },
            data: { status: ProductStatus.OUT_OF_STOCK },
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
      message:
        normalizedOrders.length > 1
          ? `Checkout berhasil. ${normalizedOrders.length} pesanan berhasil dibuat dari beberapa toko.`
          : "Checkout berhasil. Pesanan berhasil dibuat.",
      data:
        normalizedOrders.length === 1
          ? firstOrder
          : {
              order: firstOrder,
              orders: normalizedOrders,
              totalOrders: normalizedOrders.length,
              totalAmount: normalizedOrders.reduce(
                (sum, order) => sum + toNumber(order.totalAmount),
                0,
              ),
            },
    });
  } catch (error) {
    next(error);
  }
};
export const getMyOrders = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureActiveRole(req, Role.USER);
    const { page, limit, skip } = getPagination(req);
    const { status, paymentStatus, deliveryMethod } = req.query;
    const where: Prisma.OrderWhereInput = { userId: user.id };
    if (status) {
      if (!isValidEnumValue(OrderStatus, status)) {
        throw new AppError("Status pesanan tidak valid.", 400);
      }
      where.status = status;
    }
    if (paymentStatus) {
      if (!isValidEnumValue(PaymentStatus, paymentStatus)) {
        throw new AppError("Status pembayaran tidak valid.", 400);
      }
      where.paymentStatus = paymentStatus;
    }
    if (deliveryMethod) {
      if (!isValidEnumValue(DeliveryMethod, deliveryMethod)) {
        throw new AppError("Metode pengiriman tidak valid.", 400);
      }
      where.deliveryMethod = deliveryMethod;
    }
    const [orders, total] = await prisma.$transaction([
      prisma.order.findMany({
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
      prisma.order.count({ where }),
    ]);
    return res.status(200).json({
      success: true,
      message: "Data pesanan berhasil diambil.",
      data: orders.map(normalizeOrderSummary),
      meta: createPaginationMeta(page, limit, total),
    });
  } catch (error) {
    next(error);
  }
};
export const getMyOrderDetail = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureActiveRole(req, Role.USER);
    const orderId = parseIdParam(req.params.id, "Order ID");
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: user.id },
      include: orderInclude,
    });
    if (!order) {
      throw new AppError("Pesanan tidak ditemukan.", 404);
    }
    return res.status(200).json({
      success: true,
      message: "Detail pesanan berhasil diambil.",
      data: normalizeOrder(order),
    });
  } catch (error) {
    next(error);
  }
};
export const getSellerOrders = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const seller = ensureActiveRole(req, Role.SELLER);
    const { page, limit, skip } = getPagination(req);
    const { status, paymentStatus, deliveryMethod } = req.query;
    const store = await getSellerStore(seller.id);
    const where: Prisma.OrderWhereInput = { storeId: store.id };
    if (status) {
      if (!isValidEnumValue(OrderStatus, status)) {
        throw new AppError("Status pesanan tidak valid.", 400);
      }
      where.status = status;
    }
    if (paymentStatus) {
      if (!isValidEnumValue(PaymentStatus, paymentStatus)) {
        throw new AppError("Status pembayaran tidak valid.", 400);
      }
      where.paymentStatus = paymentStatus;
    }
    if (deliveryMethod) {
      if (!isValidEnumValue(DeliveryMethod, deliveryMethod)) {
        throw new AppError("Metode pengiriman tidak valid.", 400);
      }
      where.deliveryMethod = deliveryMethod;
    }
    const [orders, total] = await prisma.$transaction([
      prisma.order.findMany({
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
      prisma.order.count({ where }),
    ]);
    return res.status(200).json({
      success: true,
      message: "Data pesanan toko berhasil diambil.",
      data: orders.map(normalizeOrderSummary),
      meta: createPaginationMeta(page, limit, total),
    });
  } catch (error) {
    next(error);
  }
};
export const getSellerOrderDetail = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const seller = ensureActiveRole(req, Role.SELLER);
    const orderId = parseIdParam(req.params.id, "Order ID");
    const store = await getSellerStore(seller.id);
    const order = await prisma.order.findFirst({
      where: { id: orderId, storeId: store.id },
      include: orderInclude,
    });
    if (!order) {
      throw new AppError("Pesanan tidak ditemukan.", 404);
    }
    return res.status(200).json({
      success: true,
      message: "Detail pesanan toko berhasil diambil.",
      data: normalizeOrder(order),
    });
  } catch (error) {
    next(error);
  }
};
export const updateOrderStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const seller = ensureActiveRole(req, Role.SELLER);
    const orderId = parseIdParam(req.params.id, "Order ID");
    const { status, note } = req.body;
    if (!isValidEnumValue(OrderStatus, status)) {
      throw new AppError("Status pesanan tidak valid.", 400);
    }
    if (
      status !== OrderStatus.MENUNGGU_PENGIRIM &&
      status !== OrderStatus.DIKEMBALIKAN
    ) {
      throw new AppError(
        "Seller hanya boleh mengubah status ke MENUNGGU_PENGIRIM atau DIKEMBALIKAN.",
        400,
      );
    }
    const cleanNote = sanitizeNullableText(note, {
      maxLength: 500,
      trim: true,
      allowNewLines: true,
    });
    const updatedOrder = await prisma.$transaction(async (tx) => {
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
        throw new AppError("Pesanan tidak ditemukan.", 404);
      }
      if (order.store.sellerId !== seller.id) {
        throw new AppError(
          "Kamu tidak memiliki akses untuk mengubah pesanan toko ini.",
          403,
        );
      }
      validateOrderStatusTransition(order.status, status);
      if (
        status === OrderStatus.MENUNGGU_PENGIRIM &&
        order.paymentStatus !== PaymentStatus.PAID
      ) {
        throw new AppError(
          "Pesanan belum dibayar, seller belum bisa memproses pengiriman.",
          400,
        );
      }
      if (status === OrderStatus.DIKEMBALIKAN) {
        await restoreOrderStock(tx, order.id);
        await refundOrderIfNeeded({ tx, order, changedById: seller.id });
        await tx.deliveryJob.updateMany({
          where: { orderId: order.id },
          data: {
            status: DeliveryJobStatus.CANCELLED,
            cancelledAt: new Date(),
          },
        });
      }
      await tx.order.update({
        where: { id: orderId },
        data: {
          status,
          paymentStatus:
            status === OrderStatus.DIKEMBALIKAN &&
            order.paymentStatus === PaymentStatus.PAID
              ? PaymentStatus.REFUNDED
              : order.paymentStatus,
          returnedAt:
            status === OrderStatus.DIKEMBALIKAN ? new Date() : order.returnedAt,
          statusHistories: {
            create: {
              oldStatus: order.status,
              newStatus: status,
              note:
                cleanNote ||
                (status === OrderStatus.MENUNGGU_PENGIRIM
                  ? "Pesanan selesai dikemas dan menunggu driver."
                  : "Pesanan dikembalikan oleh seller."),
              changedById: seller.id,
            },
          },
        },
      });
      if (status === OrderStatus.MENUNGGU_PENGIRIM) {
        const deliveryFee = toNumber(order.deliveryFee);
        const driverEarning = roundMoney(deliveryFee * 0.8);
        const pickupAddress = getStorePickupAddress(order.store);

        await tx.deliveryJob.upsert({
          where: { orderId: order.id },
          update: {
            status: DeliveryJobStatus.AVAILABLE,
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
            status: DeliveryJobStatus.AVAILABLE,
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
  } catch (error) {
    next(error);
  }
};
export const updatePaymentStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const seller = ensureActiveRole(req, Role.SELLER);
    const orderId = parseIdParam(req.params.id, "Order ID");
    const { paymentStatus } = req.body;
    if (!isValidEnumValue(PaymentStatus, paymentStatus)) {
      throw new AppError("Status pembayaran tidak valid.", 400);
    }
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { store: { select: { id: true, sellerId: true } } },
      });
      if (!order) {
        throw new AppError("Pesanan tidak ditemukan.", 404);
      }
      if (order.store.sellerId !== seller.id) {
        throw new AppError(
          "Kamu tidak memiliki akses untuk mengubah pembayaran pesanan toko ini.",
          403,
        );
      }
      let paidAt: Date | null = order.paidAt;
      if (paymentStatus === PaymentStatus.PAID) {
        paidAt = order.paidAt ?? new Date();
      }
      if (
        paymentStatus === PaymentStatus.PENDING ||
        paymentStatus === PaymentStatus.FAILED
      ) {
        paidAt = null;
      }
      if (paymentStatus === PaymentStatus.REFUNDED) {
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
  } catch (error) {
    next(error);
  }
};
export const markMyOrderAsCompleted = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureActiveRole(req, Role.USER);
    const orderId = parseIdParam(req.params.id, "Order ID");
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, userId: user.id },
      });
      if (!order) {
        throw new AppError("Pesanan tidak ditemukan.", 404);
      }
      if (order.status !== OrderStatus.SEDANG_DIKIRIM) {
        throw new AppError(
          "Pesanan hanya bisa diselesaikan saat status Sedang Dikirim.",
          400,
        );
      }
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.PESANAN_SELESAI,
          completedAt: new Date(),
          statusHistories: {
            create: {
              oldStatus: order.status,
              newStatus: OrderStatus.PESANAN_SELESAI,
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
  } catch (error) {
    next(error);
  }
};
export const requestReturnOrder = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureActiveRole(req, Role.USER);
    const orderId = parseIdParam(req.params.id, "Order ID");
    const { reason } = req.body;
    const cleanReason = sanitizeNullableText(reason, {
      maxLength: 500,
      trim: true,
      allowNewLines: true,
    });
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, userId: user.id },
      });
      if (!order) {
        throw new AppError("Pesanan tidak ditemukan.", 404);
      }
      if (
        order.status !== OrderStatus.SEDANG_DIKIRIM &&
        order.status !== OrderStatus.PESANAN_SELESAI
      ) {
        throw new AppError(
          "Pesanan hanya bisa dikembalikan saat status Sedang Dikirim atau Pesanan Selesai.",
          400,
        );
      }
      await restoreOrderStock(tx, order.id);
      await refundOrderIfNeeded({ tx, order, changedById: user.id });
      await tx.deliveryJob.updateMany({
        where: { orderId: order.id },
        data: { status: DeliveryJobStatus.CANCELLED, cancelledAt: new Date() },
      });
      return tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.DIKEMBALIKAN,
          paymentStatus:
            order.paymentStatus === PaymentStatus.PAID
              ? PaymentStatus.REFUNDED
              : order.paymentStatus,
          returnedAt: new Date(),
          statusHistories: {
            create: {
              oldStatus: order.status,
              newStatus: OrderStatus.DIKEMBALIKAN,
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
  } catch (error) {
    next(error);
  }
};
