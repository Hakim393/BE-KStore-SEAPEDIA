"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const cart_controller_1 = require("../controllers/cart.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authMiddleware);
/**
 * @swagger
 * /api/cart:
 *   get:
 *     summary: Ambil isi cart user
 *     tags: [Cart]
 *     description: >
 *       Mengambil isi keranjang user yang sedang login.
 *       Cart mendukung produk dari beberapa toko sekaligus.
 *       Response cart dapat berisi storeGroups untuk mengelompokkan item berdasarkan toko.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Data cart berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.get("/", cart_controller_1.getCart);
/**
 * @swagger
 * /api/cart/items:
 *   post:
 *     summary: Tambah produk ke cart
 *     tags: [Cart]
 *     description: >
 *       Menambahkan produk ke keranjang.
 *       Cart sekarang mendukung produk dari beberapa toko sekaligus.
 *       Jika produk yang sama sudah ada di cart, quantity akan ditambahkan.
 *       Validasi tetap dilakukan untuk memastikan produk aktif, toko aktif, dan stok mencukupi.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AddCartItemRequest'
 *     responses:
 *       201:
 *         description: Produk berhasil ditambahkan ke cart
 *       400:
 *         description: Produk tidak valid, toko tidak aktif, atau stok tidak cukup
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: Produk tidak ditemukan
 */
router.post("/items", cart_controller_1.addCartItem);
/**
 * @swagger
 * /api/cart/items/{itemId}:
 *   patch:
 *     summary: Update quantity item cart
 *     tags: [Cart]
 *     description: >
 *       Mengubah jumlah quantity produk di dalam cart.
 *       Jika quantity melewati stok produk, request akan ditolak.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *         description: ID item cart
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateCartItemRequest'
 *     responses:
 *       200:
 *         description: Quantity cart berhasil diperbarui
 *       400:
 *         description: Quantity tidak valid, produk tidak aktif, toko tidak aktif, atau stok tidak cukup
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: Cart atau item cart tidak ditemukan
 */
router.patch("/items/:itemId", cart_controller_1.updateCartItemQuantity);
/**
 * @swagger
 * /api/cart/items/{itemId}:
 *   delete:
 *     summary: Hapus item dari cart
 *     tags: [Cart]
 *     description: >
 *       Menghapus satu item produk dari cart.
 *       Setelah item dihapus, sistem akan menyinkronkan storeId lama.
 *       Jika cart berisi satu toko, storeId akan mengikuti toko tersebut.
 *       Jika cart kosong atau berisi banyak toko, storeId akan menjadi null.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *         description: ID item cart
 *     responses:
 *       200:
 *         description: Item cart berhasil dihapus
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: Cart atau item cart tidak ditemukan
 */
router.delete("/items/:itemId", cart_controller_1.removeCartItem);
/**
 * @swagger
 * /api/cart/clear:
 *   delete:
 *     summary: Kosongkan cart
 *     tags: [Cart]
 *     description: >
 *       Menghapus semua item di cart user dan me-reset storeId cart menjadi null.
 *       Endpoint ini dipakai oleh frontend melalui DELETE /api/cart/clear.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cart berhasil dikosongkan
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.delete("/clear", cart_controller_1.clearCart);
/**
 * @swagger
 * /api/cart:
 *   delete:
 *     summary: Kosongkan cart
 *     tags: [Cart]
 *     description: >
 *       Alias endpoint untuk menghapus semua item di cart user.
 *       Route ini tetap disediakan agar endpoint lama DELETE /api/cart tetap berjalan.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cart berhasil dikosongkan
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.delete("/", cart_controller_1.clearCart);
exports.default = router;
