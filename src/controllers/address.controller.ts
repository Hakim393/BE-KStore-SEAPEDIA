import type { NextFunction, Request, Response } from "express";
import { Role } from "@prisma/client";
import prisma from "../config/prisma";
import { AppError } from "../middleware/error.middleware";
import { sanitizeNullableText, sanitizeText } from "../utils/sanitize";

const parseId = (value: unknown, fieldName = "ID") => {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError(`${fieldName} tidak valid.`, 400);
  }

  return id;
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

const ensureAuthenticatedUser = (req: Request) => {
  if (!req.user) {
    throw new AppError("Silakan login terlebih dahulu.", 401);
  }

  return req.user;
};

const ensureBuyerCapability = (req: Request) => {
  const user = ensureAuthenticatedUser(req);

  /**
   * Di project ini USER merepresentasikan Buyer/Pembeli.
   * Address digunakan untuk kebutuhan checkout buyer.
   */
  const hasBuyerRole =
    user.role === Role.USER ||
    user.activeRole === Role.USER ||
    user.roles.includes(Role.USER);

  if (!hasBuyerRole) {
    throw new AppError(
      "Akses ditolak. Fitur alamat hanya tersedia untuk Buyer.",
      403,
    );
  }

  return user;
};

const formatAddress = (address: {
  id: number;
  label: string;
  receiverName: string;
  receiverPhone: string;
  fullAddress: string;
  city: string | null;
  province: string | null;
  postalCode: string | null;
  isDefault: boolean;
  userId: number;
  createdAt: Date;
  updatedAt: Date;
}) => {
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

const getAddressByOwner = async (addressId: number, userId: number) => {
  const address = await prisma.buyerAddress.findFirst({
    where: {
      id: addressId,
      userId,
    },
  });

  if (!address) {
    throw new AppError("Alamat tidak ditemukan.", 404);
  }

  return address;
};

export const getMyAddresses = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureBuyerCapability(req);

    const addresses = await prisma.buyerAddress.findMany({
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
  } catch (error) {
    next(error);
  }
};

export const getMyAddressById = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureBuyerCapability(req);
    const addressId = parseId(req.params.id, "ID alamat");

    const address = await getAddressByOwner(addressId, user.id);

    return res.status(200).json({
      success: true,
      message: "Detail alamat berhasil diambil.",
      data: formatAddress(address),
    });
  } catch (error) {
    next(error);
  }
};

export const createAddress = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureBuyerCapability(req);

    const {
      label,
      receiverName,
      receiverPhone,
      fullAddress,
      city,
      province,
      postalCode,
      isDefault,
    } = req.body;

    const cleanLabel = sanitizeText(label, {
      maxLength: 100,
      trim: true,
      allowNewLines: false,
    });

    const cleanReceiverName = sanitizeText(receiverName, {
      maxLength: 100,
      trim: true,
      allowNewLines: false,
    });

    const cleanReceiverPhone = sanitizeText(receiverPhone, {
      maxLength: 30,
      trim: true,
      allowNewLines: false,
    });

    const cleanFullAddress = sanitizeText(fullAddress, {
      maxLength: 1000,
      trim: true,
      allowNewLines: true,
    });

    const cleanCity = sanitizeNullableText(city, {
      maxLength: 100,
      trim: true,
      allowNewLines: false,
    });

    const cleanProvince = sanitizeNullableText(province, {
      maxLength: 100,
      trim: true,
      allowNewLines: false,
    });

    const cleanPostalCode = sanitizeNullableText(postalCode, {
      maxLength: 20,
      trim: true,
      allowNewLines: false,
    });

    if (!cleanLabel) {
      throw new AppError("Label alamat wajib diisi.", 400);
    }

    if (!cleanReceiverName) {
      throw new AppError("Nama penerima wajib diisi.", 400);
    }

    if (!cleanReceiverPhone) {
      throw new AppError("Nomor telepon penerima wajib diisi.", 400);
    }

    if (!cleanFullAddress) {
      throw new AppError("Alamat lengkap wajib diisi.", 400);
    }

    const addressCount = await prisma.buyerAddress.count({
      where: {
        userId: user.id,
      },
    });

    /**
     * Kalau alamat pertama, otomatis jadi default.
     * Kalau user mengirim isDefault true, alamat baru jadi default.
     */
    const shouldBeDefault = addressCount === 0 || parseBoolean(isDefault);

    const createdAddress = await prisma.$transaction(async (tx) => {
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
  } catch (error) {
    next(error);
  }
};

