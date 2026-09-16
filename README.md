# SEAPEDIA Backend

Backend API for SEAPEDIA, an e-commerce platform designed to support
buyers, sellers, drivers, and administrators in a single platform.

## Overview

SEAPEDIA is an e-commerce backend project that provides APIs for
managing users, stores, products, shopping carts, orders, payments,
delivery, discounts, wallets, and product reviews.

The system is designed with role-based access for:

- USER — Buyer / Customer
- SELLER — Store owner
- DRIVER — Delivery partner
- ADMIN — Platform administrator

## Features

### Authentication & Authorization
- User registration and login
- Password hashing with bcrypt
- JWT-based authentication
- Role-based access control
- Multiple user roles

### User & Buyer
- User management
- Buyer address management
- User wallet
- Wallet transaction history
- Order history
- Product reviews

### Seller & Store
- Store management
- Store status management
- Product management
- Product categories
- Product stock management

### Shopping
- Shopping cart
- Cart item management
- Product catalog
- Product status
- Product reviews and ratings

### Order Management
- Order creation
- Order items
- Order status tracking
- Payment status tracking
- Order status history
- Shipping address
- Courier and tracking information
- Delivery method selection

### Delivery
- Delivery job management
- Driver assignment
- Delivery status tracking
- Driver earnings

### Wallet & Payment
- Wallet balance
- Top-up transactions
- Payment transactions
- Refund transactions
- Seller income
- Driver earnings

### Discount System
- Voucher management
- Promotional codes
- Fixed and percentage discounts
- Minimum purchase requirements
- Usage limits
- Discount expiration
- Discount usage tracking

### Product Reviews
- Product ratings
- Product comments
- One review per user per product

### API Documentation
- Swagger API documentation
- API specification using Swagger JSDoc
- Swagger UI for testing and exploring endpoints

## Tech Stack

- TypeScript
- Node.js
- Express.js
- PostgreSQL
- Prisma ORM
- JWT
- bcrypt
- Swagger / OpenAPI
- Helmet
- CORS
- Morgan
- XSS protection

## Project Structure

```text
BE-KStore-SEAPEDIA/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
│
├── src/
│   └── ...
│
├── dist/
├── package.json
├── prisma.config.ts
├── tsconfig.json
└── README.md
