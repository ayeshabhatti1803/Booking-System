/*
  Warnings:

  - You are about to drop the column `updatedAt` on the `Booking` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `HotelInfo` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `RoomType` table. All the data in the column will be lost.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Booking" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bookingCode" TEXT NOT NULL,
    "manageToken" TEXT NOT NULL,
    "roomTypeId" TEXT NOT NULL,
    "checkIn" DATETIME NOT NULL,
    "checkOut" DATETIME NOT NULL,
    "roomsBooked" INTEGER NOT NULL DEFAULT 1,
    "adults" INTEGER NOT NULL,
    "children" INTEGER NOT NULL DEFAULT 0,
    "guestName" TEXT NOT NULL,
    "guestEmail" TEXT NOT NULL,
    "guestPhone" TEXT NOT NULL,
    "specialRequests" TEXT NOT NULL DEFAULT '',
    "totalPrice" REAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CONFIRMED',
    "cancelledAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Booking_roomTypeId_fkey" FOREIGN KEY ("roomTypeId") REFERENCES "RoomType" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Booking" ("adults", "bookingCode", "cancelledAt", "checkIn", "checkOut", "children", "createdAt", "guestEmail", "guestName", "guestPhone", "id", "manageToken", "roomTypeId", "roomsBooked", "specialRequests", "status", "totalPrice") SELECT "adults", "bookingCode", "cancelledAt", "checkIn", "checkOut", "children", "createdAt", "guestEmail", "guestName", "guestPhone", "id", "manageToken", "roomTypeId", "roomsBooked", "specialRequests", "status", "totalPrice" FROM "Booking";
DROP TABLE "Booking";
ALTER TABLE "new_Booking" RENAME TO "Booking";
CREATE UNIQUE INDEX "Booking_bookingCode_key" ON "Booking"("bookingCode");
CREATE TABLE "new_HotelInfo" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "checkInTime" TEXT NOT NULL DEFAULT '14:00',
    "checkOutTime" TEXT NOT NULL DEFAULT '11:00',
    "amenities" TEXT NOT NULL DEFAULT '[]',
    "policies" TEXT NOT NULL DEFAULT '[]',
    "images" TEXT NOT NULL DEFAULT '[]'
);
INSERT INTO "new_HotelInfo" ("address", "amenities", "checkInTime", "checkOutTime", "description", "email", "id", "images", "name", "phone", "policies") SELECT "address", "amenities", "checkInTime", "checkOutTime", "description", "email", "id", "images", "name", "phone", "policies" FROM "HotelInfo";
DROP TABLE "HotelInfo";
ALTER TABLE "new_HotelInfo" RENAME TO "HotelInfo";
CREATE TABLE "new_RoomType" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "basePrice" REAL NOT NULL,
    "maxAdults" INTEGER NOT NULL DEFAULT 2,
    "maxChildren" INTEGER NOT NULL DEFAULT 0,
    "bedType" TEXT NOT NULL DEFAULT '',
    "totalRooms" INTEGER NOT NULL DEFAULT 1,
    "amenities" TEXT NOT NULL DEFAULT '[]',
    "images" TEXT NOT NULL DEFAULT '[]',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_RoomType" ("active", "amenities", "basePrice", "bedType", "createdAt", "description", "id", "images", "maxAdults", "maxChildren", "name", "totalRooms") SELECT "active", "amenities", "basePrice", "bedType", "createdAt", "description", "id", "images", "maxAdults", "maxChildren", "name", "totalRooms" FROM "RoomType";
DROP TABLE "RoomType";
ALTER TABLE "new_RoomType" RENAME TO "RoomType";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
