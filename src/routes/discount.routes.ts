import { Router } from "express";
import { Role } from "@prisma/client";
import {
  createPromo,
  createVoucher,
  deletePromo,
  deleteVoucher,
  getAllPromos,
  getAllVouchers,
  getPromoById,
  getVoucherById,
  updatePromo,
  updateVoucher,
  validateDiscountCode,
} from "../controllers/discount.controller";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Discounts
 *   description: Manajemen voucher, promo, dan validasi kode diskon SEAPEDIA
 */

/**
 * @swagger
 * /api/discounts/validate:
 *   post:
 *     summary: Validasi kode diskon
 *     tags: [Discounts]
 *     description: >
 *       Mengecek apakah kode voucher/promo valid untuk subtotal tertentu.
 *       Endpoint ini dipakai saat checkout untuk menghitung potongan harga.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - code
 *               - subtotal
 *             properties:
 *               code:
 *                 type: string
 *                 example: SEAPEDIA10
 *               subtotal:
 *                 type: number
 *                 example: 250000
 *               sourceType:
 *                 type: string
 *                 enum: [VOUCHER, PROMO]
 *                 example: VOUCHER
 *     responses:
 *       200:
 *         description: Kode diskon valid
 *       400:
 *         description: Kode diskon tidak aktif, expired, atau tidak memenuhi minimal pembelian
 *       404:
 *         description: Kode diskon tidak ditemukan
 */
router.post("/validate", validateDiscountCode);

/**
 * @swagger
 * /api/discounts/vouchers:
 *   get:
 *     summary: Ambil daftar voucher
 *     tags: [Discounts]
 *     description: >
 *       Mengambil daftar voucher. Bisa digunakan oleh frontend untuk menampilkan voucher.
 *       Gunakan query onlyAvailable=true untuk mengambil voucher yang aktif, belum expired, dan masih tersedia.
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 10
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           example: SEA
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *           example: true
 *       - in: query
 *         name: onlyAvailable
 *         schema:
 *           type: boolean
 *           example: true
 *     responses:
 *       200:
 *         description: Daftar voucher berhasil diambil
 */
router.get("/vouchers", getAllVouchers);

/**
 * @swagger
 * /api/discounts/vouchers/{id}:
 *   get:
 *     summary: Ambil detail voucher
 *     tags: [Discounts]
 *     description: Mengambil detail voucher berdasarkan ID.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     responses:
 *       200:
 *         description: Detail voucher berhasil diambil
 *       400:
 *         description: ID voucher tidak valid
 *       404:
 *         description: Voucher tidak ditemukan
 */
router.get("/vouchers/:id", getVoucherById);

/**
 * @swagger
 * /api/discounts/vouchers:
 *   post:
 *     summary: Buat voucher baru
 *     tags: [Discounts]
 *     description: Membuat voucher baru. Hanya admin yang boleh mengakses endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - code
 *               - name
 *               - discountType
 *               - discountValue
 *               - expiresAt
 *             properties:
 *               code:
 *                 type: string
 *                 example: SEAHEMAT50
 *               name:
 *                 type: string
 *                 example: Voucher Hemat 50 Ribu
 *               description:
 *                 type: string
 *                 example: Potongan Rp50.000 untuk transaksi minimal Rp250.000.
 *               discountType:
 *                 type: string
 *                 enum: [FIXED, PERCENTAGE]
 *                 example: FIXED
 *               discountValue:
 *                 type: number
 *                 example: 50000
 *               maxDiscount:
 *                 type: number
 *                 example: 50000
 *               minPurchase:
 *                 type: number
 *                 example: 250000
 *               remainingUsage:
 *                 type: integer
 *                 example: 100
 *               expiresAt:
 *                 type: string
 *                 format: date-time
 *                 example: "2027-12-31T23:59:59.000Z"
 *               isActive:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       201:
 *         description: Voucher berhasil dibuat
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya admin yang boleh mengakses
 *       409:
 *         description: Kode voucher sudah digunakan
 */
router.post(
  "/vouchers",
  authMiddleware,
  authorizeRoles(Role.ADMIN),
  createVoucher,
);

/**
 * @swagger
 * /api/discounts/vouchers/{id}:
 *   patch:
 *     summary: Update voucher
 *     tags: [Discounts]
 *     description: Mengubah data voucher. Hanya admin yang boleh mengakses endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               code:
 *                 type: string
 *                 example: SEAHEMAT50
 *               name:
 *                 type: string
 *                 example: Voucher Hemat 50 Ribu
 *               description:
 *                 type: string
 *                 example: Potongan Rp50.000 untuk transaksi minimal Rp250.000.
 *               discountType:
 *                 type: string
 *                 enum: [FIXED, PERCENTAGE]
 *                 example: FIXED
 *               discountValue:
 *                 type: number
 *                 example: 50000
 *               maxDiscount:
 *                 type: number
 *                 example: 50000
 *               minPurchase:
 *                 type: number
 *                 example: 250000
 *               remainingUsage:
 *                 type: integer
 *                 example: 100
 *               expiresAt:
 *                 type: string
 *                 format: date-time
 *                 example: "2027-12-31T23:59:59.000Z"
 *               isActive:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Voucher berhasil diperbarui
 *       400:
 *         description: Data input atau ID voucher tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya admin yang boleh mengakses
 *       404:
 *         description: Voucher tidak ditemukan
 *       409:
 *         description: Kode voucher sudah digunakan
 */
