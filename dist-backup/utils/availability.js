"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rangesOverlap = rangesOverlap;
exports.getAvailableCount = getAvailableCount;
const prisma_1 = require("../prisma");
// Two date ranges [aStart, aEnd) and [bStart, bEnd) overlap if aStart < bEnd && bStart < aEnd.
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
}
/**
 * Returns the number of rooms of the given room type still available
 * for the requested date range (excluding cancelled bookings).
 */
async function getAvailableCount(roomTypeId, checkIn, checkOut, excludeBookingId, db = prisma_1.prisma) {
    const roomType = await db.roomType.findUnique({
        where: { id: roomTypeId },
    });
    if (!roomType)
        return 0;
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
