import { customAlphabet } from "nanoid";

// human-friendly booking reference, e.g. BK-7F3K9Q
const codeAlphabet = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6);
export function generateBookingCode() {
  return `BK-${codeAlphabet()}`;
}

// long, unguessable token used in the guest's "manage booking" link
const tokenAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const generateToken = customAlphabet(tokenAlphabet, 40);
export function generateManageToken() {
  return generateToken();
}
