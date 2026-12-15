"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.publicRouter = void 0;
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../prisma");
const availability_1 = require("../utils/availability");
const tokens_1 = require("../utils/tokens");
exports.publicRouter = (0, express_1.Router)();
// ---- Hotel info ----
exports.publicRouter.get("/hotel", async (_req, res) => {
    const info = await prisma_1.prisma.hotelInfo.findUnique({ where: { id: 1 } });
    if (!info)
        return res.status(404).json({ error: "Hotel info not set up yet" });
    res.json({
        ...info,
        amenities: JSON.parse(info.amenities),
        policies: JSON.parse(info.policies),
        images: JSON.parse(info.images),
    });
});
// ---- Room types ----
exports.publicRouter.get("/room-types", async (_req, res) => {
    const roomTypes = await prisma_1.prisma.roomType.findMany({ where: { active: true } });
    res.json(roomTypes.map((r) => ({
        ...r,
        amenities: JSON.parse(r.amenities),
        images: JSON.parse(r.images),
    })));
});
exports.publicRouter.get("/room-types/:id", async (req, res) => {
    const roomType = await prisma_1.prisma.roomType.findUnique({
        where: { id: req.params.id },
    });
    if (!roomType || !roomType.active)
        return res.status(404).json({ error: "Room type not found" });
    res.json({
        ...roomType,
        amenities: JSON.parse(roomType.amenities),
        images: JSON.parse(roomType.images),
    });
});
// ---- Availability search ----
const availabilityQuerySchema = zod_1.z.object({
    checkIn: zod_1.z.string(),
    checkOut: zod_1.z.string(),
    adults: zod_1.z.coerce.number().min(1).default(1),
    children: zod_1.z.coerce.number().min(0).default(0),
});
exports.publicRouter.get("/availability", async (req, res) => {
    const parsed = availabilityQuerySchema.safeParse(req.query);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid query", details: parsed.error.flatten() });
    const { checkIn, checkOut, adults, children } = parsed.data;
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);
    if (Number.isNaN(checkInDate.getTime()) || Number.isNaN(checkOutDate.getTime())) {
        return res.status(400).json({ error: "Invalid dates" });
    }
    if (checkInDate >= checkOutDate) {
        return res.status(400).json({ error: "checkOut must be after checkIn" });
    }
    if (checkInDate < new Date(new Date().toDateString())) {
        return res.status(400).json({ error: "checkIn cannot be in the past" });
    }
    const roomTypes = await prisma_1.prisma.roomType.findMany({ where: { active: true } });
    const results = [];
    for (const rt of roomTypes) {
        if (rt.maxAdults < adults || rt.maxChildren < children)
            continue;
        const available = await (0, availability_1.getAvailableCount)(rt.id, checkInDate, checkOutDate);
        if (available > 0) {
            const nights = Math.round((checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24));
            results.push({
                ...rt,
                amenities: JSON.parse(rt.amenities),
                images: JSON.parse(rt.images),
                availableRooms: available,
                nights,
                totalPrice: Math.round(rt.basePrice * nights * 100) / 100,
            });
        }
    }
    res.json(results);
});
// ---- Create booking ----
const createBookingSchema = zod_1.z.object({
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
exports.publicRouter.post("/bookings", async (req, res) => {
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ error: "Invalid booking data", details: parsed.error.flatten() });
    const data = parsed.data;
    const checkInDate = new Date(data.checkIn);
    const checkOutDate = new Date(data.checkOut);
    if (checkInDate >= checkOutDate) {
        return res.status(400).json({ error: "checkOut must be after checkIn" });
    }
    const roomType = await prisma_1.prisma.roomType.findUnique({ where: { id: data.roomTypeId } });
    if (!roomType || !roomType.active) {
        return res.status(404).json({ error: "Room type not found" });
    }
    if (roomType.maxAdults < data.adults || roomType.maxChildren < data.children) {
        return res.status(400).json({ error: "Room type does not support that many guests" });
    }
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
    res.status(201).json({
        bookingCode: booking.bookingCode,
        manageToken: booking.manageToken,
        manageUrl: `/manage-booking/${booking.bookingCode}/${booking.manageToken}`,
        totalPrice: booking.totalPrice,
    });
});
// ---- View / cancel booking via booking code + secret token ----
exports.publicRouter.get("/bookings/:code/:token", async (req, res) => {
    const booking = await prisma_1.prisma.booking.findUnique({
        where: { bookingCode: req.params.code },
        include: { roomType: true },
    });
    if (!booking || booking.manageToken !== req.params.token) {
        return res.status(404).json({ error: "Booking not found" });
    }
    res.json({
        ...booking,
        roomType: {
            ...booking.roomType,
            amenities: JSON.parse(booking.roomType.amenities),
            images: JSON.parse(booking.roomType.images),
        },
    });
});
exports.publicRouter.post("/bookings/:code/:token/cancel", async (req, res) => {
    const booking = await prisma_1.prisma.booking.findUnique({
        where: { bookingCode: req.params.code },
    });
    if (!booking || booking.manageToken !== req.params.token) {
        return res.status(404).json({ error: "Booking not found" });
    }
    if (booking.status === "CANCELLED") {
        return res.status(400).json({ error: "Booking is already cancelled" });
    }
    if (booking.checkIn <= new Date()) {
        return res.status(400).json({ error: "This booking can no longer be cancelled" });
    }
    const updated = await prisma_1.prisma.booking.update({
        where: { id: booking.id },
        data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    res.json({ success: true, booking: updated });
});
