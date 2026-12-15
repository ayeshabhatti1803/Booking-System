"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const prisma_1 = require("./prisma");
async function main() {
    const passwordHash = await bcryptjs_1.default.hash("admin123", 10);
    await prisma_1.prisma.admin.upsert({
        where: { username: "admin" },
        create: { username: "admin", passwordHash },
        update: {},
    });
    await prisma_1.prisma.hotelInfo.upsert({
        where: { id: 1 },
        create: {
            id: 1,
            name: "The Grandview Hotel",
            description: "A comfortable hotel in the heart of the city, offering modern rooms and warm hospitality.",
            address: "123 Main Street, Metropolis",
            phone: "+1 555-123-4567",
            email: "info@grandviewhotel.example",
            checkInTime: "14:00",
            checkOutTime: "11:00",
            amenities: JSON.stringify([
                "Free Wi-Fi",
                "Swimming Pool",
                "Free Parking",
                "Restaurant",
                "Gym",
                "24/7 Front Desk",
            ]),
            policies: JSON.stringify([
                "Check-in from 2:00 PM, check-out by 11:00 AM",
                "Free cancellation up to 24 hours before check-in",
                "No smoking in rooms",
                "Pets are not allowed",
            ]),
            images: JSON.stringify([]),
        },
        update: {},
    });
    const existing = await prisma_1.prisma.roomType.count();
    if (existing === 0) {
        await prisma_1.prisma.roomType.createMany({
            data: [
                {
                    name: "Standard Single Room",
                    description: "A cozy room perfect for solo travelers.",
                    basePrice: 59,
                    maxAdults: 1,
                    maxChildren: 0,
                    bedType: "1 Single Bed",
                    totalRooms: 5,
                    amenities: JSON.stringify(["Wi-Fi", "TV", "Air Conditioning"]),
                    images: JSON.stringify([]),
                },
                {
                    name: "Deluxe Double Room",
                    description: "Spacious room with a queen bed, ideal for couples.",
                    basePrice: 89,
                    maxAdults: 2,
                    maxChildren: 1,
                    bedType: "1 Queen Bed",
                    totalRooms: 8,
                    amenities: JSON.stringify(["Wi-Fi", "TV", "Minibar", "Air Conditioning", "City View"]),
                    images: JSON.stringify([]),
                },
                {
                    name: "Family Suite",
                    description: "A large suite with separate living area, great for families.",
                    basePrice: 149,
                    maxAdults: 3,
                    maxChildren: 2,
                    bedType: "1 King Bed + Sofa Bed",
                    totalRooms: 4,
                    amenities: JSON.stringify(["Wi-Fi", "TV", "Minibar", "Air Conditioning", "Balcony"]),
                    images: JSON.stringify([]),
                },
            ],
        });
    }
    console.log("Seed complete. Admin login -> username: admin, password: admin123");
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(() => prisma_1.prisma.$disconnect());
