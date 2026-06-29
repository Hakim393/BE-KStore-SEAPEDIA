"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_controller_1 = require("../controllers/auth.controller");
const auth_middleware_1 = require("../middleware/auth.middleware");
const router = (0, express_1.Router)();
/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register akun baru
 *     tags: [Auth]
 *     description: >
 *       Membuat akun baru di SEAPEDIA.
 *       Register publik selalu membuat akun dengan role USER sebagai Buyer/Pembeli.
 *       User tidak bisa langsung mendaftar sebagai SELLER, DRIVER, atau ADMIN melalui endpoint publik ini.
 *       Untuk mendapatkan akses SELLER, user harus login sebagai USER terlebih dahulu,
 *       lalu membuat toko dari halaman profile.
 *       Setelah toko dibuat, user tetap login default sebagai USER,
 *       dan bisa masuk dashboard toko melalui fitur "Masuk Toko Anda".
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - password
 *             properties:
 *               name:
 *                 type: string
 *                 example: Fikhi Hakim
 *               email:
 *                 type: string
 *                 example: fikhi@example.com
 *               password:
 *                 type: string
 *                 example: password123
 *               phone:
 *                 type: string
 *                 example: "081234567890"
 *               address:
 *                 type: string
 *                 example: Tangerang, Banten
 *     responses:
 *       201:
 *         description: Register berhasil
 *       400:
 *         description: Data input tidak valid
 *       409:
 *         description: Email sudah digunakan
 */
router.post("/register", auth_controller_1.register);
/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Login user
 *     tags: [Auth]
 *     description: >
 *       Login menggunakan email dan password.
 *       Sesuai alur SEAPEDIA, jika user memiliki akses USER,
 *       maka login biasa tanpa activeRole akan default masuk sebagai USER/Buyer.
 *       Walaupun user sudah memiliki toko dan akses SELLER,
 *       sistem tidak otomatis mengarahkan user ke dashboard seller setelah login.
 *       Untuk masuk dashboard toko, frontend harus memanggil /api/auth/active-role
 *       dengan activeRole SELLER setelah user klik tombol "Masuk Toko Anda".
 *       Authorization di SEAPEDIA mengikuti activeRole pada token.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: fikhi@example.com
 *               password:
 *                 type: string
 *                 example: password123
 *               activeRole:
 *                 type: string
 *                 enum: [USER, SELLER, DRIVER, ADMIN]
 *                 example: USER
 *                 description: >
 *                   Opsional. Jika tidak dikirim, backend akan default ke USER jika user memiliki akses USER.
 *                   Kirim SELLER hanya jika ingin login langsung dalam mode SELLER dan user memang memiliki akses toko.
 *     responses:
 *       200:
 *         description: Login berhasil
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Email atau password salah
 *       403:
 *         description: Active role tidak termasuk akses yang dimiliki user
 */
router.post("/login", auth_controller_1.login);
/**
 * @swagger
 * /api/auth/active-role:
 *   patch:
 *     summary: Pilih active role user
 *     tags: [Auth]
 *     description: >
 *       Mengubah activeRole user pada session saat ini.
 *       Endpoint ini digunakan untuk berpindah mode akun.
 *       Contoh alur:
 *       user login sebagai USER, membuka profile, lalu klik "Masuk Toko Anda".
 *       Frontend kemudian memanggil endpoint ini dengan activeRole SELLER.
 *       Jika user sudah memiliki toko, backend akan mengizinkan activeRole SELLER
 *       dan mengembalikan token baru.
 *       Token baru tersebut wajib disimpan frontend agar endpoint seller bisa diakses.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - activeRole
 *             properties:
 *               activeRole:
 *                 type: string
 *                 enum: [USER, SELLER, DRIVER, ADMIN]
 *                 example: SELLER
 *     responses:
 *       200:
 *         description: Active role berhasil dipilih dan token baru dikembalikan
 *       400:
 *         description: Active role tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Role yang dipilih tidak dimiliki user atau user belum memiliki toko untuk akses SELLER
 *       404:
 *         description: User tidak ditemukan
 */
