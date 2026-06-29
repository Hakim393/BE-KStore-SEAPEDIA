import type { NextFunction, Request, Response } from "express";
import {
  DeliveryJobStatus,
  DeliveryMethod,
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
const getIdParam = (value: unknown, paramName = "id") => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError(`${paramName} tidak valid.`, 400);
  }
  return parsed;
};
const getSearchQuery = (value: unknown) => {
  if (!value) return "";
  return String(value).trim();
};
const parseBoolean = (value: unknown) => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const cleanValue = value.trim().toLowerCase();
    if (cleanValue === "true") return true;
    if (cleanValue === "false") return false;
  }
  return false;
};
const isValidEnumValue = <T extends Record<string, string>>(
  enumObject: T,
  value: unknown,
): value is T[keyof T] => {
  return typeof value === "string" && Object.values(enumObject).includes(value);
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
const toNumber = (
  value: Prisma.Decimal | number | string | null | undefined,
) => {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const createEnumCountRecord = <T extends Record<string, string>>(
  enumObject: T,
) => {
  return Object.values(enumObject).reduce<Record<string, number>>(
    (result, value) => {
      result[value] = 0;
      return result;
    },
    {},
  );
};
const groupByToRecord = (
  rows: any[],
  fieldName: string,
  fallback: Record<string, number>,
) => {
  const result: Record<string, number> = { ...fallback };
  rows.forEach((row) => {
    const key = String(row?.[fieldName] || "");
    if (!key) return;
    result[key] = toNumber(
      row?._count?.[fieldName] ?? row?._count ?? row?.count,
    );
  });
  return result;
};
const normalizeUserRoles = (user: { role: Role; roles?: { role: Role }[] }) => {
  const relationRoles = user.roles?.map((item) => item.role) || [];
  return Array.from(new Set([user.role, ...relationRoles]));
};
const normalizeUserForAdmin = (user: any) => {
  const ownedRoles = normalizeUserRoles(user);
  return {
    ...user,
    roles: ownedRoles,
    ownedRoles,
    wallet: normalizeWallet(user.wallet),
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
    storeAddress: order.store?.address || order.storeAddress,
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
const normalizeOrderDetail = (order: any) => {
  const subtotalAmount = toNumber(order.subtotalAmount);
  const discountAmount = toNumber(order.discountAmount);
  const deliveryFee = toNumber(order.deliveryFee);
  const taxAmount = toNumber(order.taxAmount);
  const totalAmount = toNumber(order.totalAmount);
  return {
    ...order,
    userName: order.user?.name || order.userName,
    storeName: order.store?.name || order.storeName,
    storeAddress: order.store?.address || order.storeAddress,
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
    deliveryJob: order.deliveryJob
      ? {
          ...order.deliveryJob,
          pickupAddress:
            order.deliveryJob.pickupAddress ||
            order.store?.address ||
            "Alamat toko belum tersedia",
          storeAddress:
            order.deliveryJob.pickupAddress ||
            order.store?.address ||
            "Alamat toko belum tersedia",
          deliveryFee: toNumber(order.deliveryJob.deliveryFee),
          driverEarning: toNumber(order.deliveryJob.driverEarning),
          earning: toNumber(order.deliveryJob.driverEarning),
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
const normalizeProduct = (product: any) => {
  return {
    ...product,
    price: toNumber(product.price),
    storeName: product.store?.name || product.storeName,
    categoryName: product.category?.name || product.categoryName,
  };
};
const normalizeWallet = (wallet: any) => {
  if (!wallet) return null;
  return { ...wallet, balance: toNumber(wallet.balance) };
};
const normalizeWalletTransaction = (transaction: any) => {
  return {
    ...transaction,
    amount: toNumber(transaction.amount),
    userName:
      transaction.wallet?.user?.name ||
      transaction.userName ||
      transaction.ownerName ||
      "-",
    ownerName:
      transaction.wallet?.user?.name ||
      transaction.ownerName ||
      transaction.userName ||
      "-",
    wallet: transaction.wallet
      ? { ...transaction.wallet, balance: toNumber(transaction.wallet.balance) }
      : undefined,
    order: transaction.order
      ? {
          ...transaction.order,
          totalAmount: toNumber(transaction.order.totalAmount),
          total: toNumber(transaction.order.totalAmount),
        }
      : null,
  };
};
const normalizeDeliveryJob = (job: any) => {
  const order = job.order ? normalizeOrderSummary(job.order) : null;
  const deliveryFee = toNumber(job.deliveryFee || order?.deliveryFee);
  const driverEarning = toNumber(job.driverEarning || job.earning);
  return {
    ...job,
    deliveryFee,
    driverEarning,
    earning: driverEarning,
    orderId: job.orderId || order?.id,
    orderNumber: job.orderNumber || order?.orderNumber,
    storeName: job.storeName || order?.storeName || order?.store?.name || "-",
    storeAddress:
      job.storeAddress ||
      job.pickupAddress ||
      order?.storeAddress ||
      order?.store?.address ||
      "Alamat toko belum tersedia",
    pickupAddress:
      job.pickupAddress ||
      job.storeAddress ||
      order?.storeAddress ||
      order?.store?.address ||
      "Alamat toko belum tersedia",
    shippingAddress:
      job.shippingAddress ||
      job.deliveryAddress ||
      order?.shippingAddress ||
      "Alamat pengiriman belum tersedia",
    deliveryMethod: job.deliveryMethod || order?.deliveryMethod || "REGULAR",
    paymentStatus: job.paymentStatus || order?.paymentStatus,
    paymentMethod: job.paymentMethod || order?.paymentMethod,
    total: toNumber(job.total || job.totalAmount || order?.totalAmount),
    totalAmount: toNumber(job.totalAmount || job.total || order?.totalAmount),
    order,
  };
};
const countUsersWithRole = (role: Role) => {
  return prisma.user.count({
    where: { OR: [{ role }, { roles: { some: { role } } }] },
  });
};
const getUserRoleListForAdminUpdate = (role: Role): Role[] => {
  if (role === Role.ADMIN) {
    return [Role.ADMIN];
  }
  if (role === Role.USER) {
    return [Role.USER];
  }
  return [Role.USER, role];
};
export const getAdminDashboard = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const [
      totalUsers,
      totalBuyers,
      totalSellers,
      totalDrivers,
      totalAdmins,
      totalStores,
      totalActiveStores,
      totalProducts,
      totalActiveProducts,
      totalOrders,
      totalProductReviews,
      totalApplicationReviews,
      totalWallets,
      revenueAggregate,
      walletBalanceAggregate,
      sellerIncomeAggregate,
      driverEarningAggregate,
      ordersByStatusRows,
      storesByStatusRows,
      productsByStatusRows,
      deliveryJobsByStatusRows,
      latestOrders,
      latestUsers,
      lowStockProducts,
    ] = await prisma.$transaction([
      prisma.user.count(),
      countUsersWithRole(Role.USER),
      countUsersWithRole(Role.SELLER),
      countUsersWithRole(Role.DRIVER),
      countUsersWithRole(Role.ADMIN),
      prisma.store.count(),
      prisma.store.count({ where: { status: StoreStatus.ACTIVE } }),
      prisma.product.count(),
      prisma.product.count({ where: { status: ProductStatus.ACTIVE } }),
      prisma.order.count(),
      prisma.productReview.count(),
      prisma.applicationReview.count(),
      prisma.wallet.count(),
      prisma.order.aggregate({
        where: { paymentStatus: PaymentStatus.PAID },
        _sum: { totalAmount: true },
      }),
      prisma.wallet.aggregate({ _sum: { balance: true } }),
      prisma.walletTransaction.aggregate({
        where: {
          type: WalletTransactionType.SELLER_INCOME,
          status: WalletTransactionStatus.SUCCESS,
        },
        _sum: { amount: true },
      }),
      prisma.walletTransaction.aggregate({
        where: {
          type: WalletTransactionType.DRIVER_EARNING,
          status: WalletTransactionStatus.SUCCESS,
        },
        _sum: { amount: true },
      }),
      prisma.order.groupBy({
        by: ["status"],
        _count: { status: true },
        orderBy: { status: "asc" },
      }),
      prisma.store.groupBy({
        by: ["status"],
        _count: { status: true },
        orderBy: { status: "asc" },
      }),
      prisma.product.groupBy({
        by: ["status"],
        _count: { status: true },
        orderBy: { status: "asc" },
      }),
      prisma.deliveryJob.groupBy({
        by: ["status"],
        _count: { status: true },
        orderBy: { status: "asc" },
      }),
      prisma.order.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          deliveryMethod: true,
          shippingAddress: true,
          subtotalAmount: true,
          discountAmount: true,
          deliveryFee: true,
          taxAmount: true,
          totalAmount: true,
          createdAt: true,
          user: { select: { id: true, name: true, email: true } },
          store: {
            select: { id: true, name: true, slug: true, address: true },
          },
        },
      }),
      prisma.user.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          activeRole: true,
          createdAt: true,
          roles: { select: { role: true } },
        },
      }),
      prisma.product.findMany({
        where: { stock: { lte: 5 } },
        take: 5,
        orderBy: { stock: "asc" },
        select: {
          id: true,
          name: true,
          slug: true,
          price: true,
          stock: true,
          status: true,
          store: { select: { id: true, name: true, slug: true } },
        },
      }),
    ]);
    const totalReviews = totalProductReviews + totalApplicationReviews;
    const revenue = toNumber(revenueAggregate._sum.totalAmount);
    const walletBalance = toNumber(walletBalanceAggregate._sum.balance);
    const sellerIncome = toNumber(sellerIncomeAggregate._sum.amount);
    const driverEarning = toNumber(driverEarningAggregate._sum.amount);
    const ordersByStatus = groupByToRecord(
      ordersByStatusRows,
      "status",
      createEnumCountRecord(OrderStatus),
    );
    const storesByStatus = groupByToRecord(
      storesByStatusRows,
      "status",
      createEnumCountRecord(StoreStatus),
    );
    const productsByStatus = groupByToRecord(
      productsByStatusRows,
      "status",
      createEnumCountRecord(ProductStatus),
    );
    const deliveryJobsByStatus = groupByToRecord(
      deliveryJobsByStatusRows,
      "status",
      createEnumCountRecord(DeliveryJobStatus),
    );
    const summary = {
      totalUsers,
      totalBuyers,
      totalSellers,
      totalDrivers,
      totalAdmins,
      totalStores,
      totalActiveStores,
      totalProducts,
      totalActiveProducts,
      totalOrders,
      totalReviews,
      totalProductReviews,
      totalApplicationReviews,
      totalWallets,
      revenue,
      totalRevenue: revenue,
      totalGmv: revenue,
      walletBalance,
      totalWalletBalance: walletBalance,
      sellerIncome,
      totalSellerIncome: sellerIncome,
      driverEarning,
      totalDriverEarning: driverEarning,
    };
    return res
      .status(200)
      .json({
        success: true,
        message: "Data dashboard admin berhasil diambil.",
        data: {
          /** * Field top-level untuk frontend lama. */ ...summary,
          /** * Field nested untuk frontend/service baru. */ summary,
          ordersByStatus,
          storesByStatus,
          productsByStatus,
          deliveryJobsByStatus,
          latestOrders: latestOrders.map(normalizeOrderSummary),
          latestUsers: latestUsers.map(normalizeUserForAdmin),
          lowStockProducts: lowStockProducts.map(normalizeProduct),
        },
      });
  } catch (error) {
    next(error);
  }
};
export const getAllUsers = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const search = getSearchQuery(req.query.search);
    const { role, activeRole } = req.query;
    const andFilters: Prisma.UserWhereInput[] = [];
    if (search) {
      andFilters.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
        ],
      });
    }
    if (role) {
      if (!isValidEnumValue(Role, role)) {
        throw new AppError("Role tidak valid.", 400);
      }
      andFilters.push({ OR: [{ role }, { roles: { some: { role } } }] });
    }
    if (activeRole) {
      if (!isValidEnumValue(Role, activeRole)) {
        throw new AppError("Active role tidak valid.", 400);
      }
      andFilters.push({ activeRole });
    }
    const where: Prisma.UserWhereInput =
      andFilters.length > 0 ? { AND: andFilters } : {};
    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          activeRole: true,
          phone: true,
          address: true,
          createdAt: true,
          updatedAt: true,
          roles: {
            select: { role: true, createdAt: true },
            orderBy: { createdAt: "asc" },
          },
          wallet: {
            select: {
              id: true,
              balance: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          store: { select: { id: true, name: true, slug: true, status: true } },
          _count: {
            select: {
              orders: true,
              productReviews: true,
              applicationReviews: true,
              addresses: true,
            },
          },
        },
      }),
      prisma.user.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data user berhasil diambil.",
        data: users.map(normalizeUserForAdmin),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const getUserById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getIdParam(req.params.id, "User ID");
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        activeRole: true,
        phone: true,
        address: true,
        createdAt: true,
        updatedAt: true,
        roles: {
          select: { role: true, createdAt: true },
          orderBy: { createdAt: "asc" },
        },
        wallet: {
          select: { id: true, balance: true, createdAt: true, updatedAt: true },
        },
        addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
            createdAt: true,
          },
        },
        orders: {
          take: 5,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            orderNumber: true,
            status: true,
            paymentStatus: true,
            paymentMethod: true,
            deliveryMethod: true,
            subtotalAmount: true,
            discountAmount: true,
            deliveryFee: true,
            taxAmount: true,
            totalAmount: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            orders: true,
            productReviews: true,
            applicationReviews: true,
            addresses: true,
          },
        },
      },
    });
    if (!user) {
      throw new AppError("User tidak ditemukan.", 404);
    }
    return res
      .status(200)
      .json({
        success: true,
        message: "Detail user berhasil diambil.",
        data: {
          ...normalizeUserForAdmin(user),
          orders: user.orders.map(normalizeOrderSummary),
        },
      });
  } catch (error) {
    next(error);
  }
};
export const updateUserRole = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getIdParam(req.params.id, "User ID");
    const { role } = req.body;
    if (!isValidEnumValue(Role, role)) {
      throw new AppError("Role tidak valid.", 400);
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        activeRole: true,
        roles: { select: { role: true } },
      },
    });
    if (!user) {
      throw new AppError("User tidak ditemukan.", 404);
    }
    const userOwnedRoles = normalizeUserRoles(user);
    if (userOwnedRoles.includes(Role.ADMIN) && role !== Role.ADMIN) {
      const totalAdmin = await countUsersWithRole(Role.ADMIN);
      if (totalAdmin <= 1) {
        throw new AppError("Tidak bisa mengubah role admin terakhir.", 400);
      }
    }
    const nextRoles: Role[] = getUserRoleListForAdminUpdate(role);
    const updatedUser = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { role, activeRole: role },
      });
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.createMany({
        data: nextRoles.map((itemRole) => ({ userId, role: itemRole })),
        skipDuplicates: true,
      });
      if (nextRoles.includes(Role.USER)) {
        await tx.cart.upsert({
          where: { userId },
          update: {},
          create: { userId },
        });
        await tx.wallet.upsert({
          where: { userId },
          update: {},
          create: { userId, balance: 0 },
        });
      }
      return tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          activeRole: true,
          phone: true,
          address: true,
          createdAt: true,
          updatedAt: true,
          roles: {
            select: { role: true, createdAt: true },
            orderBy: { createdAt: "asc" },
          },
          wallet: {
            select: {
              id: true,
              balance: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      });
    });
    return res
      .status(200)
      .json({
        success: true,
        message: "Role user berhasil diperbarui.",
        data: normalizeUserForAdmin(updatedUser),
      });
  } catch (error) {
    next(error);
  }
};
export const deleteUser = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getIdParam(req.params.id, "User ID");
    if (req.user?.id === userId) {
      throw new AppError("Kamu tidak bisa menghapus akun sendiri.", 400);
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, roles: { select: { role: true } } },
    });
    if (!user) {
      throw new AppError("User tidak ditemukan.", 404);
    }
    const userOwnedRoles = normalizeUserRoles(user);
    if (userOwnedRoles.includes(Role.ADMIN)) {
      const totalAdmin = await countUsersWithRole(Role.ADMIN);
      if (totalAdmin <= 1) {
        throw new AppError("Tidak bisa menghapus admin terakhir.", 400);
      }
    }
    try {
      await prisma.user.delete({ where: { id: userId } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2003"
      ) {
        throw new AppError(
          "User tidak bisa dihapus karena masih memiliki data yang terhubung.",
          409,
        );
      }
      throw error;
    }
    return res
      .status(200)
      .json({
        success: true,
        message: "User berhasil dihapus.",
        data: { deletedUserId: userId },
      });
  } catch (error) {
    next(error);
  }
};
export const getAllStoresForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const search = getSearchQuery(req.query.search);
    const { status } = req.query;
    const where: Prisma.StoreWhereInput = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) {
      if (!isValidEnumValue(StoreStatus, status)) {
        throw new AppError("Status toko tidak valid.", 400);
      }
      where.status = status;
    }
    const [stores, total] = await prisma.$transaction([
      prisma.store.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          seller: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              activeRole: true,
            },
          },
          _count: { select: { products: true, orders: true } },
        },
      }),
      prisma.store.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data toko berhasil diambil.",
        data: stores,
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const updateStoreStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const storeId = getIdParam(req.params.id, "Store ID");
    const { status } = req.body;
    if (!isValidEnumValue(StoreStatus, status)) {
      throw new AppError("Status toko tidak valid.", 400);
    }
    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      throw new AppError("Toko tidak ditemukan.", 404);
    }
    const updatedStore = await prisma.store.update({
      where: { id: storeId },
      data: { status },
      include: {
        seller: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            activeRole: true,
          },
        },
      },
    });
    return res
      .status(200)
      .json({
        success: true,
        message: "Status toko berhasil diperbarui.",
        data: updatedStore,
      });
  } catch (error) {
    next(error);
  }
};
export const getAllProductsForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const search = getSearchQuery(req.query.search);
    const { status, storeId, categoryId } = req.query;
    const where: Prisma.ProductWhereInput = {};
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
      ];
    }
    if (status) {
      if (!isValidEnumValue(ProductStatus, status)) {
        throw new AppError("Status produk tidak valid.", 400);
      }
      where.status = status;
    }
    if (storeId) {
      where.storeId = getIdParam(storeId, "Store ID");
    }
    if (categoryId) {
      where.categoryId = getIdParam(categoryId, "Category ID");
    }
    const [products, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          store: { select: { id: true, name: true, slug: true, status: true } },
          category: { select: { id: true, name: true, slug: true } },
          _count: {
            select: { productReviews: true, orderItems: true, cartItems: true },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data produk berhasil diambil.",
        data: products.map(normalizeProduct),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const updateProductStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const productId = getIdParam(req.params.id, "Product ID");
    const { status } = req.body;
    if (!isValidEnumValue(ProductStatus, status)) {
      throw new AppError("Status produk tidak valid.", 400);
    }
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { store: { select: { id: true, status: true } } },
    });
    if (!product) {
      throw new AppError("Produk tidak ditemukan.", 404);
    }
    if (
      status === ProductStatus.ACTIVE &&
      product.store.status !== StoreStatus.ACTIVE
    ) {
      throw new AppError(
        "Produk tidak bisa diaktifkan karena toko sedang tidak aktif.",
        400,
      );
    }
    const updatedProduct = await prisma.product.update({
      where: { id: productId },
      data: { status },
      include: {
        store: { select: { id: true, name: true, slug: true } },
        category: { select: { id: true, name: true, slug: true } },
      },
    });
    return res
      .status(200)
      .json({
        success: true,
        message: "Status produk berhasil diperbarui.",
        data: normalizeProduct(updatedProduct),
      });
  } catch (error) {
    next(error);
  }
};
export const getAllOrdersForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const { status, paymentStatus, deliveryMethod, storeId, userId } =
      req.query;
    const where: Prisma.OrderWhereInput = {};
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
    if (storeId) {
      where.storeId = getIdParam(storeId, "Store ID");
    }
    if (userId) {
      where.userId = getIdParam(userId, "User ID");
    }
    const [orders, total] = await prisma.$transaction([
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, name: true, email: true } },
          store: {
            select: { id: true, name: true, slug: true, address: true },
          },
          deliveryJob: {
            select: {
              id: true,
              status: true,
              driverId: true,
              pickupAddress: true,
            },
          },
          _count: { select: { items: true, statusHistories: true } },
        },
      }),
      prisma.order.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data pesanan berhasil diambil.",
        data: orders.map(normalizeOrderSummary),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const getOrderDetailForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const orderId = getIdParam(req.params.id, "Order ID");
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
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
            address: true,
            sellerId: true,
          },
        },
        items: {
          include: {
            product: {
              select: { id: true, name: true, slug: true, imageUrl: true },
            },
          },
        },
        voucher: true,
        promo: true,
        discountUsage: true,
        deliveryJob: {
          include: {
            driver: {
              select: { id: true, name: true, email: true, phone: true },
            },
          },
        },
        walletTransactions: { orderBy: { createdAt: "desc" } },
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
      },
    });
    if (!order) {
      throw new AppError("Pesanan tidak ditemukan.", 404);
    }
    return res
      .status(200)
      .json({
        success: true,
        message: "Detail pesanan berhasil diambil.",
        data: normalizeOrderDetail(order),
      });
  } catch (error) {
    next(error);
  }
};
export const getAllDeliveryJobsForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const { status, driverId, orderId, deliveryMethod } = req.query;
    const where: Prisma.DeliveryJobWhereInput = {};
    if (status) {
      if (!isValidEnumValue(DeliveryJobStatus, status)) {
        throw new AppError("Status delivery job tidak valid.", 400);
      }
      where.status = status;
    }
    if (driverId) {
      where.driverId = getIdParam(driverId, "Driver ID");
    }
    if (orderId) {
      where.orderId = getIdParam(orderId, "Order ID");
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
        include: {
          driver: {
            select: { id: true, name: true, email: true, phone: true },
          },
          order: {
            include: {
              user: { select: { id: true, name: true, email: true } },
              store: {
                select: { id: true, name: true, slug: true, address: true },
              },
            },
          },
        },
      }),
      prisma.deliveryJob.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data delivery job berhasil diambil.",
        data: jobs.map(normalizeDeliveryJob),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const getAllWalletTransactionsForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const { type, status, userId, orderId } = req.query;
    const where: Prisma.WalletTransactionWhereInput = {};
    if (type) {
      if (!isValidEnumValue(WalletTransactionType, type)) {
        throw new AppError("Tipe transaksi wallet tidak valid.", 400);
      }
      where.type = type;
    }
    if (status) {
      if (!isValidEnumValue(WalletTransactionStatus, status)) {
        throw new AppError("Status transaksi wallet tidak valid.", 400);
      }
      where.status = status;
    }
    if (userId) {
      where.wallet = { userId: getIdParam(userId, "User ID") };
    }
    if (orderId) {
      where.orderId = getIdParam(orderId, "Order ID");
    }
    const [transactions, total] = await prisma.$transaction([
      prisma.walletTransaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          wallet: {
            include: {
              user: {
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
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              paymentStatus: true,
              totalAmount: true,
            },
          },
        },
      }),
      prisma.walletTransaction.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data transaksi wallet berhasil diambil.",
        data: transactions.map(normalizeWalletTransaction),
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const getAllProductReviewsForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const { productId, userId } = req.query;
    const where: Prisma.ProductReviewWhereInput = {};
    if (productId) {
      where.productId = getIdParam(productId, "Product ID");
    }
    if (userId) {
      where.userId = getIdParam(userId, "User ID");
    }
    const [reviews, total] = await prisma.$transaction([
      prisma.productReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: { select: { id: true, name: true, email: true } },
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              store: { select: { id: true, name: true, slug: true } },
            },
          },
        },
      }),
      prisma.productReview.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data review produk berhasil diambil.",
        data: reviews,
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const deleteProductReviewForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reviewId = getIdParam(req.params.id, "Review ID");
    const review = await prisma.productReview.findUnique({
      where: { id: reviewId },
    });
    if (!review) {
      throw new AppError("Review produk tidak ditemukan.", 404);
    }
    await prisma.productReview.delete({ where: { id: reviewId } });
    return res
      .status(200)
      .json({
        success: true,
        message: "Review produk berhasil dihapus.",
        data: { deletedReviewId: reviewId },
      });
  } catch (error) {
    next(error);
  }
};
export const getAllApplicationReviewsForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { page, limit, skip } = getPagination(req);
    const { userId, guestOnly } = req.query;
    const where: Prisma.ApplicationReviewWhereInput = {};
    if (userId) {
      where.userId = getIdParam(userId, "User ID");
    }
    if (guestOnly !== undefined && parseBoolean(guestOnly)) {
      where.userId = null;
    }
    const [reviews, total] = await prisma.$transaction([
      prisma.applicationReview.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.applicationReview.count({ where }),
    ]);
    return res
      .status(200)
      .json({
        success: true,
        message: "Data review aplikasi berhasil diambil.",
        data: reviews,
        meta: createPaginationMeta(page, limit, total),
      });
  } catch (error) {
    next(error);
  }
};
export const deleteApplicationReviewForAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const reviewId = getIdParam(req.params.id, "Application Review ID");
    const review = await prisma.applicationReview.findUnique({
      where: { id: reviewId },
    });
    if (!review) {
      throw new AppError("Review aplikasi tidak ditemukan.", 404);
    }
    await prisma.applicationReview.delete({ where: { id: reviewId } });
    return res
      .status(200)
      .json({
        success: true,
        message: "Review aplikasi berhasil dihapus.",
        data: { deletedReviewId: reviewId },
      });
  } catch (error) {
    next(error);
  }
};
