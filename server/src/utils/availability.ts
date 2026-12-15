import { Prisma } from "@prisma/client";
import { prisma } from "../prisma";

// Two date ranges [aStart, aEnd) and [bStart, bEnd) overlap if aStart < bEnd && bStart < aEnd.
export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Returns the number of rooms of the given room type still available
 * for the requested date range (excluding cancelled bookings).
 */
export async function getAvailableCount(
  roomTypeId: string,
  checkIn: Date,
  checkOut: Date,
  excludeBookingId?: string,
  db: Prisma.TransactionClient = prisma
) {
  const roomType = await db.roomType.findUnique({ where: { id: roomTypeId } });
  if (!roomType) return 0;

  const overlapping = await db.booking.findMany({
    where: {
      roomTypeId,
      status: "CONFIRMED",
      id: excludeBookingId ? { not: excludeBookingId } : undefined,
      checkIn: { lt: checkOut },
      checkOut: { gt: checkIn },
    },
  });
  const roomsTaken = overlapping.reduce((sum, b) => sum + b.roomsBooked, 0);
  return roomType.totalRooms - roomsTaken;
}
