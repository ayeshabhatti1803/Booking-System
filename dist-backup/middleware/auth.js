"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAdmin = requireAdmin;
function requireAdmin(req, res, next) {
    if (!req.session.adminId) {
        return res.status(401).json({ error: "Not authenticated" });
    }
    next();
}
