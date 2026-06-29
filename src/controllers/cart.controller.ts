import type { NextFunction, Request, Response } from "express";
import { ProductStatus, StoreStatus } from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";

const getUserId = (req: Request) => {
  if (!req.user) {
    throw new AppError("Silakan login terlebih dahulu.", 401);
  }

  return req.user.id;
};

const parseIdParam = (value: unknown, paramName = "id") => {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError(`${paramName} tidak valid.`, 400);
  }

  return parsed;
};

const parseQuantity = (value: unknown) => {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new AppError("Quantity harus berupa angka minimal 1.", 400);
  }

  return parsed;
};

const toNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const getUniqueStoreIdsFromItems = (items: any[]) => {
  const storeIds = items
    .map((item) => Number(item?.product?.storeId || item?.storeId))
    .filter((storeId) => Number.isInteger(storeId) && storeId > 0);

  return Array.from(new Set(storeIds));
};

const getLegacyCartStoreId = (items: any[]) => {
  const uniqueStoreIds = getUniqueStoreIdsFromItems(items);

  if (uniqueStoreIds.length === 1) {
    return uniqueStoreIds[0];
  }

  return null;
};

const buildStoreGroups = (items: any[]) => {
  const groups = new Map<
    number,
    {
      storeId: number;
      storeName: string;
      storeSlug?: string;
      storeLogoUrl?: string | null;
      storeStatus?: StoreStatus;
      items: any[];
      totalItems: number;
      totalQuantity: number;
      subtotal: number;
      totalAmount: number;
    }
  >();

  items.forEach((item) => {
    const storeId = Number(item.storeId || item.product?.storeId || 0);

    if (!storeId) return;

    const existingGroup = groups.get(storeId);
    const store = item.product?.store;
    const subtotal = toNumber(item.subtotal);

    if (existingGroup) {
      existingGroup.items.push(item);
      existingGroup.totalItems += 1;
      existingGroup.totalQuantity += toNumber(item.quantity);
      existingGroup.subtotal += subtotal;
      existingGroup.totalAmount += subtotal;
      return;
    }

    groups.set(storeId, {
      storeId,
      storeName: item.storeName || store?.name || "Toko Seapedia",
      storeSlug: store?.slug,
      storeLogoUrl: store?.logoUrl,
      storeStatus: store?.status,
      items: [item],
      totalItems: 1,
      totalQuantity: toNumber(item.quantity),
      subtotal,
      totalAmount: subtotal,
    });
  });

  return Array.from(groups.values());
};

const formatCart = (cart: any) => {
  if (!cart) {
    return {
      id: null,
      userId: null,
      storeId: null,
      store: null,
      items: [],
      storeGroups: [],
      totalItems: 0,
      totalQuantity: 0,
      subtotal: 0,
      totalAmount: 0,
    };
  }

  const items = Array.isArray(cart.items)
    ? cart.items.map((item: any) => {
        const product = item.product;
        const price = toNumber(product?.price);
        const quantity = toNumber(item.quantity);
        const subtotal = price * quantity;
        const storeId = toNumber(product?.storeId);
        const storeName = product?.store?.name || "Toko Seapedia";

        return {
          id: item.id,
          quantity,
          productId: item.productId,

          productName: product?.name || "Produk Fashion",
          productPrice: price,
          productImageUrl: product?.imageUrl || "",
          storeId,
          storeName,

          product: {
            id: product?.id,
            name: product?.name,
            slug: product?.slug,
            description: product?.description,
            price,
            stock: product?.stock,
            imageUrl: product?.imageUrl,
            status: product?.status,
            storeId,
            category: product?.category,
            store: product?.store,
          },

          subtotal,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        };
      })
    : [];

  const totalQuantity = items.reduce((total: number, item: any) => {
    return total + toNumber(item.quantity);
  }, 0);

  const totalAmount = items.reduce((total: number, item: any) => {
    return total + toNumber(item.subtotal);
  }, 0);

  const legacyStoreId = getLegacyCartStoreId(items);
  const storeGroups = buildStoreGroups(items);
  const singleStoreGroup =
    storeGroups.length === 1
      ? {
          id: storeGroups[0].storeId,
          name: storeGroups[0].storeName,
          slug: storeGroups[0].storeSlug,
          logoUrl: storeGroups[0].storeLogoUrl,
          status: storeGroups[0].storeStatus,
        }
      : null;

  return {
    id: cart.id,
    userId: cart.userId,

    /**
     * Untuk kompatibilitas lama:
     * - Kalau cart hanya berisi 1 toko, storeId diisi toko itu.
     * - Kalau cart berisi banyak toko, storeId null.
     */
    storeId: legacyStoreId,
    store: singleStoreGroup,

    items,
    storeGroups,
    totalItems: items.length,
    totalQuantity,
    subtotal: totalAmount,
    totalAmount,
    createdAt: cart.createdAt,
    updatedAt: cart.updatedAt,
  };
};

