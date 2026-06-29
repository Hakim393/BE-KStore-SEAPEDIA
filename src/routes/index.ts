import { Router } from "express";

import addressRoutes from "./address.routes";
import adminRoutes from "./admin.routes";
import authRoutes from "./auth.routes";
import cartRoutes from "./cart.routes";
import discountRoutes from "./discount.routes";
import driverRoutes from "./driver.routes";
import orderRoutes from "./order.routes";
import productRoutes from "./product.routes";
import reviewRoutes from "./review.routes";
import simulationRoutes from "./simulation.routes";
import storeRoutes from "./store.routes";
import walletRoutes from "./wallet.routes";

const router = Router();

/**
 * @swagger
 * /api:
 *   get:
 *     summary: API health check
 *     tags: [Health]
 *     description: Mengecek apakah SEAPEDIA Backend API berjalan dengan baik.
 *     responses:
 *       200:
 *         description: API berhasil berjalan
 */
router.get("/", (_req, res) => {
  return res.status(200).json({
    success: true,
    message: "SEAPEDIA Backend API is running.",
    endpoints: {
      auth: "/api/auth",
      admin: "/api/admin",
      stores: "/api/stores",
      products: "/api/products",
      cart: "/api/cart",
      orders: "/api/orders",
      reviews: "/api/reviews",
      wallet: "/api/wallet",
      addresses: "/api/addresses",
      discounts: "/api/discounts",
      driver: "/api/driver",
      simulation: "/api/simulation",
    },
  });
});

/**
 * Public/Auth routes
 */
router.use("/auth", authRoutes);

/**
 * Admin routes
 */
router.use("/admin", adminRoutes);

/**
 * Buyer / marketplace routes
 */
router.use("/cart", cartRoutes);
router.use("/orders", orderRoutes);
router.use("/wallet", walletRoutes);
router.use("/addresses", addressRoutes);

/**
 * Catalog routes
 */
router.use("/products", productRoutes);
router.use("/stores", storeRoutes);
router.use("/discounts", discountRoutes);

/**
 * Review routes
 */
router.use("/reviews", reviewRoutes);

/**
 * Driver routes
 */
router.use("/driver", driverRoutes);

/**
 * Simulation routes
 */
router.use("/simulation", simulationRoutes);

export default router;
