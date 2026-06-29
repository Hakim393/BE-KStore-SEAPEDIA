"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const address_controller_1 = require("../controllers/address.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
/**
 * Semua endpoint address wajib login.
 *
 * Di project ini USER merepresentasikan Buyer/Pembeli.
 * Validasi role Buyer dilakukan di address.controller.ts melalui ensureBuyerCapability().
 */
router.use(auth_middleware_1.authMiddleware);
/**
 * @swagger
 * /api/addresses:
 *   get:
 *     summary: Ambil semua alamat buyer
 *     tags: [Addresses]
 *     description: Mengambil semua alamat milik user login. USER di project ini merepresentasikan Buyer/Pembeli.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Daftar alamat berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Fitur alamat hanya tersedia untuk Buyer
 */
router.get("/", address_controller_1.getMyAddresses);
/**
 * @swagger
 * /api/addresses/{id}:
 *   get:
 *     summary: Ambil detail alamat buyer
 *     tags: [Addresses]
 *     description: Mengambil detail alamat berdasarkan ID, hanya jika alamat tersebut milik user login.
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
 *         description: Detail alamat berhasil diambil
 *       400:
 *         description: ID alamat tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Fitur alamat hanya tersedia untuk Buyer
 *       404:
 *         description: Alamat tidak ditemukan
 */
router.get("/:id", address_controller_1.getMyAddressById);
/**
 * @swagger
 * /api/addresses:
 *   post:
 *     summary: Tambah alamat buyer
 *     tags: [Addresses]
 *     description: Menambahkan alamat baru untuk kebutuhan checkout buyer. Jika ini alamat pertama, otomatis menjadi alamat default.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - label
 *               - receiverName
 *               - receiverPhone
 *               - fullAddress
 *             properties:
 *               label:
 *                 type: string
 *                 example: Rumah
 *               receiverName:
 *                 type: string
 *                 example: Fikhi Hakim
 *               receiverPhone:
 *                 type: string
 *                 example: "081234567890"
 *               fullAddress:
 *                 type: string
 *                 example: Jl. SEAPEDIA Raya No. 10, Tangerang, Banten
 *               city:
 *                 type: string
 *                 example: Tangerang
 *               province:
 *                 type: string
 *                 example: Banten
 *               postalCode:
 *                 type: string
 *                 example: "15111"
 *               isDefault:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       201:
 *         description: Alamat berhasil ditambahkan
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Fitur alamat hanya tersedia untuk Buyer
 */
router.post("/", address_controller_1.createAddress);
/**
 * @swagger
 * /api/addresses/{id}:
 *   patch:
 *     summary: Update alamat buyer
 *     tags: [Addresses]
 *     description: Mengubah alamat milik user login berdasarkan ID alamat.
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
 *               label:
 *                 type: string
 *                 example: Rumah Utama
 *               receiverName:
 *                 type: string
 *                 example: Fikhi Hakim
 *               receiverPhone:
 *                 type: string
 *                 example: "081234567890"
 *               fullAddress:
 *                 type: string
 *                 example: Jl. SEAPEDIA Raya No. 10, Tangerang, Banten
 *               city:
 *                 type: string
 *                 example: Tangerang
 *               province:
 *                 type: string
 *                 example: Banten
 *               postalCode:
 *                 type: string
 *                 example: "15111"
 *               isDefault:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Alamat berhasil diperbarui
 *       400:
 *         description: Data input atau ID alamat tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Fitur alamat hanya tersedia untuk Buyer
 *       404:
 *         description: Alamat tidak ditemukan
 */
router.patch("/:id", address_controller_1.updateAddress);
/**
 * @swagger
 * /api/addresses/{id}/default:
 *   patch:
 *     summary: Jadikan alamat utama
 *     tags: [Addresses]
 *     description: Mengubah alamat tertentu menjadi alamat default milik buyer.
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
 *         description: Alamat utama berhasil diperbarui
 *       400:
 *         description: ID alamat tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Fitur alamat hanya tersedia untuk Buyer
 *       404:
 *         description: Alamat tidak ditemukan
 */
router.patch("/:id/default", address_controller_1.setDefaultAddress);
/**
 * @swagger
 * /api/addresses/{id}:
 *   delete:
 *     summary: Hapus alamat buyer
 *     tags: [Addresses]
 *     description: Menghapus alamat milik user login. Jika alamat default dihapus, sistem akan memilih alamat terbaru lainnya sebagai default.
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
 *         description: Alamat berhasil dihapus
 *       400:
 *         description: ID alamat tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Fitur alamat hanya tersedia untuk Buyer
 *       404:
 *         description: Alamat tidak ditemukan
 */
router.delete("/:id", address_controller_1.deleteAddress);
exports.default = router;