const getCartWithItems = async (userId: number) => {
  return prisma.cart.findUnique({
    where: {
      userId,
    },
    include: {
      store: {
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          status: true,
        },
      },
      items: {
        orderBy: {
          createdAt: "asc",
        },
        include: {
          product: {
            include: {
              store: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  logoUrl: true,
                  status: true,
                },
              },
              category: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
      },
    },
  });
};

const syncLegacyCartStoreId = async (cartId: number) => {
  const items = await prisma.cartItem.findMany({
    where: {
      cartId,
    },
    include: {
      product: {
        select: {
          storeId: true,
        },
      },
    },
  });

  const nextStoreId = getLegacyCartStoreId(items);

  await prisma.cart.update({
    where: {
      id: cartId,
    },
    data: {
      storeId: nextStoreId,
    },
  });
};

export const getCart = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getUserId(req);

    const cart = await getCartWithItems(userId);

    return res.status(200).json({
      success: true,
      message: "Data cart berhasil diambil.",
      data: formatCart(cart),
    });
  } catch (error) {
    next(error);
  }
};

export const addCartItem = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getUserId(req);
    const productId = parseIdParam(req.body.productId, "Product ID");
    const quantity = parseQuantity(req.body.quantity);

    const product = await prisma.product.findUnique({
      where: {
        id: productId,
      },
      include: {
        store: true,
      },
    });

    if (!product) {
      throw new AppError("Produk tidak ditemukan.", 404);
    }

    if (product.status !== ProductStatus.ACTIVE) {
      throw new AppError("Produk sedang tidak aktif.", 400);
    }

    if (product.store.status !== StoreStatus.ACTIVE) {
      throw new AppError("Toko dari produk ini sedang tidak aktif.", 400);
    }

    if (product.stock < quantity) {
      throw new AppError("Stok produk tidak mencukupi.", 400);
    }

    let cart = await prisma.cart.findUnique({
      where: {
        userId,
      },
      include: {
        items: true,
      },
    });

    if (!cart) {
      cart = await prisma.cart.create({
        data: {
          userId,

          /**
           * Untuk awal cart, storeId boleh diisi product.storeId.
           * Kalau nanti cart berisi banyak toko, storeId otomatis diset null.
           */
          storeId: product.storeId,
        },
        include: {
          items: true,
        },
      });
    }

    /**
     * MULTI-STORE CART:
     * Validasi single-store lama dihapus.
     * Sekarang user boleh masukin produk dari beberapa toko ke cart.
     * Checkout nanti yang akan memecah order per toko.
     */

    const existingItem = cart.items.find(
      (item) => item.productId === productId,
    );
    const newQuantity = existingItem
      ? existingItem.quantity + quantity
      : quantity;

    if (product.stock < newQuantity) {
      throw new AppError(
        `Stok produk tidak mencukupi. Stok tersedia hanya ${product.stock}.`,
        400,
      );
    }

    if (existingItem) {
      await prisma.cartItem.update({
        where: {
          id: existingItem.id,
        },
        data: {
          quantity: newQuantity,
        },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
        },
      });
    }

    await syncLegacyCartStoreId(cart.id);

    const updatedCart = await getCartWithItems(userId);

    return res.status(201).json({
      success: true,
      message: "Produk berhasil ditambahkan ke cart.",
      data: formatCart(updatedCart),
    });
  } catch (error) {
    next(error);
  }
};

