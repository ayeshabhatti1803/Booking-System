"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const express_session_1 = __importDefault(require("express-session"));
const public_1 = require("./routes/public");
const admin_1 = require("./routes/admin");
const app = (0, express_1.default)();
const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const adminOrigin = process.env.ADMIN_ORIGIN || "http://localhost:5174";
const allowedOrigins = new Set([clientOrigin, adminOrigin]);
// dev convenience: also allow any other localhost port (e.g. when Vite falls back to a free port)
const isDevLocalhostOrigin = (origin) => /^http:\/\/localhost:\d+$/.test(origin);
app.use((0, cors_1.default)({
    origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin) || isDevLocalhostOrigin(origin)) {
            return callback(null, true);
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
}));
app.use(express_1.default.json());
app.use((0, express_session_1.default)({
    name: "hotel.sid",
    secret: process.env.SESSION_SECRET || "dev-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false, // set true when served over HTTPS in production
        maxAge: 1000 * 60 * 60 * 8, // 8 hours
    },
}));
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api", public_1.publicRouter);
app.use("/api/admin", admin_1.adminRouter);
// centralized error handler
app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
});
const port = process.env.PORT ? Number(process.env.PORT) : 4000;
app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
});