export const updateAddress = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureBuyerCapability(req);
    const addressId = parseId(req.params.id, "ID alamat");

    await getAddressByOwner(addressId, user.id);

    const {
      label,
      receiverName,
      receiverPhone,
      fullAddress,
      city,
      province,
      postalCode,
      isDefault,
    } = req.body;

    const updateData: {
      label?: string;
      receiverName?: string;
      receiverPhone?: string;
      fullAddress?: string;
      city?: string | null;
      province?: string | null;
      postalCode?: string | null;
      isDefault?: boolean;
    } = {};

    if (label !== undefined) {
      const cleanLabel = sanitizeText(label, {
        maxLength: 100,
        trim: true,
        allowNewLines: false,
      });

      if (!cleanLabel) {
        throw new AppError("Label alamat tidak boleh kosong.", 400);
      }

      updateData.label = cleanLabel;
    }

    if (receiverName !== undefined) {
      const cleanReceiverName = sanitizeText(receiverName, {
        maxLength: 100,
        trim: true,
        allowNewLines: false,
      });

      if (!cleanReceiverName) {
        throw new AppError("Nama penerima tidak boleh kosong.", 400);
      }

      updateData.receiverName = cleanReceiverName;
    }

    if (receiverPhone !== undefined) {
      const cleanReceiverPhone = sanitizeText(receiverPhone, {
        maxLength: 30,
        trim: true,
        allowNewLines: false,
      });

      if (!cleanReceiverPhone) {
        throw new AppError("Nomor telepon penerima tidak boleh kosong.", 400);
      }

      updateData.receiverPhone = cleanReceiverPhone;
    }

    if (fullAddress !== undefined) {
      const cleanFullAddress = sanitizeText(fullAddress, {
        maxLength: 1000,
        trim: true,
        allowNewLines: true,
      });

      if (!cleanFullAddress) {
        throw new AppError("Alamat lengkap tidak boleh kosong.", 400);
      }

      updateData.fullAddress = cleanFullAddress;
    }

    if (city !== undefined) {
      updateData.city = sanitizeNullableText(city, {
        maxLength: 100,
        trim: true,
        allowNewLines: false,
      });
    }

    if (province !== undefined) {
      updateData.province = sanitizeNullableText(province, {
        maxLength: 100,
        trim: true,
        allowNewLines: false,
      });
    }

    if (postalCode !== undefined) {
      updateData.postalCode = sanitizeNullableText(postalCode, {
        maxLength: 20,
        trim: true,
        allowNewLines: false,
      });
    }

    if (isDefault !== undefined) {
      updateData.isDefault = parseBoolean(isDefault);
    }

    if (Object.keys(updateData).length === 0) {
      throw new AppError("Tidak ada data alamat yang diperbarui.", 400);
    }

    const updatedAddress = await prisma.$transaction(async (tx) => {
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
  } catch (error) {
    next(error);
  }
};

export const setDefaultAddress = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureBuyerCapability(req);
    const addressId = parseId(req.params.id, "ID alamat");

    await getAddressByOwner(addressId, user.id);

    const updatedAddress = await prisma.$transaction(async (tx) => {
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
  } catch (error) {
    next(error);
  }
};

export const deleteAddress = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = ensureBuyerCapability(req);
    const addressId = parseId(req.params.id, "ID alamat");

    const address = await getAddressByOwner(addressId, user.id);

    const result = await prisma.$transaction(async (tx) => {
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
  } catch (error) {
    next(error);
  }
};
