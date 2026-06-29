"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("@prisma/client");
const admin_controller_1 = require("../controllers/admin.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authMiddleware);
router.use((0, auth_middleware_1.authorizeRoles)(client_1.Role.ADMIN));
/**
 * @swagger
 * tags:
 *   name: Admin
 *   description: Endpoint khusus admin SEAPEDIA
 */
/**
 * @swagger
 * /api/admin/dashboard:
 *   get:
 *     summary: Dashboard statistik admin
 *     tags: [Admin]
 *     description: Mengambil ringkasan data SEAPEDIA seperti total user, buyer, seller, driver, toko, produk, order, review, revenue, wallet, delivery job, order terbaru, user terbaru, dan produk stok rendah.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Data dashboard admin berhasil diambil
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/dashboard", admin_controller_1.getAdminDashboard);
/**
 * Alias dashboard admin.
 * Endpoint utama tetap /api/admin/dashboard.
 * Ini disediakan supaya service/frontend yang sempat memakai nama route lain tetap aman.
 */
router.get("/stats", admin_controller_1.getAdminDashboard);
router.get("/statistics", admin_controller_1.getAdminDashboard);
router.get("/overview", admin_controller_1.getAdminDashboard);
router.get("/summary", admin_controller_1.getAdminDashboard);
/**
 * @swagger
 * /api/admin/users:
 *   get:
 *     summary: Ambil semua user
 *     tags: [Admin]
 *     description: Mengambil semua user dengan pagination, search, filter role, dan filter activeRole.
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
 *         name: search
 *         schema:
 *           type: string
 *           example: fikhi
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [USER, SELLER, DRIVER, ADMIN]
 *           example: USER
 *       - in: query
 *         name: activeRole
 *         schema:
 *           type: string
 *           enum: [USER, SELLER, DRIVER, ADMIN]
 *           example: SELLER
 *     responses:
 *       200:
 *         description: Data user berhasil diambil
 *       400:
 *         description: Role atau activeRole tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/users", admin_controller_1.getAllUsers);
/**
 * Alias list user.
 * Endpoint utama tetap /api/admin/users.
 */
router.get("/members", admin_controller_1.getAllUsers);
router.get("/accounts", admin_controller_1.getAllUsers);
/**
 * @swagger
 * /api/admin/users/{id}:
 *   get:
 *     summary: Ambil detail user
 *     tags: [Admin]
 *     description: Mengambil detail user berdasarkan ID, termasuk owned roles, wallet, alamat buyer, toko, dan order terbaru.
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
 *         description: Detail user berhasil diambil
 *       400:
 *         description: User ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: User tidak ditemukan
 */
router.get("/users/:id", admin_controller_1.getUserById);
/**
 * @swagger
 * /api/admin/users/{id}/role:
 *   patch:
 *     summary: Update role user
 *     tags: [Admin]
 *     description: >
 *       Mengubah role utama user.
 *       Jika role diubah menjadi SELLER atau DRIVER, user tetap diberi role USER agar bisa tetap menjadi buyer.
 *       Admin tidak boleh mengubah admin terakhir menjadi non-admin.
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
 *               - role
 *             properties:
 *               role:
 *                 type: string
 *                 enum: [USER, SELLER, DRIVER, ADMIN]
 *                 example: SELLER
 *     responses:
 *       200:
 *         description: Role user berhasil diperbarui
 *       400:
 *         description: Role tidak valid atau tidak bisa mengubah admin terakhir
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: User tidak ditemukan
 */
router.patch("/users/:id/role", admin_controller_1.updateUserRole);
/**
 * Alias update role user.
 * Endpoint utama tetap /api/admin/users/:id/role.
 */
router.patch("/users/:id/roles", admin_controller_1.updateUserRole);
router.patch("/accounts/:id/role", admin_controller_1.updateUserRole);
/**
 * @swagger
 * /api/admin/users/{id}:
 *   delete:
 *     summary: Hapus user
 *     tags: [Admin]
 *     description: Menghapus user berdasarkan ID. Admin tidak bisa menghapus akun sendiri atau admin terakhir.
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
 *         description: User berhasil dihapus
 *       400:
 *         description: User tidak dapat dihapus
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: User tidak ditemukan
 *       409:
 *         description: User masih memiliki data yang terhubung
 */
router.delete("/users/:id", admin_controller_1.deleteUser);
/**
 * Alias delete user.
 * Endpoint utama tetap /api/admin/users/:id.
 */
router.delete("/accounts/:id", admin_controller_1.deleteUser);
/**
 * @swagger
 * /api/admin/stores:
 *   get:
 *     summary: Ambil semua toko
 *     tags: [Admin]
 *     description: Mengambil semua toko dengan pagination, search, dan filter status toko.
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
 *         name: search
 *         schema:
 *           type: string
 *           example: k-shop
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ACTIVE, INACTIVE, SUSPENDED]
 *           example: ACTIVE
 *     responses:
 *       200:
 *         description: Data toko berhasil diambil
 *       400:
 *         description: Status toko tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/stores", admin_controller_1.getAllStoresForAdmin);
/**
 * Alias list toko.
 * Endpoint utama tetap /api/admin/stores.
 */
router.get("/shops", admin_controller_1.getAllStoresForAdmin);
router.get("/seller-stores", admin_controller_1.getAllStoresForAdmin);
/**
 * @swagger
 * /api/admin/stores/{id}/status:
 *   patch:
 *     summary: Update status toko
 *     tags: [Admin]
 *     description: Mengubah status toko menjadi ACTIVE, INACTIVE, atau SUSPENDED.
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
 *                 enum: [ACTIVE, INACTIVE, SUSPENDED]
 *                 example: SUSPENDED
 *     responses:
 *       200:
 *         description: Status toko berhasil diperbarui
 *       400:
 *         description: Status toko tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: Toko tidak ditemukan
 */
router.patch("/stores/:id/status", admin_controller_1.updateStoreStatus);
/**
 * Alias update status toko.
 * Endpoint utama tetap /api/admin/stores/:id/status.
 */
router.patch("/shops/:id/status", admin_controller_1.updateStoreStatus);
/**
 * @swagger
 * /api/admin/products:
 *   get:
 *     summary: Ambil semua produk
 *     tags: [Admin]
 *     description: Mengambil semua produk dengan pagination, search, filter status, storeId, dan categoryId.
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
 *         name: search
 *         schema:
 *           type: string
 *           example: hoodie
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ACTIVE, INACTIVE, OUT_OF_STOCK]
 *           example: ACTIVE
 *       - in: query
 *         name: storeId
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: categoryId
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Data produk berhasil diambil
 *       400:
 *         description: Status produk, Store ID, atau Category ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/products", admin_controller_1.getAllProductsForAdmin);
/**
 * Alias list produk.
 * Endpoint utama tetap /api/admin/products.
 */
router.get("/items", admin_controller_1.getAllProductsForAdmin);
router.get("/catalog/products", admin_controller_1.getAllProductsForAdmin);
/**
 * @swagger
 * /api/admin/products/{id}/status:
 *   patch:
 *     summary: Update status produk
 *     tags: [Admin]
 *     description: Mengubah status produk menjadi ACTIVE, INACTIVE, atau OUT_OF_STOCK. Produk tidak bisa diaktifkan jika toko tidak aktif.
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
 *                 enum: [ACTIVE, INACTIVE, OUT_OF_STOCK]
 *                 example: INACTIVE
 *     responses:
 *       200:
 *         description: Status produk berhasil diperbarui
 *       400:
 *         description: Status produk tidak valid atau toko tidak aktif
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: Produk tidak ditemukan
 */
router.patch("/products/:id/status", admin_controller_1.updateProductStatus);
/**
 * Alias update status produk.
 * Endpoint utama tetap /api/admin/products/:id/status.
 */
router.patch("/items/:id/status", admin_controller_1.updateProductStatus);
/**
 * @swagger
 * /api/admin/orders:
 *   get:
 *     summary: Ambil semua pesanan
 *     tags: [Admin]
 *     description: Mengambil semua pesanan dengan pagination dan filter status, paymentStatus, deliveryMethod, storeId, serta userId.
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
 *       - in: query
 *         name: storeId
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: userId
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Data pesanan berhasil diambil
 *       400:
 *         description: Filter tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/orders", admin_controller_1.getAllOrdersForAdmin);
/**
 * Alias list order.
 * Endpoint utama tetap /api/admin/orders.
 */
router.get("/transactions", admin_controller_1.getAllOrdersForAdmin);
router.get("/invoices", admin_controller_1.getAllOrdersForAdmin);
/**
 * @swagger
 * /api/admin/orders/{id}:
 *   get:
 *     summary: Ambil detail pesanan
 *     tags: [Admin]
 *     description: Mengambil detail pesanan berdasarkan ID, termasuk items, voucher, promo, discount usage, delivery job, wallet transactions, dan riwayat status.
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
 *         description: Order ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: Pesanan tidak ditemukan
 */
router.get("/orders/:id", admin_controller_1.getOrderDetailForAdmin);
/**
 * Alias detail order.
 * Endpoint utama tetap /api/admin/orders/:id.
 */
router.get("/transactions/:id", admin_controller_1.getOrderDetailForAdmin);
router.get("/invoices/:id", admin_controller_1.getOrderDetailForAdmin);
/**
 * @swagger
 * /api/admin/delivery-jobs:
 *   get:
 *     summary: Ambil semua delivery job
 *     tags: [Admin]
 *     description: Mengambil semua delivery job dengan pagination dan filter status, driverId, orderId, serta deliveryMethod.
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
 *           enum: [AVAILABLE, TAKEN, COMPLETED, CANCELLED]
 *           example: AVAILABLE
 *       - in: query
 *         name: driverId
 *         schema:
 *           type: integer
 *           example: 4
 *       - in: query
 *         name: orderId
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: deliveryMethod
 *         schema:
 *           type: string
 *           enum: [INSTANT, NEXT_DAY, REGULAR]
 *           example: REGULAR
 *     responses:
 *       200:
 *         description: Data delivery job berhasil diambil
 *       400:
 *         description: Filter delivery job tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/delivery-jobs", admin_controller_1.getAllDeliveryJobsForAdmin);
/**
 * Alias list delivery job.
 * Endpoint utama tetap /api/admin/delivery-jobs.
 */
router.get("/delivery", admin_controller_1.getAllDeliveryJobsForAdmin);
router.get("/deliveries", admin_controller_1.getAllDeliveryJobsForAdmin);
router.get("/jobs/delivery", admin_controller_1.getAllDeliveryJobsForAdmin);
/**
 * @swagger
 * /api/admin/wallet-transactions:
 *   get:
 *     summary: Ambil semua transaksi wallet
 *     tags: [Admin]
 *     description: Mengambil semua transaksi wallet dengan pagination dan filter type, status, userId, serta orderId.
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
 *           example: PAYMENT
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, SUCCESS, FAILED]
 *           example: SUCCESS
 *       - in: query
 *         name: userId
 *         schema:
 *           type: integer
 *           example: 2
 *       - in: query
 *         name: orderId
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Data transaksi wallet berhasil diambil
 *       400:
 *         description: Filter transaksi wallet tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/wallet-transactions", admin_controller_1.getAllWalletTransactionsForAdmin);
/**
 * Alias list transaksi wallet.
 * Endpoint utama tetap /api/admin/wallet-transactions.
 */
router.get("/wallet", admin_controller_1.getAllWalletTransactionsForAdmin);
router.get("/wallets/transactions", admin_controller_1.getAllWalletTransactionsForAdmin);
router.get("/wallet-trans", admin_controller_1.getAllWalletTransactionsForAdmin);
/**
 * @swagger
 * /api/admin/reviews/products:
 *   get:
 *     summary: Ambil semua review produk
 *     tags: [Admin]
 *     description: Mengambil semua review produk dengan pagination dan filter productId atau userId.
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
 *         name: productId
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: userId
 *         schema:
 *           type: integer
 *           example: 1
 *     responses:
 *       200:
 *         description: Data review produk berhasil diambil
 *       400:
 *         description: Product ID atau User ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/reviews/products", admin_controller_1.getAllProductReviewsForAdmin);
/**
 * Alias review produk.
 * Endpoint utama tetap /api/admin/reviews/products.
 */
router.get("/product-reviews", admin_controller_1.getAllProductReviewsForAdmin);
router.get("/reviews/product", admin_controller_1.getAllProductReviewsForAdmin);
/**
 * @swagger
 * /api/admin/reviews/products/{id}:
 *   delete:
 *     summary: Hapus review produk
 *     tags: [Admin]
 *     description: Menghapus review produk berdasarkan ID.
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
 *         description: Review produk berhasil dihapus
 *       400:
 *         description: Review ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: Review produk tidak ditemukan
 */
router.delete("/reviews/products/:id", admin_controller_1.deleteProductReviewForAdmin);
/**
 * Alias delete review produk.
 * Endpoint utama tetap /api/admin/reviews/products/:id.
 */
router.delete("/product-reviews/:id", admin_controller_1.deleteProductReviewForAdmin);
router.delete("/reviews/product/:id", admin_controller_1.deleteProductReviewForAdmin);
/**
 * @swagger
 * /api/admin/reviews/app:
 *   get:
 *     summary: Ambil semua review aplikasi
 *     tags: [Admin]
 *     description: Mengambil semua review aplikasi SEAPEDIA dengan pagination, filter userId, dan guestOnly.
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
 *         name: userId
 *         schema:
 *           type: integer
 *           example: 1
 *       - in: query
 *         name: guestOnly
 *         schema:
 *           type: boolean
 *           example: true
 *     responses:
 *       200:
 *         description: Data review aplikasi berhasil diambil
 *       400:
 *         description: User ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/reviews/app", admin_controller_1.getAllApplicationReviewsForAdmin);
/**
 * Alias review aplikasi.
 * Endpoint utama tetap /api/admin/reviews/app.
 */
router.get("/app-reviews", admin_controller_1.getAllApplicationReviewsForAdmin);
router.get("/reviews/application", admin_controller_1.getAllApplicationReviewsForAdmin);
/**
 * @swagger
 * /api/admin/reviews/app/{id}:
 *   delete:
 *     summary: Hapus review aplikasi
 *     tags: [Admin]
 *     description: Menghapus review aplikasi berdasarkan ID, termasuk review dari guest.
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
 *         description: Review aplikasi berhasil dihapus
 *       400:
 *         description: Application Review ID tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 *       404:
 *         description: Review aplikasi tidak ditemukan
 */
router.delete("/reviews/app/:id", admin_controller_1.deleteApplicationReviewForAdmin);
router.delete("/app-reviews/:id", admin_controller_1.deleteApplicationReviewForAdmin);
router.delete("/reviews/application/:id", admin_controller_1.deleteApplicationReviewForAdmin);
exports.default = router;
