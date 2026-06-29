"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const client_1 = require("@prisma/client");
const prisma = new client_1.PrismaClient();
const hashPassword = async (password) => {
    return bcryptjs_1.default.hash(password, 10);
};
const slugify = (value) => {
    const slug = value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");
    return slug || "item";
};
const addUserRoles = async (userId, roles) => {
    await prisma.userRole.createMany({
        data: roles.map((role) => ({
            userId,
            role,
        })),
        skipDuplicates: true,
    });
};
const ensureWalletAndCart = async (userId) => {
    await prisma.wallet.upsert({
        where: {
            userId,
        },
        update: {},
        create: {
            userId,
            balance: 500000,
        },
    });
    await prisma.cart.upsert({
        where: {
            userId,
        },
        update: {},
        create: {
            userId,
        },
    });
};
const ensureWalletTopUpHistory = async (userId) => {
    const wallet = await prisma.wallet.findUnique({
        where: {
            userId,
        },
        select: {
            id: true,
            transactions: {
                where: {
                    type: client_1.WalletTransactionType.TOP_UP,
                    description: "Saldo awal dari seed data SEAPEDIA.",
                },
                select: {
                    id: true,
                },
                take: 1,
            },
        },
    });
    if (!wallet)
        return;
    if (wallet.transactions.length > 0)
        return;
    await prisma.walletTransaction.create({
        data: {
            walletId: wallet.id,
            type: client_1.WalletTransactionType.TOP_UP,
            status: client_1.WalletTransactionStatus.SUCCESS,
            amount: 500000,
            description: "Saldo awal dari seed data SEAPEDIA.",
        },
    });
};
const main = async () => {
    console.log("Start seeding SEAPEDIA...");
    const defaultPassword = await hashPassword("password123");
    /**
     * USERS
     *
     * USER di project ini merepresentasikan Buyer/Pembeli.
     */
    const admin = await prisma.user.upsert({
        where: {
            email: "admin@seapedia.test",
        },
        update: {
            name: "Admin SEAPEDIA",
            role: client_1.Role.ADMIN,
            activeRole: client_1.Role.ADMIN,
        },
        create: {
            name: "Admin SEAPEDIA",
            email: "admin@seapedia.test",
            passwordHash: defaultPassword,
            role: client_1.Role.ADMIN,
            activeRole: client_1.Role.ADMIN,
            phone: "080000000001",
            address: "Kantor pusat SEAPEDIA",
        },
    });
    const buyer = await prisma.user.upsert({
        where: {
            email: "buyer@seapedia.test",
        },
        update: {
            name: "Buyer SEAPEDIA",
            role: client_1.Role.USER,
            activeRole: client_1.Role.USER,
        },
        create: {
            name: "Buyer SEAPEDIA",
            email: "buyer@seapedia.test",
            passwordHash: defaultPassword,
            role: client_1.Role.USER,
            activeRole: client_1.Role.USER,
            phone: "080000000002",
            address: "Tangerang, Banten",
        },
    });
    const seller = await prisma.user.upsert({
        where: {
            email: "seller@seapedia.test",
        },
        update: {
            name: "Seller SEAPEDIA",
            role: client_1.Role.SELLER,
            activeRole: client_1.Role.SELLER,
        },
        create: {
            name: "Seller SEAPEDIA",
            email: "seller@seapedia.test",
            passwordHash: defaultPassword,
            role: client_1.Role.SELLER,
            activeRole: client_1.Role.SELLER,
            phone: "080000000003",
            address: "Jakarta Selatan",
        },
    });
    const driver = await prisma.user.upsert({
        where: {
            email: "driver@seapedia.test",
        },
        update: {
            name: "Driver SEAPEDIA",
            role: client_1.Role.DRIVER,
            activeRole: client_1.Role.DRIVER,
        },
        create: {
            name: "Driver SEAPEDIA",
            email: "driver@seapedia.test",
            passwordHash: defaultPassword,
            role: client_1.Role.DRIVER,
            activeRole: client_1.Role.DRIVER,
            phone: "080000000004",
            address: "Tangerang Kota",
        },
    });
    const multiRoleUser = await prisma.user.upsert({
        where: {
            email: "multi@seapedia.test",
        },
        update: {
            name: "Multi Role SEAPEDIA",
            role: client_1.Role.USER,
            activeRole: client_1.Role.USER,
        },
        create: {
            name: "Multi Role SEAPEDIA",
            email: "multi@seapedia.test",
            passwordHash: defaultPassword,
            role: client_1.Role.USER,
            activeRole: client_1.Role.USER,
            phone: "080000000005",
            address: "BSD City, Tangerang Selatan",
        },
    });
    await addUserRoles(admin.id, [client_1.Role.ADMIN]);
    await addUserRoles(buyer.id, [client_1.Role.USER]);
    await addUserRoles(seller.id, [client_1.Role.USER, client_1.Role.SELLER]);
    await addUserRoles(driver.id, [client_1.Role.USER, client_1.Role.DRIVER]);
    await addUserRoles(multiRoleUser.id, [client_1.Role.USER, client_1.Role.SELLER, client_1.Role.DRIVER]);
    await ensureWalletAndCart(buyer.id);
    await ensureWalletAndCart(seller.id);
    await ensureWalletAndCart(driver.id);
    await ensureWalletAndCart(multiRoleUser.id);
    await ensureWalletTopUpHistory(buyer.id);
    await ensureWalletTopUpHistory(seller.id);
    await ensureWalletTopUpHistory(driver.id);
    await ensureWalletTopUpHistory(multiRoleUser.id);
    /**
     * BUYER ADDRESSES
     */
    const existingBuyerAddress = await prisma.buyerAddress.findFirst({
        where: {
            userId: buyer.id,
            label: "Rumah",
        },
        select: {
            id: true,
        },
    });
    if (!existingBuyerAddress) {
        await prisma.buyerAddress.create({
            data: {
                userId: buyer.id,
                label: "Rumah",
                receiverName: "Buyer SEAPEDIA",
                receiverPhone: "080000000002",
                fullAddress: "Jl. SEAPEDIA Raya No. 10, Kecamatan Tangerang, Kota Tangerang",
                city: "Tangerang",
                province: "Banten",
                postalCode: "15111",
                isDefault: true,
            },
        });
    }
    const existingMultiAddress = await prisma.buyerAddress.findFirst({
        where: {
            userId: multiRoleUser.id,
            label: "Alamat Utama",
        },
        select: {
            id: true,
        },
    });
    if (!existingMultiAddress) {
        await prisma.buyerAddress.create({
            data: {
                userId: multiRoleUser.id,
                label: "Alamat Utama",
                receiverName: "Multi Role SEAPEDIA",
                receiverPhone: "080000000005",
                fullAddress: "Jl. Marketplace No. 8, BSD City, Tangerang Selatan",
                city: "Tangerang Selatan",
                province: "Banten",
                postalCode: "15345",
                isDefault: true,
            },
        });
    }
    /**
     * CATEGORIES
     */
    const fashionCategory = await prisma.category.upsert({
        where: {
            slug: "fashion",
        },
        update: {
            name: "Fashion",
        },
        create: {
            name: "Fashion",
            slug: "fashion",
        },
    });
    const shoesCategory = await prisma.category.upsert({
        where: {
            slug: "sepatu",
        },
        update: {
            name: "Sepatu",
        },
        create: {
            name: "Sepatu",
            slug: "sepatu",
        },
    });
    const bagCategory = await prisma.category.upsert({
        where: {
            slug: "tas",
        },
        update: {
            name: "Tas",
        },
        create: {
            name: "Tas",
            slug: "tas",
        },
    });
    /**
     * STORE
     */
    const store = await prisma.store.upsert({
        where: {
            sellerId: seller.id,
        },
        update: {
            name: "K-Shop SEAPEDIA",
            slug: "k-shop-seapedia",
            description: "Toko fashion pilihan di SEAPEDIA yang menjual sepatu, tas, dan produk gaya hidup.",
            logoUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30",
            address: "Jakarta Selatan",
            status: client_1.StoreStatus.ACTIVE,
        },
        create: {
            sellerId: seller.id,
            name: "K-Shop SEAPEDIA",
            slug: "k-shop-seapedia",
            description: "Toko fashion pilihan di SEAPEDIA yang menjual sepatu, tas, dan produk gaya hidup.",
            logoUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30",
            address: "Jakarta Selatan",
            status: client_1.StoreStatus.ACTIVE,
        },
    });
    /**
     * PRODUCTS
     */
    const productSeedData = [
        {
            name: "Nike Revolution 8",
            description: "Sepatu olahraga ringan dengan desain modern, nyaman digunakan untuk aktivitas harian, jalan santai, maupun olahraga ringan.",
            price: 899000,
            stock: 20,
            imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff",
            categoryId: shoesCategory.id,
        },
        {
            name: "Classic Street Hoodie",
            description: "Hoodie casual berbahan lembut dengan potongan modern. Cocok untuk gaya streetwear harian.",
            price: 249000,
            stock: 35,
            imageUrl: "https://images.unsplash.com/photo-1556821840-3a63f95609a7",
            categoryId: fashionCategory.id,
        },
        {
            name: "Urban Daily Backpack",
            description: "Tas ransel harian dengan kompartemen luas, cocok untuk kuliah, kerja, dan aktivitas outdoor ringan.",
            price: 329000,
            stock: 15,
            imageUrl: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62",
            categoryId: bagCategory.id,
        },
        {
            name: "Casual Denim Jacket",
            description: "Jaket denim casual dengan tampilan timeless untuk kebutuhan fashion harian.",
            price: 379000,
            stock: 12,
            imageUrl: "https://images.unsplash.com/photo-1543076447-215ad9ba6923",
            categoryId: fashionCategory.id,
        },
    ];
    const products = [];
    for (const item of productSeedData) {
        const slug = slugify(item.name);
        const product = await prisma.product.upsert({
            where: {
                storeId_slug: {
                    storeId: store.id,
                    slug,
                },
            },
            update: {
                name: item.name,
                description: item.description,
                price: item.price,
                stock: item.stock,
                imageUrl: item.imageUrl,
                status: client_1.ProductStatus.ACTIVE,
                categoryId: item.categoryId,
            },
            create: {
                storeId: store.id,
                name: item.name,
                slug,
                description: item.description,
                price: item.price,
                stock: item.stock,
                imageUrl: item.imageUrl,
                status: client_1.ProductStatus.ACTIVE,
                categoryId: item.categoryId,
            },
        });
        products.push(product);
    }
    /**
     * VOUCHERS
     */
    await prisma.voucher.upsert({
        where: {
            code: "SEAHEMAT50",
        },
        update: {
            name: "Voucher Hemat 50 Ribu",
            description: "Potongan Rp50.000 untuk transaksi minimal Rp250.000.",
            discountType: client_1.DiscountValueType.FIXED,
            discountValue: 50000,
            maxDiscount: 50000,
            minPurchase: 250000,
            remainingUsage: 100,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
        create: {
            code: "SEAHEMAT50",
            name: "Voucher Hemat 50 Ribu",
            description: "Potongan Rp50.000 untuk transaksi minimal Rp250.000.",
            discountType: client_1.DiscountValueType.FIXED,
            discountValue: 50000,
            maxDiscount: 50000,
            minPurchase: 250000,
            remainingUsage: 100,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
    });
    await prisma.voucher.upsert({
        where: {
            code: "SEAPEDIA10",
        },
        update: {
            name: "Voucher Diskon 10%",
            description: "Diskon 10% maksimal Rp75.000 untuk transaksi fashion.",
            discountType: client_1.DiscountValueType.PERCENTAGE,
            discountValue: 10,
            maxDiscount: 75000,
            minPurchase: 150000,
            remainingUsage: 200,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
        create: {
            code: "SEAPEDIA10",
            name: "Voucher Diskon 10%",
            description: "Diskon 10% maksimal Rp75.000 untuk transaksi fashion.",
            discountType: client_1.DiscountValueType.PERCENTAGE,
            discountValue: 10,
            maxDiscount: 75000,
            minPurchase: 150000,
            remainingUsage: 200,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
    });
    /**
     * PROMOS
     */
    await prisma.promo.upsert({
        where: {
            code: "PROMO12",
        },
        update: {
            name: "Promo Marketplace 12%",
            description: "Promo potongan 12% maksimal Rp100.000.",
            discountType: client_1.DiscountValueType.PERCENTAGE,
            discountValue: 12,
            maxDiscount: 100000,
            minPurchase: 200000,
            usageLimit: 500,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
        create: {
            code: "PROMO12",
            name: "Promo Marketplace 12%",
            description: "Promo potongan 12% maksimal Rp100.000.",
            discountType: client_1.DiscountValueType.PERCENTAGE,
            discountValue: 12,
            maxDiscount: 100000,
            minPurchase: 200000,
            usageLimit: 500,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
    });
    await prisma.promo.upsert({
        where: {
            code: "ONGKIRINSTANT",
        },
        update: {
            name: "Promo Bantuan Ongkir",
            description: "Potongan Rp15.000 untuk membantu biaya pengiriman.",
            discountType: client_1.DiscountValueType.FIXED,
            discountValue: 15000,
            maxDiscount: 15000,
            minPurchase: 100000,
            usageLimit: 300,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
        create: {
            code: "ONGKIRINSTANT",
            name: "Promo Bantuan Ongkir",
            description: "Potongan Rp15.000 untuk membantu biaya pengiriman.",
            discountType: client_1.DiscountValueType.FIXED,
            discountValue: 15000,
            maxDiscount: 15000,
            minPurchase: 100000,
            usageLimit: 300,
            expiresAt: new Date("2027-12-31T23:59:59.000Z"),
            isActive: true,
            createdById: admin.id,
        },
    });
    /**
     * APPLICATION REVIEWS
     * userId optional, jadi guest review juga bisa masuk.
     */
    const existingGuestReview = await prisma.applicationReview.findFirst({
        where: {
            reviewerName: "Guest SEAPEDIA",
            comment: "Aplikasinya mudah dipakai dan tampilan marketplace-nya cukup jelas.",
        },
        select: {
            id: true,
        },
    });
    if (!existingGuestReview) {
        await prisma.applicationReview.create({
            data: {
                reviewerName: "Guest SEAPEDIA",
                rating: 5,
                comment: "Aplikasinya mudah dipakai dan tampilan marketplace-nya cukup jelas.",
            },
        });
    }
    const existingBuyerAppReview = await prisma.applicationReview.findFirst({
        where: {
            userId: buyer.id,
            reviewerName: buyer.name,
            comment: "SEAPEDIA terasa seperti marketplace beneran karena ada buyer, seller, dan driver.",
        },
        select: {
            id: true,
        },
    });
    if (!existingBuyerAppReview) {
        await prisma.applicationReview.create({
            data: {
                userId: buyer.id,
                reviewerName: buyer.name,
                rating: 5,
                comment: "SEAPEDIA terasa seperti marketplace beneran karena ada buyer, seller, dan driver.",
            },
        });
    }
    /**
     * PRODUCT REVIEWS
     */
    const firstProduct = products[0];
    if (firstProduct) {
        await prisma.productReview.upsert({
            where: {
                userId_productId: {
                    userId: buyer.id,
                    productId: firstProduct.id,
                },
            },
            update: {
                rating: 5,
                comment: "Produknya nyaman dan cocok untuk aktivitas harian. Recommended.",
            },
            create: {
                userId: buyer.id,
                productId: firstProduct.id,
                rating: 5,
                comment: "Produknya nyaman dan cocok untuk aktivitas harian. Recommended.",
            },
        });
    }
    /**
     * SYSTEM SETTING
     * Untuk kebutuhan simulasi next day / overdue handling.
     */
    await prisma.systemSetting.upsert({
        where: {
            key: "SIMULATED_DATE",
        },
        update: {
            value: new Date().toISOString(),
        },
        create: {
            key: "SIMULATED_DATE",
            value: new Date().toISOString(),
        },
    });
    await prisma.systemSetting.upsert({
        where: {
            key: "PPN_RATE",
        },
        update: {
            value: "0.12",
        },
        create: {
            key: "PPN_RATE",
            value: "0.12",
        },
    });
    await prisma.systemSetting.upsert({
        where: {
            key: `DELIVERY_FEE_${client_1.DeliveryMethod.INSTANT}`,
        },
        update: {
            value: "25000",
        },
        create: {
            key: `DELIVERY_FEE_${client_1.DeliveryMethod.INSTANT}`,
            value: "25000",
        },
    });
    await prisma.systemSetting.upsert({
        where: {
            key: `DELIVERY_FEE_${client_1.DeliveryMethod.NEXT_DAY}`,
        },
        update: {
            value: "15000",
        },
        create: {
            key: `DELIVERY_FEE_${client_1.DeliveryMethod.NEXT_DAY}`,
            value: "15000",
        },
    });
    await prisma.systemSetting.upsert({
        where: {
            key: `DELIVERY_FEE_${client_1.DeliveryMethod.REGULAR}`,
        },
        update: {
            value: "10000",
        },
        create: {
            key: `DELIVERY_FEE_${client_1.DeliveryMethod.REGULAR}`,
            value: "10000",
        },
    });
    console.log("SEAPEDIA seed completed.");
    console.table([
        {
            role: "ADMIN",
            email: "admin@seapedia.test",
            password: "password123",
        },
        {
            role: "BUYER / USER",
            email: "buyer@seapedia.test",
            password: "password123",
        },
        {
            role: "SELLER",
            email: "seller@seapedia.test",
            password: "password123",
        },
        {
            role: "DRIVER",
            email: "driver@seapedia.test",
            password: "password123",
        },
        {
            role: "MULTI ROLE",
            email: "multi@seapedia.test",
            password: "password123",
        },
    ]);
};
main()
    .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
