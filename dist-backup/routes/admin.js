"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminRouter = void 0;
const express_1 = require("express");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const zod_1 = require("zod");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const availability_1 = require("../utils/availability");
const tokens_1 = require("../utils/tokens");
exports.adminRouter = (0, express_1.Router)();
// ---- Auth ----
const loginSchema = zod_1.z.object({
    username: zod_1.z.string().min(1),
    password: zod_1.z.string().min(1),
});
exports.adminRouter.post("/login", async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid credentials" });
    const { username, password } = parsed.data;
    const admin = await prisma_1.prisma.admin.findUnique({ where: { username } });
    if (!admin)
        return res.status(401).json({ error: "Invalid username or password" });
    const valid = await bcryptjs_1.default.compare(password, admin.passwordHash);
    if (!valid)
        return res.status(401).json({ error: "Invalid username or password" });
    req.session.adminId = admin.id;
    res.json({ id: admin.id, username: admin.username });
});
exports.adminRouter.post("/logout", (req, res) => {
    req.session.destroy(() => res.json({ success: true }));
});
exports.adminRouter.get("/me", auth_1.requireAdmin, async (req, res) => {
    const admin = await prisma_1.prisma.admin.findUnique({ where: { id: req.session.adminId } });
    if (!admin)
        return res.status(401).json({ error: "Not authenticated" });
    res.json({ id: admin.id, username: admin.username });
});
// everything below requires an authenticated admin
exports.adminRouter.use(auth_1.requireAdmin);
// ---- Dashboard ----
exports.adminRouter.get("/dashboard", async (_req, res) => {
    const now = new Date();
    const startOfToday = new Date(now.toDateString());
    const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
    const [checkInsToday, checkOutsToday, upcomingBookings, totalRoomTypes, activeBookings] = await Promise.all([
        prisma_1.prisma.booking.count({
            where: { status: "CONFIRMED", checkIn: { gte: startOfToday, lt: endOfToday } },
        }),
        prisma_1.prisma.booking.count({
            where: { status: "CONFIRMED", checkOut: { gte: startOfToday, lt: endOfToday } },
        }),
        prisma_1.prisma.booking.count({
            where: { status: "CONFIRMED", checkIn: { gte: startOfToday } },
        }),
        prisma_1.prisma.roomType.count({ where: { active: true } }),
        prisma_1.prisma.booking.findMany({ where: { status: "CONFIRMED" } }),
    ]);
    const revenue = activeBookings.reduce((sum, b) => sum + b.totalPrice, 0);
    res.json({
        checkInsToday,
        checkOutsToday,
        upcomingBookings,
        totalRoomTypes,
        totalConfirmedRevenue: Math.round(revenue * 100) / 100,
    });
});
// ---- Room type management ----
exports.adminRouter.get("/room-types", async (_req, res) => {
    const roomTypes = await prisma_1.prisma.roomType.findMany({ orderBy: { createdAt: "desc" } });
    res.json(roomTypes.map((r) => ({
        ...r,
        amenities: JSON.parse(r.amenities),
        images: JSON.parse(r.images),
    })));
});
const roomTypeSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    description: zod_1.z.string().default(""),
    basePrice: zod_1.z.coerce.number().min(0),
    maxAdults: zod_1.z.coerce.number().min(1).default(2),
    maxChildren: zod_1.z.coerce.number().min(0).default(0),
    bedType: zod_1.z.string().default(""),
    totalRooms: zod_1.z.coerce.number().min(1).default(1),
    amenities: zod_1.z.array(zod_1.z.string()).default([]),
    images: zod_1.z.array(zod_1.z.string()).default([]),
    active: zod_1.z.boolean().default(true),
});
exports.adminRouter.post("/room-types", async (req, res) => {
    const parsed = roomTypeSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid room type", details: parsed.error.flatten() });
    const data = parsed.data;
    const roomType = await prisma_1.prisma.roomType.create({
        data: {
            ...data,
            amenities: JSON.stringify(data.amenities),
            images: JSON.stringify(data.images),
        },
    });
    res.status(201).json(roomType);
});
exports.adminRouter.put("/room-types/:id", async (req, res) => {
    const parsed = roomTypeSchema.partial().safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid room type", details: parsed.error.flatten() });
    const data = parsed.data;
    try {
        const roomType = await prisma_1.prisma.roomType.update({
            where: { id: req.params.id },
            data: {
                ...data,
                amenities: data.amenities !== undefined ? JSON.stringify(data.amenities) : undefined,
                images: data.images !== undefined ? JSON.stringify(data.images) : undefined,
            },
        });
        res.json(roomType);
    }
    catch {
        res.status(404).json({ error: "Room type not found" });
    }
});
exports.adminRouter.delete("/room-types/:id", async (req, res) => {
    try {
        await prisma_1.prisma.roomType.delete({ where: { id: req.params.id } });
        res.json({ success: true });
    }
    catch {
        res.status(404).json({ error: "Room type not found" });
    }
});
// ---- Booking management ----
exports.adminRouter.get("/bookings", async (req, res) => {
    const { status, search } = req.query;
    const bookings = await prisma_1.prisma.booking.findMany({
        where: {
            status: status ? status : undefined,
            OR: search
                ? [
                    { guestName: { contains: search } },
                    { guestEmail: { contains: search } },
                    { bookingCode: { contains: search } },
                ]
                : undefined,
        },
        include: { roomType: true },
        orderBy: { createdAt: "desc" },
    });
    res.json(bookings);
});
exports.adminRouter.get("/bookings/:id", async (req, res) => {
    const booking = await prisma_1.prisma.booking.findUnique({
        where: { id: req.params.id },
        include: { roomType: true },
    });
    if (!booking)
        return res.status(404).json({ error: "Booking not found" });
    res.json(booking);
});
const manualBookingSchema = zod_1.z.object({
    roomTypeId: zod_1.z.string(),
    checkIn: zod_1.z.string(),
    checkOut: zod_1.z.string(),
    adults: zod_1.z.coerce.number().min(1),
    children: zod_1.z.coerce.number().min(0).default(0),
    roomsBooked: zod_1.z.coerce.number().min(1).default(1),
    guestName: zod_1.z.string().min(1),
    guestEmail: zod_1.z.string().email(),
    guestPhone: zod_1.z.string().min(3),
    specialRequests: zod_1.z.string().optional().default(""),
});
exports.adminRouter.post("/bookings", async (req, res) => {
    const parsed = manualBookingSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid booking data", details: parsed.error.flatten() });
    const data = parsed.data;
    const checkInDate = new Date(data.checkIn);
    const checkOutDate = new Date(data.checkOut);
    if (checkInDate >= checkOutDate) {
        return res.status(400).json({ error: "checkOut must be after checkIn" });
    }
    const roomType = await prisma_1.prisma.roomType.findUnique({ where: { id: data.roomTypeId } });
    if (!roomType)
        return res.status(404).json({ error: "Room type not found" });
    const nights = Math.round((checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24));
    const totalPrice = Math.round(roomType.basePrice * nights * data.roomsBooked * 100) / 100;
    const booking = await prisma_1.prisma.$transaction(async (tx) => {
        const available = await (0, availability_1.getAvailableCount)(data.roomTypeId, checkInDate, checkOutDate, undefined, tx);
        if (available < data.roomsBooked)
            return null;
        return tx.booking.create({
            data: {
                bookingCode: (0, tokens_1.generateBookingCode)(),
                manageToken: (0, tokens_1.generateManageToken)(),
                roomTypeId: data.roomTypeId,
                checkIn: checkInDate,
                checkOut: checkOutDate,
                roomsBooked: data.roomsBooked,
                adults: data.adults,
                children: data.children,
                guestName: data.guestName,
                guestEmail: data.guestEmail,
                guestPhone: data.guestPhone,
                specialRequests: data.specialRequests,
                totalPrice,
            },
        });
    });
    if (!booking) {
        return res.status(409).json({ error: "Not enough rooms available for the selected dates" });
    }
    res.status(201).json(booking);
});
exports.adminRouter.post("/bookings/:id/cancel", async (req, res) => {
    try {
        const booking = await prisma_1.prisma.booking.update({
            where: { id: req.params.id },
            data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        res.json(booking);
    }
    catch {
        res.status(404).json({ error: "Booking not found" });
    }
});
exports.adminRouter.post("/bookings/:id/complete", async (req, res) => {
    try {
        const booking = await prisma_1.prisma.booking.update({
            where: { id: req.params.id },
            data: { status: "COMPLETED" },
        });
        res.json(booking);
    }
    catch {
        res.status(404).json({ error: "Booking not found" });
    }
});
// ---- Hotel info management ----
const hotelInfoSchema = zod_1.z.object({
    name: zod_1.z.string().min(1),
    description: zod_1.z.string().default(""),
    address: zod_1.z.string().default(""),
    phone: zod_1.z.string().default(""),
    email: zod_1.z.string().default(""),
    checkInTime: zod_1.z.string().default("14:00"),
    checkOutTime: zod_1.z.string().default("11:00"),
    amenities: zod_1.z.array(zod_1.z.string()).default([]),
    policies: zod_1.z.array(zod_1.z.string()).default([]),
    images: zod_1.z.array(zod_1.z.string()).default([]),
});
exports.adminRouter.put("/hotel", async (req, res) => {
    const parsed = hotelInfoSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid hotel info", details: parsed.error.flatten() });
    const data = parsed.data;
    const info = await prisma_1.prisma.hotelInfo.upsert({
        where: { id: 1 },
        create: {
            id: 1,
            ...data,
            amenities: JSON.stringify(data.amenities),
            policies: JSON.stringify(data.policies),
            images: JSON.stringify(data.images),
        },
        update: {
            ...data,
            amenities: JSON.stringify(data.amenities),
            policies: JSON.stringify(data.policies),
            images: JSON.stringify(data.images),
        },
    });
    res.json(info);
});
