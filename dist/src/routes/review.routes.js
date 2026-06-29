"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("@prisma/client");
const review_controller_1 = require("../controllers/review.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
/**
 * @swagger
 * tags:
 *   name: Reviews
 *   description: Review produk dan review aplikasi SEAPEDIA
 */
/**
 * @swagger
 * /api/reviews/products/my:
 *   get:
 *     summary: Ambil review produk milik buyer login
 *     tags: [Reviews]
 *     description: Mengambil daftar review produk yang pernah dibuat oleh buyer yang sedang login.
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
 *     responses:
 *       200:
 *         description: Data review produk milik user berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin
 */
router.get("/products/my", auth_middleware_1.authMiddleware, (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), review_controller_1.getMyProductReviews);
/**
 * @swagger
 * /api/reviews/products/{productId}:
 *   get:
 *     summary: Ambil review produk
 *     tags: [Reviews]
 *     description: Mengambil daftar review dari sebuah produk secara public.
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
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
 *     responses:
 *       200:
 *         description: Data review produk berhasil diambil
 *       400:
 *         description: Product ID tidak valid
 *       404:
 *         description: Produk tidak ditemukan
 */
router.get("/products/:productId", review_controller_1.getProductReviews);
/**
 * @swagger
 * /api/reviews/products/{productId}:
 *   post:
 *     summary: Buat review produk
 *     tags: [Reviews]
 *     description: Buyer membuat review produk. Komentar akan disanitasi agar input berbahaya tidak dieksekusi di halaman.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: productId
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
 *               - rating
 *               - comment
 *             properties:
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 example: 5
 *               comment:
 *                 type: string
 *                 example: Produk bagus, sesuai deskripsi, dan pengiriman cepat.
 *     responses:
 *       201:
 *         description: Review produk berhasil dibuat
 *       400:
 *         description: Rating atau komentar tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin
 *       404:
 *         description: Produk tidak ditemukan
 *       409:
 *         description: User sudah pernah memberi review untuk produk ini
 */
router.post("/products/:productId", auth_middleware_1.authMiddleware, (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), review_controller_1.createProductReview);
/**
 * @swagger
 * /api/reviews/products/{id}:
 *   patch:
 *     summary: Update review produk milik buyer login
 *     tags: [Reviews]
 *     description: Buyer mengubah review produk miliknya sendiri.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *         description: ID review produk
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 example: 4
 *               comment:
 *                 type: string
 *                 example: Produk bagus, cuma ukuran sedikit berbeda dari ekspektasi.
 *     responses:
 *       200:
 *         description: Review produk berhasil diperbarui
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin
 *       404:
 *         description: Review produk tidak ditemukan
 */
router.patch("/products/:id", auth_middleware_1.authMiddleware, (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), review_controller_1.updateMyProductReview);
/**
 * @swagger
 * /api/reviews/products/{id}:
 *   delete:
 *     summary: Hapus review produk milik buyer login
 *     tags: [Reviews]
 *     description: Buyer menghapus review produk miliknya sendiri.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *         description: ID review produk
 *     responses:
 *       200:
 *         description: Review produk berhasil dihapus
 *       400:
 *         description: Review ID tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Active role tidak memiliki izin
 *       404:
 *         description: Review produk tidak ditemukan
 */
router.delete("/products/:id", auth_middleware_1.authMiddleware, (0, auth_middleware_1.authorizeRoles)(client_1.Role.USER), review_controller_1.deleteMyProductReview);
/**
 * @swagger
 * /api/reviews/app/my:
 *   get:
 *     summary: Ambil review aplikasi milik user login
 *     tags: [Reviews]
 *     description: Mengambil daftar review aplikasi SEAPEDIA yang dibuat oleh user yang sedang login.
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
 *     responses:
 *       200:
 *         description: Data review aplikasi milik user berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.get("/app/my", auth_middleware_1.authMiddleware, review_controller_1.getMyApplicationReviews);
/**
 * @swagger
 * /api/reviews/app:
 *   get:
 *     summary: Ambil semua review aplikasi
 *     tags: [Reviews]
 *     description: Mengambil daftar review aplikasi SEAPEDIA secara public.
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
 *     responses:
 *       200:
 *         description: Data review aplikasi berhasil diambil
 */
router.get("/app", review_controller_1.getApplicationReviews);
/**
 * @swagger
 * /api/reviews/app:
 *   post:
 *     summary: Buat review aplikasi
 *     tags: [Reviews]
 *     description: >
 *       Guest atau user login bisa membuat review aplikasi SEAPEDIA.
 *       Jika user login, userId akan disimpan.
 *       Jika guest, userId akan null dan reviewerName tetap disimpan dari form.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - reviewerName
 *               - rating
 *               - comment
 *             properties:
 *               reviewerName:
 *                 type: string
 *                 example: Fikhi Hakim
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 example: 5
 *               comment:
 *                 type: string
 *                 example: Aplikasinya mudah digunakan dan tampilannya menarik.
 *     responses:
 *       201:
 *         description: Review aplikasi berhasil dibuat
 *       400:
 *         description: Reviewer name, rating, atau komentar tidak valid
 */
router.post("/app", auth_middleware_1.optionalAuthMiddleware, review_controller_1.createApplicationReview);
/**
 * @swagger
 * /api/reviews/app/{id}:
 *   patch:
 *     summary: Update review aplikasi milik user login
 *     tags: [Reviews]
 *     description: User login mengubah review aplikasi miliknya sendiri. Guest review tidak bisa diedit lewat endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *         description: ID review aplikasi
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               reviewerName:
 *                 type: string
 *                 example: Fikhi Hakim
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 example: 4
 *               comment:
 *                 type: string
 *                 example: Setelah dicoba lagi, fiturnya cukup lengkap.
 *     responses:
 *       200:
 *         description: Review aplikasi berhasil diperbarui
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: Review aplikasi tidak ditemukan
 */
router.patch("/app/:id", auth_middleware_1.authMiddleware, review_controller_1.updateMyApplicationReview);
/**
 * @swagger
 * /api/reviews/app/{id}:
 *   delete:
 *     summary: Hapus review aplikasi milik user login
 *     tags: [Reviews]
 *     description: User login menghapus review aplikasi miliknya sendiri. Guest review tidak bisa dihapus lewat endpoint ini.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           example: 1
 *         description: ID review aplikasi
 *     responses:
 *       200:
 *         description: Review aplikasi berhasil dihapus
 *       400:
 *         description: Application Review ID tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: Review aplikasi tidak ditemukan
 */
router.delete("/app/:id", auth_middleware_1.authMiddleware, review_controller_1.deleteMyApplicationReview);
exports.default = router;
