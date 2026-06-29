"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const client_1 = require("@prisma/client");
const driver_controller_1 = require("../controllers/driver.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
/**
 * Semua endpoint driver wajib login dan activeRole harus DRIVER.
 */
router.use(auth_middleware_1.authMiddleware);
router.use((0, auth_middleware_1.authorizeRoles)(client_1.Role.DRIVER));
/**
 * @swagger
 * tags:
 *   name: Driver
 *   description: Fitur driver SEAPEDIA untuk mengambil dan menyelesaikan delivery job
 */
/**
 * @swagger
 * /api/driver/dashboard:
 *   get:
 *     summary: Ambil dashboard driver
 *     tags: [Driver]
 *     description: Mengambil ringkasan jumlah job tersedia, job aktif, job selesai, job dibatalkan, dan total earning driver.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard driver berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 */
router.get("/dashboard", driver_controller_1.getDriverDashboard);
/**
 * @swagger
 * /api/driver/available:
 *   get:
 *     summary: Ambil daftar delivery job tersedia
 *     tags: [Driver]
 *     description: >
 *       Mengambil delivery job yang tersedia untuk diambil driver.
 *       Job hanya muncul jika status job AVAILABLE, belum punya driver,
 *       order MENUNGGU_PENGIRIM, dan payment PAID.
 *       Response juga menyertakan storeName, storeAddress/pickupAddress,
 *       shippingAddress, orderNumber, paymentMethod, paymentStatus, dan earning
 *       agar mudah dipakai di halaman driver.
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
 *         name: deliveryMethod
 *         schema:
 *           type: string
 *           enum: [INSTANT, NEXT_DAY, REGULAR]
 *           example: REGULAR
 *     responses:
 *       200:
 *         description: Daftar delivery job tersedia berhasil diambil
 *       400:
 *         description: Filter delivery method tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 */
router.get("/available", driver_controller_1.getAvailableDeliveryJobs);
/**
 * Alias frontend:
 * Beberapa frontend/service kadang memakai nama available-jobs.
 * Endpoint utama tetap /api/driver/available.
 */
router.get("/available-jobs", driver_controller_1.getAvailableDeliveryJobs);
router.get("/jobs/available", driver_controller_1.getAvailableDeliveryJobs);
/**
 * @swagger
 * /api/driver/my-jobs:
 *   get:
 *     summary: Ambil delivery job milik driver
 *     tags: [Driver]
 *     description: >
 *       Mengambil daftar delivery job yang sudah pernah diambil oleh driver login.
 *       Response juga menyertakan data toko, alamat pickup, alamat tujuan,
 *       dan ringkasan order.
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
 *           example: TAKEN
 *       - in: query
 *         name: deliveryMethod
 *         schema:
 *           type: string
 *           enum: [INSTANT, NEXT_DAY, REGULAR]
 *           example: REGULAR
 *     responses:
 *       200:
 *         description: Daftar delivery job driver berhasil diambil
 *       400:
 *         description: Filter status atau delivery method tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 */
router.get("/my-jobs", driver_controller_1.getMyDeliveryJobs);
/**
 * Alias frontend:
 * Endpoint utama tetap /api/driver/my-jobs.
 */
router.get("/jobs", driver_controller_1.getMyDeliveryJobs);
router.get("/history", driver_controller_1.getMyDeliveryJobs);
/**
 * @swagger
 * /api/driver/active:
 *   get:
 *     summary: Ambil delivery job aktif driver
 *     tags: [Driver]
 *     description: >
 *       Mengambil delivery job aktif driver yang statusnya TAKEN.
 *       Response menyertakan storeAddress/pickupAddress dari delivery job
 *       atau fallback dari alamat toko pada order.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Delivery job aktif berhasil diambil atau tidak ada job aktif
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 */
router.get("/active", driver_controller_1.getMyActiveDeliveryJob);
/**
 * Alias frontend:
 * Endpoint utama tetap /api/driver/active.
 */
router.get("/active-job", driver_controller_1.getMyActiveDeliveryJob);
router.get("/jobs/active", driver_controller_1.getMyActiveDeliveryJob);
/**
 * @swagger
 * /api/driver/jobs/{id}:
 *   get:
 *     summary: Ambil detail delivery job
 *     tags: [Driver]
 *     description: >
 *       Alias detail delivery job berdasarkan ID.
 *       Driver hanya bisa melihat job miliknya atau job yang masih AVAILABLE
 *       dan belum diambil driver lain.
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
 *         description: Detail delivery job berhasil diambil
 *       400:
 *         description: ID delivery job tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 *       404:
 *         description: Delivery job tidak ditemukan
 */
router.get("/jobs/:id", driver_controller_1.getDeliveryJobDetail);
/**
 * @swagger
 * /api/driver/jobs/{id}/take:
 *   patch:
 *     summary: Ambil delivery job
 *     tags: [Driver]
 *     description: >
 *       Alias untuk driver mengambil delivery job yang tersedia.
 *       Setelah berhasil diambil, status job berubah menjadi TAKEN dan order
 *       berubah dari MENUNGGU_PENGIRIM menjadi SEDANG_DIKIRIM.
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
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 example: Saya ambil job ini sekarang.
 *     responses:
 *       200:
 *         description: Delivery job berhasil diambil
 *       400:
 *         description: Delivery job tidak tersedia atau order belum bisa dikirim
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 *       404:
 *         description: Delivery job tidak ditemukan
 *       409:
 *         description: Delivery job sudah diambil driver lain
 */
router.patch("/jobs/:id/take", driver_controller_1.takeDeliveryJob);
/**
 * @swagger
 * /api/driver/jobs/{id}/complete:
 *   patch:
 *     summary: Selesaikan delivery job
 *     tags: [Driver]
 *     description: >
 *       Alias untuk driver menyelesaikan delivery job miliknya.
 *       Setelah berhasil, job berubah menjadi COMPLETED, order berubah menjadi PESANAN_SELESAI,
 *       lalu seller income dan driver earning masuk ke wallet masing-masing.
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
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 example: Pesanan sudah diterima pembeli.
 *     responses:
 *       200:
 *         description: Delivery job berhasil diselesaikan
 *       400:
 *         description: Delivery job atau order belum bisa diselesaikan
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 *       404:
 *         description: Delivery job tidak ditemukan
 */
router.patch("/jobs/:id/complete", driver_controller_1.completeDeliveryJob);
/**
 * @swagger
 * /api/driver/{id}:
 *   get:
 *     summary: Ambil detail delivery job
 *     tags: [Driver]
 *     description: >
 *       Mengambil detail delivery job berdasarkan ID.
 *       Driver hanya bisa melihat job miliknya atau job yang masih AVAILABLE
 *       dan belum diambil driver lain.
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
 *         description: Detail delivery job berhasil diambil
 *       400:
 *         description: ID delivery job tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 *       404:
 *         description: Delivery job tidak ditemukan
 */
router.get("/:id", driver_controller_1.getDeliveryJobDetail);
/**
 * @swagger
 * /api/driver/{id}/take:
 *   patch:
 *     summary: Ambil delivery job
 *     tags: [Driver]
 *     description: >
 *       Driver mengambil delivery job yang tersedia.
 *       Setelah berhasil diambil, status job berubah menjadi TAKEN dan order
 *       berubah dari MENUNGGU_PENGIRIM menjadi SEDANG_DIKIRIM.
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
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 example: Saya ambil job ini sekarang.
 *     responses:
 *       200:
 *         description: Delivery job berhasil diambil
 *       400:
 *         description: Delivery job tidak tersedia atau order belum bisa dikirim
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 *       404:
 *         description: Delivery job tidak ditemukan
 *       409:
 *         description: Delivery job sudah diambil driver lain
 */
router.patch("/:id/take", driver_controller_1.takeDeliveryJob);
/**
 * @swagger
 * /api/driver/{id}/complete:
 *   patch:
 *     summary: Selesaikan delivery job
 *     tags: [Driver]
 *     description: >
 *       Driver menyelesaikan delivery job miliknya.
 *       Setelah berhasil, job berubah menjadi COMPLETED, order berubah menjadi PESANAN_SELESAI,
 *       lalu seller income dan driver earning masuk ke wallet masing-masing.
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
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               notes:
 *                 type: string
 *                 example: Pesanan sudah diterima pembeli.
 *     responses:
 *       200:
 *         description: Delivery job berhasil diselesaikan
 *       400:
 *         description: Delivery job atau order belum bisa diselesaikan
 *       401:
 *         description: Token tidak valid atau user belum login
 *       403:
 *         description: Hanya active role DRIVER yang boleh mengakses endpoint ini
 *       404:
 *         description: Delivery job tidak ditemukan
 */
router.patch("/:id/complete", driver_controller_1.completeDeliveryJob);
exports.default = router;
