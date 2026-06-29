"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("@prisma/client");
const order_controller_1 = require("../controllers/order.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authMiddleware);
/**
 * @swagger
 * /api/orders/checkout:
 *   post:
 *     summary: Checkout cart menjadi pesanan
 *     tags: [Orders]
 *     description: >
 *       Membuat order dari isi cart user. USER di project ini merepresentasikan Buyer/Pembeli.
 *       Cart wajib berisi produk dari satu toko saja.
 *       Checkout mendukung alamat buyer, metode pengiriman, wallet payment, voucher/promo, ongkir, dan PPN 12%.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               addressId:
 *                 type: integer
 *                 example: 1
 *               shippingAddress:
 *                 type: string
 *                 example: Jl. SEAPEDIA Raya No. 10, Tangerang, Banten
 *               paymentMethod:
 *                 type: string
 *                 enum: [WALLET, COD, TRANSFER]
 *                 example: WALLET
 *               deliveryMethod:
 *                 type: string
 *                 enum: [INSTANT, NEXT_DAY, REGULAR]
 *                 example: REGULAR
 *               discountCode:
 *                 type: string
 *                 example: SEAPEDIA10
 *               discountSourceType:
 *                 type: string
 *                 enum: [VOUCHER, PROMO]
 *                 example: VOUCHER
 *               notes:
 *                 type: string
 *                 example: Tolong dikirim sore hari.
 *     responses:
 *       201:
 *         description: Checkout berhasil dan pesanan dibuat
 *       400:
 *         description: Cart kosong, stok tidak cukup, saldo tidak cukup, atau input tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin checkout
 */
router.post("/checkout", (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), order_controller_1.checkout);
/**
 * @swagger
 * /api/orders/my-orders:
 *   get:
 *     summary: Ambil pesanan milik buyer
 *     tags: [Orders]
 *     description: Mengambil daftar pesanan milik buyer yang sedang login.
 *     security:
 *       - bearerAuth: []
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
 *         name: status
 *         schema:
 *           type: string
 *           enum: [SEDANG_DIKEMAS, MENUNGGU_PENGIRIM, SEDANG_DIKIRIM, PESANAN_SELESAI, DIKEMBALIKAN]
 *           example: SEDANG_DIKEMAS
 *       - in: query
 *         name: paymentStatus
 *         schema:
 *           type: string
 *           enum: [PENDING, PAID, FAILED, REFUNDED]
 *           example: PAID
 *       - in: query
 *         name: deliveryMethod
 *         schema:
 *           type: string
 *           enum: [INSTANT, NEXT_DAY, REGULAR]
 *           example: REGULAR
 *     responses:
 *       200:
 *         description: Data pesanan berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin mengakses pesanan pribadi
 */
router.get("/my-orders", (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), order_controller_1.getMyOrders);
/**
 * @swagger
 * /api/orders/my-orders/{id}:
 *   get:
 *     summary: Ambil detail pesanan milik buyer
 *     tags: [Orders]
 *     description: Mengambil detail pesanan milik buyer berdasarkan ID pesanan.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Detail pesanan berhasil diambil
 *       400:
 *         description: ID pesanan tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin mengakses pesanan pribadi
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.get("/my-orders/:id", (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), order_controller_1.getMyOrderDetail);
/**
 * @swagger
 * /api/orders/my-orders/{id}/complete:
 *   patch:
 *     summary: Tandai pesanan sebagai selesai
 *     tags: [Orders]
 *     description: Buyer menandai pesanan miliknya sebagai PESANAN_SELESAI. Hanya bisa dilakukan jika status pesanan SEDANG_DIKIRIM.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Pesanan berhasil ditandai selesai
 *       400:
 *         description: Pesanan tidak bisa diselesaikan pada status saat ini
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin menyelesaikan pesanan
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.patch("/my-orders/:id/complete", (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), order_controller_1.markMyOrderAsCompleted);
/**
 * @swagger
 * /api/orders/my-orders/{id}/return:
 *   patch:
 *     summary: Ajukan pengembalian pesanan
 *     tags: [Orders]
 *     description: Buyer mengajukan pengembalian pesanan miliknya. Status akan berubah menjadi DIKEMBALIKAN dan refund wallet dilakukan jika memenuhi kondisi.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reason:
 *                 type: string
 *                 example: Produk tidak sesuai pesanan.
 *     responses:
 *       200:
 *         description: Pesanan berhasil diajukan sebagai dikembalikan
 *       400:
 *         description: Pesanan tidak bisa dikembalikan pada status saat ini
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin mengajukan pengembalian
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.patch("/my-orders/:id/return", (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), order_controller_1.requestReturnOrder);
/**
 * @swagger
 * /api/orders/seller:
 *   get:
 *     summary: Ambil pesanan masuk toko seller
 *     tags: [Orders]
 *     description: Seller mengambil daftar pesanan yang masuk ke tokonya.
 *     security:
 *       - bearerAuth: []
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
 *         name: status
 *         schema:
 *           type: string
 *           enum: [SEDANG_DIKEMAS, MENUNGGU_PENGIRIM, SEDANG_DIKIRIM, PESANAN_SELESAI, DIKEMBALIKAN]
 *           example: SEDANG_DIKEMAS
 *       - in: query
 *         name: paymentStatus
 *         schema:
 *           type: string
 *           enum: [PENDING, PAID, FAILED, REFUNDED]
 *           example: PAID
 *       - in: query
 *         name: deliveryMethod
 *         schema:
 *           type: string
 *           enum: [INSTANT, NEXT_DAY, REGULAR]
 *           example: REGULAR
 *     responses:
 *       200:
 *         description: Data pesanan toko berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role SELLER yang boleh mengakses endpoint ini
 *       404:
 *         description: Seller belum memiliki toko
 */
router.get("/seller", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.getSellerOrders);
/**
 * @swagger
 * /api/orders/seller/orders:
 *   get:
 *     summary: Ambil pesanan masuk toko seller
 *     tags: [Orders]
 *     description: >
 *       Alias endpoint untuk frontend seller.
 *       Seller mengambil daftar pesanan yang masuk ke tokonya.
 *       Endpoint ini dibuat agar cocok dengan frontend yang memanggil /api/orders/seller/orders.
 *     security:
 *       - bearerAuth: []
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
 *         name: status
 *         schema:
 *           type: string
 *           enum: [SEDANG_DIKEMAS, MENUNGGU_PENGIRIM, SEDANG_DIKIRIM, PESANAN_SELESAI, DIKEMBALIKAN]
 *           example: SEDANG_DIKEMAS
 *       - in: query
 *         name: paymentStatus
 *         schema:
 *           type: string
 *           enum: [PENDING, PAID, FAILED, REFUNDED]
 *           example: PAID
 *       - in: query
 *         name: deliveryMethod
 *         schema:
 *           type: string
 *           enum: [INSTANT, NEXT_DAY, REGULAR]
 *           example: REGULAR
 *     responses:
 *       200:
 *         description: Data pesanan toko berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role SELLER yang boleh mengakses endpoint ini
 *       404:
 *         description: Seller belum memiliki toko
 */
router.get("/seller/orders", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.getSellerOrders);
/**
 * @swagger
 * /api/orders/seller/orders/{id}:
 *   get:
 *     summary: Ambil detail pesanan toko seller
 *     tags: [Orders]
 *     description: >
 *       Alias endpoint untuk frontend seller.
 *       Seller mengambil detail pesanan yang masuk ke tokonya berdasarkan ID pesanan.
 *       Endpoint ini dibuat agar cocok dengan frontend yang memanggil /api/orders/seller/orders/{id}.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Detail pesanan toko berhasil diambil
 *       400:
 *         description: ID pesanan tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role SELLER yang boleh mengakses endpoint ini
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.get("/seller/orders/:id", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.getSellerOrderDetail);
/**
 * @swagger
 * /api/orders/seller/orders/{id}/status:
 *   patch:
 *     summary: Update status pesanan oleh seller
 *     tags: [Orders]
 *     description: >
 *       Alias endpoint untuk frontend seller.
 *       Seller pemilik toko mengubah status order.
 *       Seller hanya boleh mengubah status ke MENUNGGU_PENGIRIM atau DIKEMBALIKAN.
 *       Saat berubah ke MENUNGGU_PENGIRIM, sistem otomatis membuat DeliveryJob untuk driver.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [MENUNGGU_PENGIRIM, DIKEMBALIKAN]
 *                 example: MENUNGGU_PENGIRIM
 *               note:
 *                 type: string
 *                 example: Pesanan sudah selesai dikemas.
 *     responses:
 *       200:
 *         description: Status pesanan berhasil diperbarui
 *       400:
 *         description: Status tidak valid atau transisi status tidak diperbolehkan
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya seller pemilik toko yang boleh mengubah status pesanan
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.patch("/seller/orders/:id/status", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.updateOrderStatus);
/**
 * @swagger
 * /api/orders/seller/orders/{id}/payment:
 *   patch:
 *     summary: Update status pembayaran pesanan oleh seller
 *     tags: [Orders]
 *     description: >
 *       Alias endpoint untuk frontend seller.
 *       Seller pemilik toko mengubah status pembayaran pesanan menjadi PENDING, PAID, FAILED, atau REFUNDED.
 *       Endpoint ini berguna untuk pembayaran COD/TRANSFER.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - paymentStatus
 *             properties:
 *               paymentStatus:
 *                 type: string
 *                 enum: [PENDING, PAID, FAILED, REFUNDED]
 *                 example: PAID
 *     responses:
 *       200:
 *         description: Status pembayaran berhasil diperbarui
 *       400:
 *         description: Status pembayaran tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya seller pemilik toko yang boleh mengubah status pembayaran pesanan
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.patch("/seller/orders/:id/payment", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.updatePaymentStatus);
/**
 * @swagger
 * /api/orders/seller/{id}:
 *   get:
 *     summary: Ambil detail pesanan toko seller
 *     tags: [Orders]
 *     description: Seller mengambil detail pesanan yang masuk ke tokonya berdasarkan ID pesanan.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Detail pesanan toko berhasil diambil
 *       400:
 *         description: ID pesanan tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role SELLER yang boleh mengakses endpoint ini
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.get("/seller/:id", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.getSellerOrderDetail);
/**
 * @swagger
 * /api/orders/{id}/status:
 *   patch:
 *     summary: Update status pesanan oleh seller
 *     tags: [Orders]
 *     description: >
 *       Seller pemilik toko mengubah status order.
 *       Seller hanya boleh mengubah status ke MENUNGGU_PENGIRIM atau DIKEMBALIKAN.
 *       Saat berubah ke MENUNGGU_PENGIRIM, sistem otomatis membuat DeliveryJob untuk driver.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [MENUNGGU_PENGIRIM, DIKEMBALIKAN]
 *                 example: MENUNGGU_PENGIRIM
 *               note:
 *                 type: string
 *                 example: Pesanan sudah selesai dikemas.
 *     responses:
 *       200:
 *         description: Status pesanan berhasil diperbarui
 *       400:
 *         description: Status tidak valid atau transisi status tidak diperbolehkan
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya seller pemilik toko yang boleh mengubah status pesanan
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.patch("/:id/status", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.updateOrderStatus);
/**
 * @swagger
 * /api/orders/{id}/payment:
 *   patch:
 *     summary: Update status pembayaran pesanan oleh seller
 *     tags: [Orders]
 *     description: >
 *       Seller pemilik toko mengubah status pembayaran pesanan menjadi PENDING, PAID, FAILED, atau REFUNDED.
 *       Endpoint ini berguna untuk pembayaran COD/TRANSFER.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - paymentStatus
 *             properties:
 *               paymentStatus:
 *                 type: string
 *                 enum: [PENDING, PAID, FAILED, REFUNDED]
 *                 example: PAID
 *     responses:
 *       200:
 *         description: Status pembayaran berhasil diperbarui
 *       400:
 *         description: Status pembayaran tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya seller pemilik toko yang boleh mengubah status pembayaran pesanan
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.patch("/:id/payment", (0, auth_middleware_1.authorizeRoles)(client_1.Role.SELLER), order_controller_1.updatePaymentStatus);
exports.default = router;
