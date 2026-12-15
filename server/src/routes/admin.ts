import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../prisma";
import { requireAdmin } from "../middleware/auth";
import { getAvailableCount } from "../utils/availability";
import { generateBookingCode, generateManageToken } from "../utils/tokens";

export const adminRouter = Router();

// ---- Auth ----
const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

adminRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid credentials" });
  const { username, password } = parsed.data;
  const admin = await prisma.admin.findUnique({ where: { username } });
  if (!admin) return res.status(401).json({ error: "Invalid username or password" });
  const valid = await bcrypt.compare(password, admin.passwordHash);
  if (!valid) return res.status(401).json({ error: "Invalid username or password" });
  req.session.adminId = admin.id;
  res.json({ id: admin.id, username: admin.username });
});

adminRouter.post("/logout", (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

adminRouter.get("/me", requireAdmin, async (req, res) => {
  const admin = await prisma.admin.findUnique({ where: { id: req.session.adminId } });
  if (!admin) return res.status(401).json({ error: "Not authenticated" });
  res.json({ id: admin.id, username: admin.username });
});

// everything below requires an authenticated admin
adminRouter.use(requireAdmin);

// ---- Dashboard ----
adminRouter.get("/dashboard", async (_req, res) => {
  const now = new Date();
  const startOfToday = new Date(now.toDateString());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
  const [checkInsToday, checkOutsToday, upcomingBookings, totalRoomTypes, activeBookings] = await Promise.all([
    prisma.booking.count({ where: { status: "CONFIRMED", checkIn: { gte: startOfToday, lt: endOfToday } } }),
    prisma.booking.count({ where: { status: "CONFIRMED", checkOut: { gte: startOfToday, lt: endOfToday } } }),
    prisma.booking.count({ where: { status: "CONFIRMED", checkIn: { gte: startOfToday } } }),
    prisma.roomType.count({ where: { active: true } }),
    prisma.booking.findMany({ where: { status: "CONFIRMED" } }),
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
adminRouter.get("/room-types", async (_req, res) => {
  const roomTypes = await prisma.roomType.findMany({ orderBy: { createdAt: "desc" } });
  res.json(
    roomTypes.map((r) => ({
      ...r,
      amenities: JSON.parse(r.amenities),
      images: JSON.parse(r.images),
    }))
  );
});

const roomTypeSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  basePrice: z.coerce.number().min(0),
  maxAdults: z.coerce.number().min(1).default(2),
  maxChildren: z.coerce.number().min(0).default(0),
  bedType: z.string().default(""),
  totalRooms: z.coerce.number().min(1).default(1),
  amenities: z.array(z.string()).default([]),
  images: z.array(z.string()).default([]),
  active: z.boolean().default(true),
});

adminRouter.post("/room-types", async (req, res) => {
  const parsed = roomTypeSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Invalid room type", details: parsed.error.flatten() });
  const data = parsed.data;
  const roomType = await prisma.roomType.create({
    data: {
      ...data,
      amenities: JSON.stringify(data.amenities),
      images: JSON.stringify(data.images),
    },
  });
  res.status(201).json(roomType);
});

adminRouter.put("/room-types/:id", async (req, res) => {
  const parsed = roomTypeSchema.partial().safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Invalid room type", details: parsed.error.flatten() });
  const data = parsed.data;
  try {
    const roomType = await prisma.roomType.update({
      where: { id: req.params.id },
      data: {
        ...data,
        amenities: data.amenities !== undefined ? JSON.stringify(data.amenities) : undefined,
        images: data.images !== undefined ? JSON.stringify(data.images) : undefined,
      },
    });
    res.json(roomType);
  } catch {
    res.status(404).json({ error: "Room type not found" });
  }
});

adminRouter.delete("/room-types/:id", async (req, res) => {
  try {
    await prisma.roomType.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch {
    res.status(404).json({ error: "Room type not found" });
  }
});

// ---- Booking management ----
adminRouter.get("/bookings", async (req, res) => {
  const { status, search } = req.query as { status?: string; search?: string };
  const bookings = await prisma.booking.findMany({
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

adminRouter.get("/bookings/:id", async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { roomType: true },
  });
  if (!booking) return res.status(404).json({ error: "Booking not found" });
  res.json(booking);
});

const manualBookingSchema = z.object({
  roomTypeId: z.string(),
  checkIn: z.string(),
  checkOut: z.string(),
  adults: z.coerce.number().min(1),
  children: z.coerce.number().min(0).default(0),
  roomsBooked: z.coerce.number().min(1).default(1),
  guestName: z.string().min(1),
  guestEmail: z.string().email(),
  guestPhone: z.string().min(3),
  specialRequests: z.string().optional().default(""),
});

adminRouter.post("/bookings", async (req, res) => {
  const parsed = manualBookingSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Invalid booking data", details: parsed.error.flatten() });
  const data = parsed.data;
  const checkInDate = new Date(data.checkIn);
  const checkOutDate = new Date(data.checkOut);
  if (checkInDate >= checkOutDate) {
    return res.status(400).json({ error: "checkOut must be after checkIn" });
  }
  const roomType = await prisma.roomType.findUnique({ where: { id: data.roomTypeId } });
  if (!roomType) return res.status(404).json({ error: "Room type not found" });
  const nights = Math.round((checkOutDate.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24));
  const totalPrice = Math.round(roomType.basePrice * nights * data.roomsBooked * 100) / 100;

  const booking = await prisma.$transaction(async (tx) => {
    const available = await getAvailableCount(data.roomTypeId, checkInDate, checkOutDate, undefined, tx);
    if (available < data.roomsBooked) return null;
    return tx.booking.create({
      data: {
        bookingCode: generateBookingCode(),
        manageToken: generateManageToken(),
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

adminRouter.post("/bookings/:id/cancel", async (req, res) => {
  try {
    const booking = await prisma.booking.update({
      where: { id: req.params.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    res.json(booking);
  } catch {
    res.status(404).json({ error: "Booking not found" });
  }
});

adminRouter.post("/bookings/:id/complete", async (req, res) => {
  try {
    const booking = await prisma.booking.update({
      where: { id: req.params.id },
      data: { status: "COMPLETED" },
    });
    res.json(booking);
  } catch {
    res.status(404).json({ error: "Booking not found" });
  }
});

// ---- Hotel info management ----
const hotelInfoSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  address: z.string().default(""),
  phone: z.string().default(""),
  email: z.string().default(""),
  checkInTime: z.string().default("14:00"),
  checkOutTime: z.string().default("11:00"),
  amenities: z.array(z.string()).default([]),
  policies: z.array(z.string()).default([]),
  images: z.array(z.string()).default([]),
});

adminRouter.put("/hotel", async (req, res) => {
  const parsed = hotelInfoSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Invalid hotel info", details: parsed.error.flatten() });
  const data = parsed.data;
  const values = {
    ...data,
    amenities: JSON.stringify(data.amenities),
    policies: JSON.stringify(data.policies),
    images: JSON.stringify(data.images),
  };
  const info = await prisma.hotelInfo.upsert({
    where: { id: 1 },
    create: { id: 1, ...values },
    update: values,
  });
  res.json(info);
});
