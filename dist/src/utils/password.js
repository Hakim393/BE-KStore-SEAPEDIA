"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.comparePassword = exports.hashPassword = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const SALT_ROUNDS = 10;
const hashPassword = async (plainPassword) => {
    if (!plainPassword || plainPassword.trim().length < 6) {
        throw new Error("Password minimal 6 karakter.");
    }
    return bcryptjs_1.default.hash(plainPassword, SALT_ROUNDS);
};
exports.hashPassword = hashPassword;
const comparePassword = async (plainPassword, passwordHash) => {
    if (!plainPassword || !passwordHash) {
        return false;
    }
    return bcryptjs_1.default.compare(plainPassword, passwordHash);
};
exports.comparePassword = comparePassword;
