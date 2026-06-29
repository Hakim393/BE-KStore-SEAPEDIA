"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const wallet_controller_1 = require("../controllers/wallet.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
/**
 * Semua endpoint wallet wajib login.
 *
 * Wallet dipasang ke akun user, bukan cuma role tertentu.
 * Jadi USER, SELLER, dan DRIVER tetap bisa punya wallet.
 */
router.use(auth_middleware_1.authMiddleware);
/**
 * @swagger
 * /api/wallet:
 *   get:
 *     summary: Ambil wallet user login
 *     tags: [Wallet]
 *     description: Mengambil data wallet user yang sedang login beserta 10 transaksi terakhir.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wallet berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.get("/", wallet_controller_1.getMyWallet);
/**
 * @swagger
 * /api/wallet/summary:
 *   get:
 *     summary: Ambil ringkasan wallet
 *     tags: [Wallet]
 *     description: Mengambil ringkasan saldo, total top up, pembayaran, refund, seller income, dan driver earning.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Ringkasan wallet berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.get("/summary", wallet_controller_1.getWalletSummary);
/**
 * @swagger
 * /api/wallet/transactions:
 *   get:
 *     summary: Ambil riwayat transaksi wallet
 *     tags: [Wallet]
 *     description: Mengambil riwayat transaksi wallet user login dengan pagination dan filter optional.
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
 *         name: type
 *         schema:
 *           type: string
 *           enum: [TOP_UP, PAYMENT, REFUND, SELLER_INCOME, DRIVER_EARNING, ADJUSTMENT]
 *           example: TOP_UP
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, SUCCESS, FAILED]
 *           example: SUCCESS
 *     responses:
 *       200:
 *         description: Riwayat transaksi wallet berhasil diambil
 *       400:
 *         description: Filter type/status tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.get("/transactions", wallet_controller_1.getWalletTransactions);
/**
 * @swagger
 * /api/wallet/top-up:
 *   post:
 *     summary: Top up wallet
 *     tags: [Wallet]
 *     description: Melakukan top up saldo wallet secara simulasi/dummy.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - amount
 *             properties:
 *               amount:
 *                 type: number
 *                 example: 100000
 *               description:
 *                 type: string
 *                 example: Top up saldo untuk checkout
 *     responses:
 *       200:
 *         description: Top up wallet berhasil
 *       400:
 *         description: Nominal top up tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.post("/top-up", wallet_controller_1.topUpWallet);
exports.default = router;