router.patch("/active-role", auth_middleware_1.authMiddleware, auth_controller_1.selectActiveRole);
/**
 * @swagger
 * /api/auth/roles:
 *   post:
 *     summary: Tambah role non-admin ke akun login
 *     tags: [Auth]
 *     description: >
 *       Menambahkan role non-admin ke akun user yang sedang login.
 *       Untuk role SELLER, user harus sudah memiliki toko.
 *       Endpoint ini bukan alur utama untuk membuat seller.
 *       Alur utama seller adalah USER membuat toko terlebih dahulu,
 *       lalu backend memberi akses SELLER berdasarkan toko tersebut.
 *       ADMIN tidak dapat ditambahkan sendiri melalui endpoint ini.
 *     security:
 *       - bearerAuth: []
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
 *                 enum: [USER, SELLER, DRIVER]
 *                 example: SELLER
 *     responses:
 *       200:
 *         description: Role berhasil ditambahkan
 *       400:
 *         description: Role tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Role ADMIN tidak bisa ditambahkan sendiri atau syarat role belum terpenuhi
 *       404:
 *         description: User tidak ditemukan
 */
router.post("/roles", auth_middleware_1.authMiddleware, auth_controller_1.addMyRole);
/**
 * @swagger
 * /api/auth/profile:
 *   get:
 *     summary: Ambil profile user login
 *     tags: [Auth]
 *     description: >
 *       Mengambil data profile user berdasarkan JWT token.
 *       Response mencakup role utama, activeRole, semua akses role yang dimiliki,
 *       wallet, alamat, toko, cart, hasStore, canAccessSeller, dan ringkasan finansial.
 *       Jika user memiliki toko, response profile akan menunjukkan bahwa user bisa mengakses SELLER,
 *       tetapi activeRole tetap mengikuti session yang sedang aktif.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Profile berhasil diambil
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: User tidak ditemukan
 */
router.get("/profile", auth_middleware_1.authMiddleware, auth_controller_1.getProfile);
/**
 * @swagger
 * /api/auth/profile:
 *   patch:
 *     summary: Update profile user login
 *     tags: [Auth]
 *     description: Mengubah data profile user seperti nama, nomor telepon, dan alamat.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 example: Fikhi Hakim
 *               phone:
 *                 type: string
 *                 example: "081234567890"
 *               address:
 *                 type: string
 *                 example: Tangerang, Banten
 *     responses:
 *       200:
 *         description: Profile berhasil diperbarui
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau user belum login
 *       404:
 *         description: User tidak ditemukan
 */
router.patch("/profile", auth_middleware_1.authMiddleware, auth_controller_1.updateProfile);
/**
 * @swagger
 * /api/auth/change-password:
 *   patch:
 *     summary: Ubah password user login
 *     tags: [Auth]
 *     description: >
 *       Mengubah password user yang sedang login.
 *       Frontend boleh mengirim oldPassword dan newPassword saja.
 *       confirmPassword bersifat opsional; jika dikirim, nilainya harus sama dengan newPassword.
 *       currentPassword juga didukung sebagai alias dari oldPassword.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - oldPassword
 *               - newPassword
 *             properties:
 *               oldPassword:
 *                 type: string
 *                 example: password123
 *               currentPassword:
 *                 type: string
 *                 example: password123
 *               newPassword:
 *                 type: string
 *                 example: password456
 *               confirmPassword:
 *                 type: string
 *                 example: password456
 *                 description: Opsional
 *     responses:
 *       200:
 *         description: Password berhasil diubah
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Password lama salah atau token tidak valid
 *       404:
 *         description: User tidak ditemukan
 */
router.patch("/change-password", auth_middleware_1.authMiddleware, auth_controller_1.changePassword);
/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: Logout user
 *     tags: [Auth]
 *     description: >
 *       Logout user. Karena JWT bersifat stateless,
 *       frontend cukup menghapus token dari localStorage/sessionStorage.
 *       Setelah login ulang, jika user memiliki akses USER,
 *       backend akan default mengaktifkan mode USER.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Logout berhasil
 *       401:
 *         description: Token tidak valid atau user belum login
 */
router.post("/logout", auth_middleware_1.authMiddleware, auth_controller_1.logout);
exports.default = router;
