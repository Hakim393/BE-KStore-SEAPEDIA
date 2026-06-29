import { Router } from "express";
import { Role } from "@prisma/client";
import {
  advanceSimulationDate,
  getSimulationStatus,
  processOverdueOrders,
  resetSimulationDate,
  runNextDaySimulation,
  setSimulationDate,
} from "../controllers/simulation.controller";
import { authMiddleware, authorizeRoles } from "../middleware/auth.middleware";

const router = Router();

/**
 * Semua endpoint simulasi wajib login dan activeRole harus ADMIN.
 */
router.use(authMiddleware);
router.use(authorizeRoles(Role.ADMIN));

/**
 * @swagger
 * tags:
 *   name: Simulation
 *   description: Simulasi tanggal dan proses auto return/refund order overdue SEAPEDIA
 */

/**
 * @swagger
 * /api/simulation/status:
 *   get:
 *     summary: Ambil status simulasi
 *     tags: [Simulation]
 *     description: >
 *       Mengambil tanggal simulasi saat ini, jumlah order overdue,
 *       jumlah order aktif, order selesai, order dikembalikan,
 *       statistik delivery job, dan statistik order berdasarkan delivery method.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Status simulasi berhasil diambil
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.get("/status", getSimulationStatus);

/**
 * @swagger
 * /api/simulation/date:
 *   patch:
 *     summary: Set tanggal simulasi
 *     tags: [Simulation]
 *     description: >
 *       Mengubah tanggal simulasi ke tanggal tertentu.
 *       Bisa langsung menjalankan proses overdue order jika processOverdue bernilai true.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - simulationDate
 *             properties:
 *               simulationDate:
 *                 type: string
 *                 format: date-time
 *                 example: "2027-01-01T00:00:00.000Z"
 *               processOverdue:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Tanggal simulasi berhasil diperbarui
 *       400:
 *         description: Tanggal simulasi tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.patch("/date", setSimulationDate);

/**
 * @swagger
 * /api/simulation/advance:
 *   patch:
 *     summary: Majukan tanggal simulasi
 *     tags: [Simulation]
 *     description: >
 *       Memajukan tanggal simulasi beberapa hari.
 *       Secara default proses overdue order akan langsung dijalankan.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               days:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 365
 *                 example: 1
 *               processOverdue:
 *                 type: boolean
 *                 example: true
 *     responses:
 *       200:
 *         description: Simulasi berhasil dimajukan
 *       400:
 *         description: Data input tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.patch("/advance", advanceSimulationDate);

/**
 * @swagger
 * /api/simulation/next-day:
 *   post:
 *     summary: Jalankan simulasi next day
 *     tags: [Simulation]
 *     description: >
 *       Memajukan tanggal simulasi sebanyak 1 hari dan langsung menjalankan proses auto return/refund
 *       untuk order yang sudah melewati deliveryDeadline.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Simulasi next day berhasil dijalankan
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.post("/next-day", runNextDaySimulation);

/**
 * @swagger
 * /api/simulation/process-overdue:
 *   post:
 *     summary: Proses order overdue
 *     tags: [Simulation]
 *     description: >
 *       Menjalankan proses auto return/refund untuk order yang statusnya masih aktif
 *       dan deliveryDeadline sudah lewat dari tanggal simulasi.
 *       Bisa menerima simulationDate manual, atau memakai tanggal simulasi yang tersimpan.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               simulationDate:
 *                 type: string
 *                 format: date-time
 *                 example: "2027-01-01T00:00:00.000Z"
 *               saveSimulationDate:
 *                 type: boolean
 *                 example: false
 *     responses:
 *       200:
 *         description: Proses overdue order berhasil dijalankan
 *       400:
 *         description: Tanggal simulasi tidak valid
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.post("/process-overdue", processOverdueOrders);

/**
 * @swagger
 * /api/simulation/reset:
 *   patch:
 *     summary: Reset tanggal simulasi
 *     tags: [Simulation]
 *     description: Mengembalikan tanggal simulasi ke tanggal saat ini.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tanggal simulasi berhasil di-reset
 *       401:
 *         description: Token tidak valid atau belum login
 *       403:
 *         description: Hanya active role ADMIN yang boleh mengakses endpoint ini
 */
router.patch("/reset", resetSimulationDate);

export default router;
