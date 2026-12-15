/// <reference path="./types/session.d.ts" />
import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import session from "express-session";
import { publicRouter } from "./routes/public";
import { adminRouter } from "./routes/admin";

const app = express();

const clientOrigin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const adminOrigin = process.env.ADMIN_ORIGIN || "http://localhost:5174";
const allowedOrigins = new Set([clientOrigin, adminOrigin]);
// dev convenience: also allow any other localhost port (e.g. when Vite falls back to a free port)
const isDevLocalhostOrigin = (origin: string) => /^http:\/\/localhost:\d+$/.test(origin);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin) || isDevLocalhostOrigin(origin)) {
        return callback(null, true);
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(
  session({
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
  })
);

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api", publicRouter);
app.use("/api/admin", adminRouter);

// centralized error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const port = process.env.PORT ? Number(process.env.PORT) : 4000;
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