router.patch(
  "/vouchers/:id",
  authMiddleware,
  authorizeRoles(Role.ADMIN),
  updateVoucher,
);

/**
 * @swagger
 * /api/discounts/vouchers/{id}:
 *   delete:
 *     summary: Hapus voucher
 *     tags: [Discounts]
 *     description: Menghapus voucher berdasarkan ID. Hanya admin yang boleh mengakses endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     responses:
 *       200:
 *         description: Voucher berhasil dihapus
 *       400:
 *         description: ID voucher tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya admin yang boleh mengakses
 *       404:
 *         description: Voucher tidak ditemukan
 */
router.delete(
  "/vouchers/:id",
  authMiddleware,
  authorizeRoles(Role.ADMIN),
  deleteVoucher,
);

/**
 * @swagger
 * /api/discounts/promos:
 *   get:
 *     summary: Ambil daftar promo
 *     tags: [Discounts]
 *     description: >
 *       Mengambil daftar promo. Bisa digunakan oleh frontend untuk menampilkan promo.
 *       Gunakan query onlyAvailable=true untuk mengambil promo yang aktif, belum expired, dan masih tersedia.
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           example: 10
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           example: PROMO
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *           example: true
 *       - in: query
 *         name: onlyAvailable
 *         schema:
 *           type: boolean
 *           example: true
 *     responses:
 *       200:
 *         description: Daftar promo berhasil diambil
 */
router.get("/promos", getAllPromos);

/**
 * @swagger
 * /api/discounts/promos/{id}:
 *   get:
 *     summary: Ambil detail promo
 *     tags: [Discounts]
 *     description: Mengambil detail promo berdasarkan ID.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     responses:
 *       200:
 *         description: Detail promo berhasil diambil
 *       400:
 *         description: ID promo tidak valid
 *       404:
 *         description: Promo tidak ditemukan
 */
router.get("/promos/:id", getPromoById);

/**
 * @swagger
 * /api/discounts/promos:
 *   post:
 *     summary: Buat promo baru
 *     tags: [Discounts]
 *     description: Membuat promo baru. Hanya admin yang boleh mengakses endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - code
 *               - name
 *               - discountType
 *               - discountValue
 *               - expiresAt
 *             properties:
 *               code:
 *                 type: string
 *                 example: PROMO12
 *               name:
 *                 type: string
 *                 example: Promo Marketplace 12%
 *               description:
 *                 type: string
 *                 example: Promo potongan 12% maksimal Rp100.000.
 *               discountType:
 *                 type: string
 *                 enum: [FIXED, PERCENTAGE]
 *                 example: PERCENTAGE
 *               discountValue:
 *                 type: number
 *                 example: 12
 *               maxDiscount:
 *                 type: number
 *                 example: 100000
 *               minPurchase:
 *                 type: number
 *                 example: 200000
 *               usageLimit:
 *                 type: integer
 *                 example: 500
 *               expiresAt:
 *                 type: string
 *                 format: date-time
 *                 example: "2027-12-31T23:59:59.000Z"
 *               isActive:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       201:
 *         description: Promo berhasil dibuat
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya admin yang boleh mengakses
 *       409:
 *         description: Kode promo sudah digunakan
 */
router.post("/promos", authMiddleware, authorizeRoles(Role.ADMIN), createPromo);

/**
 * @swagger
 * /api/discounts/promos/{id}:
 *   patch:
 *     summary: Update promo
 *     tags: [Discounts]
 *     description: Mengubah data promo. Hanya admin yang boleh mengakses endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               code:
 *                 type: string
 *                 example: PROMO12
 *               name:
 *                 type: string
 *                 example: Promo Marketplace 12%
 *               description:
 *                 type: string
 *                 example: Promo potongan 12% maksimal Rp100.000.
 *               discountType:
 *                 type: string
 *                 enum: [FIXED, PERCENTAGE]
 *                 example: PERCENTAGE
 *               discountValue:
 *                 type: number
 *                 example: 12
 *               maxDiscount:
 *                 type: number
 *                 example: 100000
 *               minPurchase:
 *                 type: number
 *                 example: 200000
 *               usageLimit:
 *                 type: integer
 *                 example: 500
 *               expiresAt:
 *                 type: string
 *                 format: date-time
 *                 example: "2027-12-31T23:59:59.000Z"
 *               isActive:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Promo berhasil diperbarui
 *       400:
 *         description: Data input atau ID promo tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya admin yang boleh mengakses
 *       404:
 *         description: Promo tidak ditemukan
 *       409:
 *         description: Kode promo sudah digunakan
 */
router.patch(
  "/promos/:id",
  authMiddleware,
  authorizeRoles(Role.ADMIN),
  updatePromo,
);

/**
 * @swagger
 * /api/discounts/promos/{id}:
 *   delete:
 *     summary: Hapus promo
 *     tags: [Discounts]
 *     description: Menghapus promo berdasarkan ID. Hanya admin yang boleh mengakses endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     responses:
 *       200:
 *         description: Promo berhasil dihapus
 *       400:
 *         description: ID promo tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya admin yang boleh mengakses
 *       404:
 *         description: Promo tidak ditemukan
 */
router.delete(
  "/promos/:id",
  authMiddleware,
  authorizeRoles(Role.ADMIN),
  deletePromo,
);

export default router;
