"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateBookingCode = generateBookingCode;
exports.generateManageToken = generateManageToken;
const nanoid_1 = require("nanoid");
// human-friendly booking reference, e.g. BK-7F3K9Q
const codeAlphabet = (0, nanoid_1.customAlphabet)("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);
function generateBookingCode() {
    return `BK-${codeAlphabet()}`;
}
// long, unguessable token used in the guest's "manage booking" link
const tokenAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const generateToken = (0, nanoid_1.customAlphabet)(tokenAlphabet, 40);
function generateManageToken() {
    return generateToken();
}
