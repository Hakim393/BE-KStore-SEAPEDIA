"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const address_routes_1 = __importDefault(require("./address.routes"));
const admin_routes_1 = __importDefault(require("./admin.routes"));
const auth_routes_1 = __importDefault(require("./auth.routes"));
const cart_routes_1 = __importDefault(require("./cart.routes"));
const discount_routes_1 = __importDefault(require("./discount.routes"));
const driver_routes_1 = __importDefault(require("./driver.routes"));
const order_routes_1 = __importDefault(require("./order.routes"));
const product_routes_1 = __importDefault(require("./product.routes"));
const review_routes_1 = __importDefault(require("./review.routes"));
const simulation_routes_1 = __importDefault(require("./simulation.routes"));
const store_routes_1 = __importDefault(require("./store.routes"));
const wallet_routes_1 = __importDefault(require("./wallet.routes"));
const router = (0, express_1.Router)();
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
router.use("/auth", auth_routes_1.default);
/**
 * Admin routes
 */
router.use("/admin", admin_routes_1.default);
/**
 * Buyer / marketplace routes
 */
router.use("/cart", cart_routes_1.default);
router.use("/orders", order_routes_1.default);
router.use("/wallet", wallet_routes_1.default);
router.use("/addresses", address_routes_1.default);
/**
 * Catalog routes
 */
router.use("/products", product_routes_1.default);
router.use("/stores", store_routes_1.default);
router.use("/discounts", discount_routes_1.default);
/**
 * Review routes
 */
router.use("/reviews", review_routes_1.default);
/**
 * Driver routes
 */
router.use("/driver", driver_routes_1.default);
/**
 * Simulation routes
 */
router.use("/simulation", simulation_routes_1.default);
exports.default = router;
