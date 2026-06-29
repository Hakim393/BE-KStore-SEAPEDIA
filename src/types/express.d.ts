import type { Role } from "@prisma/client";

declare global {
  namespace Express {
    interface AuthUser {
      id: number;
      name?: string;
      email: string;

      /**
       * role dipertahankan untuk kompatibilitas kode lama.
       * Di project ini USER = Buyer.
       */
      role: Role;

      /**
       * activeRole adalah role yang sedang dipakai user pada session/token saat ini.
       * Authorization sebaiknya cek activeRole, bukan cuma role utama.
       */
      activeRole: Role;

      /**
       * Daftar semua role yang dimiliki user.
       * ["USER", "SELLER"] berarti user bisa jadi Buyer dan Seller.
       */
      roles: Role[];
    }

    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