export const updateCartItemQuantity = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getUserId(req);
    const cartItemId = parseIdParam(req.params.itemId, "Cart Item ID");
    const quantity = parseQuantity(req.body.quantity);

    const cart = await prisma.cart.findUnique({
      where: {
        userId,
      },
    });

    if (!cart) {
      throw new AppError("Cart tidak ditemukan.", 404);
    }

    const cartItem = await prisma.cartItem.findFirst({
      where: {
        id: cartItemId,
        cartId: cart.id,
      },
      include: {
        product: {
          include: {
            store: true,
          },
        },
      },
    });

    if (!cartItem) {
      throw new AppError("Item cart tidak ditemukan.", 404);
    }

    if (cartItem.product.status !== ProductStatus.ACTIVE) {
      throw new AppError("Produk sedang tidak aktif.", 400);
    }

    if (cartItem.product.store.status !== StoreStatus.ACTIVE) {
      throw new AppError("Toko dari produk ini sedang tidak aktif.", 400);
    }

    if (cartItem.product.stock < quantity) {
      throw new AppError(
        `Stok produk tidak mencukupi. Stok tersedia hanya ${cartItem.product.stock}.`,
        400,
      );
    }

    await prisma.cartItem.update({
      where: {
        id: cartItemId,
      },
      data: {
        quantity,
      },
    });

    await syncLegacyCartStoreId(cart.id);

    const updatedCart = await getCartWithItems(userId);

    return res.status(200).json({
      success: true,
      message: "Quantity cart berhasil diperbarui.",
      data: formatCart(updatedCart),
    });
  } catch (error) {
    next(error);
  }
};

export const removeCartItem = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getUserId(req);
    const cartItemId = parseIdParam(req.params.itemId, "Cart Item ID");

    const cart = await prisma.cart.findUnique({
      where: {
        userId,
      },
      include: {
        items: true,
      },
    });

    if (!cart) {
      throw new AppError("Cart tidak ditemukan.", 404);
    }

    const cartItem = cart.items.find((item) => item.id === cartItemId);

    if (!cartItem) {
      throw new AppError("Item cart tidak ditemukan.", 404);
    }

    await prisma.cartItem.delete({
      where: {
        id: cartItemId,
      },
    });

    await syncLegacyCartStoreId(cart.id);

    const updatedCart = await getCartWithItems(userId);

    return res.status(200).json({
      success: true,
      message: "Item cart berhasil dihapus.",
      data: formatCart(updatedCart),
    });
  } catch (error) {
    next(error);
  }
};

export const clearCart = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = getUserId(req);

    const cart = await prisma.cart.findUnique({
      where: {
        userId,
      },
    });

    if (!cart) {
      return res.status(200).json({
        success: true,
        message: "Cart sudah kosong.",
        data: formatCart(null),
      });
    }

    await prisma.$transaction([
      prisma.cartItem.deleteMany({
        where: {
          cartId: cart.id,
        },
      }),
      prisma.cart.update({
        where: {
          id: cart.id,
        },
        data: {
          storeId: null,
        },
      }),
    ]);

    const updatedCart = await getCartWithItems(userId);

    return res.status(200).json({
      success: true,
      message: "Cart berhasil dikosongkan.",
      data: formatCart(updatedCart),
    });
  } catch (error) {
    next(error);
  }
};
