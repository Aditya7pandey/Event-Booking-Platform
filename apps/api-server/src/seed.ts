import dotenv from "dotenv";
import bcrypt from "bcrypt";
import prisma from "@repo/db";

dotenv.config();

function daysFromNow(days: number, hour = 19): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 0, 0, 0);
  return date;
}

async function seed() {
  const adminPasswordHash = await bcrypt.hash("admin123", 10);
  const userPasswordHash = await bcrypt.hash("user123", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@evently.dev" },
    update: {
      name: "Evently Admin",
      password: adminPasswordHash,
      role: "ADMIN",
    },
    create: {
      name: "Evently Admin",
      email: "admin@evently.dev",
      password: adminPasswordHash,
      role: "ADMIN",
    },
  });

  const member = await prisma.user.upsert({
    where: { email: "ada@evently.dev" },
    update: {
      name: "Ada Lovelace",
      password: userPasswordHash,
      role: "USER",
    },
    create: {
      name: "Ada Lovelace",
      email: "ada@evently.dev",
      password: userPasswordHash,
      role: "USER",
    },
  });

  const seedEvents = [
    {
      code: "EVT-101",
      name: "Global AI & Big Data Expo 2026",
      venue: "Moscone Center, San Francisco",
      category: "tech",
      date: daysFromNow(5, 10),
      price: 185,
      seatsAvailable: 42,
    },
    {
      code: "EVT-102",
      name: "Central Park Acoustic & Synth Night",
      venue: "Central Park Great Lawn, New York",
      category: "concert",
      date: daysFromNow(8, 18),
      price: 95,
      seatsAvailable: 28,
    },
    {
      code: "EVT-103",
      name: "Product Management & UX Festival",
      venue: "Southbank Centre, London",
      category: "business",
      date: daysFromNow(12, 11),
      price: 120,
      seatsAvailable: 64,
    },
    {
      code: "EVT-104",
      name: "Full Stack Developer Bootcamp",
      venue: "Austin Convention Hall, TX",
      category: "tech",
      date: daysFromNow(15, 13),
      price: 150,
      seatsAvailable: 0,
    },
    {
      code: "EVT-105",
      name: "Winter Botanical & Art Fair",
      venue: "Tate Modern Turbine Hall, London",
      category: "art",
      date: daysFromNow(19, 11),
      price: 45,
      seatsAvailable: 35,
    },
    {
      code: "EVT-106",
      name: "Founders FinTech & Systems Summit",
      venue: "One Canada Square, London",
      category: "business",
      date: daysFromNow(24, 9),
      price: 240,
      seatsAvailable: 16,
    },
    {
      code: "EVT-107",
      name: "Midnight Jazz & Vinyl Listening Room",
      venue: "Blue Note Club, Greenwich Village",
      category: "concert",
      date: daysFromNow(27, 21),
      price: 75,
      seatsAvailable: 22,
    },
    {
      code: "EVT-108",
      name: "Grand Slam Indoor Tennis Invitational",
      venue: "Barclays Center, Brooklyn",
      category: "sport",
      date: daysFromNow(32, 17),
      price: 130,
      seatsAvailable: 88,
    },
  ];

  const createdEvents = [];
  for (const ev of seedEvents) {
    const upserted = await prisma.event.upsert({
      where: { code: ev.code },
      update: {
        name: ev.name,
        venue: ev.venue,
        category: ev.category,
        date: ev.date,
        price: ev.price,
        seatsAvailable: ev.seatsAvailable,
        adminId: admin.id,
      },
      create: {
        ...ev,
        adminId: admin.id,
      },
    });
    createdEvents.push(upserted);
  }

  const existingBookings = await prisma.booking.count({
    where: { userId: member.id },
  });

  const [expoEvent, concertEvent, , , artEvent] = createdEvents;

  if (existingBookings === 0 && expoEvent && concertEvent && artEvent) {
    await prisma.booking.createMany({
      data: [
        {
          userId: member.id,
          eventId: concertEvent.id,
          tickets: 2,
          totalPrice: concertEvent.price * 2,
          status: "confirmed",
        },
        {
          userId: member.id,
          eventId: expoEvent.id,
          tickets: 1,
          totalPrice: expoEvent.price,
          status: "confirmed",
        },
        {
          userId: member.id,
          eventId: artEvent.id,
          tickets: 3,
          totalPrice: artEvent.price * 3,
          status: "cancelled",
        },
      ],
    });
  }

  console.log(
    `Seeded admin (${admin.email} / admin123), member (${member.email} / user123), and ${createdEvents.length} events.`,
  );
}

seed()
  .catch((error) => {
    console.error("Failed to seed database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
