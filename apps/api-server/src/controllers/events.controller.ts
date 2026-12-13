import { Request, Response } from "express";
import prisma from "@repo/db";
import * as z from "zod";
import { Prisma } from "@prisma/client";

function errorText(error: z.ZodError) {
  return error.issues.map((issue) => issue.message).join(", ");
}

function publicEvent(event: {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  date: Date;
  price: number;
  seatsAvailable: number;
}) {
  return {
    id: event.id,
    code: event.code,
    name: event.name,
    venue: event.venue,
    category: event.category,
    date: event.date,
    price: event.price,
    seatsAvailable: event.seatsAvailable,
  };
}

const addEvent = async (req: Request, res: Response) => {
  try {
    const adminId = req.user?.userId;
    if (!adminId) {
      return res.status(403).json({ message: "User is not authenticated" });
    }

    const schema = z.object({
      code: z.string().trim().min(1),
      name: z.string().trim().min(1),
      venue: z.string().trim().min(1),
      category: z.string().trim().min(1),
      date: z.coerce.date(),
      price: z.coerce.number().int().nonnegative(),
      seats: z.coerce.number().int().positive(),
    });

    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: errorText(result.error) });
    }

    try {
      const { seats, ...eventData } = result.data;
      const event = await prisma.event.create({
        data: {
          ...eventData,
          seatsAvailable: seats,
          adminId,
        },
      });

      return res.status(201).json(publicEvent(event));
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return res.status(409).json({ message: "Event code already exists" });
      }
      throw error;
    }
  } catch (error) {
    console.error("addEvent", error);
    return res.status(500).json({ message: "Unable to create event" });
  }
};

const upcomingEvents = async (req: Request, res: Response) => {
  try {
    const events = await prisma.event.findMany({
      where: { date: { gt: new Date() } },
      orderBy: { date: "asc" },
    });

    return res.status(200).json(events.map(publicEvent));
  } catch (error) {
    console.error("upcomingEvents", error);
    return res.status(500).json({ message: "Unable to retrieve events" });
  }
};

const allEvents = async (req: Request, res: Response) => {
  try {
    const events = await prisma.event.findMany({
      orderBy: { date: "asc" },
    });

    return res.status(200).json(events.map(publicEvent));
  } catch (error) {
    console.error("allEvents", error);
    return res.status(500).json({ message: "Unable to retrieve events" });
  }
};

const getEventById = async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ message: "Event id is required" });
    }

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    return res.status(200).json(publicEvent(event));
  } catch (error) {
    console.error("getEventById", error);
    return res.status(500).json({ message: "Unable to retrieve event" });
  }
};

const searchEvent = async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().trim().optional(),
      venue: z.string().trim().optional(),
      category: z.string().trim().optional(),
      from: z.coerce.date().optional(),
      to: z.coerce.date().optional(),
      minPrice: z.coerce.number().int().nonnegative().optional(),
      maxPrice: z.coerce.number().int().nonnegative().optional(),
    });

    const result = schema.safeParse(req.query);
    if (!result.success) {
      return res.status(400).json({ message: errorText(result.error) });
    }

    const { name, venue, category, from, to, minPrice, maxPrice } = result.data;

    const events = await prisma.event.findMany({
      where: {
        name: name ? { contains: name, mode: "insensitive" } : undefined,
        venue: venue ? { contains: venue, mode: "insensitive" } : undefined,
        category: category
          ? { contains: category, mode: "insensitive" }
          : undefined,
        date:
          from || to
            ? { gte: from, lte: to }
            : undefined,
        price:
          minPrice !== undefined || maxPrice !== undefined
            ? { gte: minPrice, lte: maxPrice }
            : undefined,
      },
      orderBy: { date: "asc" },
    });

    return res.status(200).json(events.map(publicEvent));
  } catch (error) {
    console.error("searchEvent", error);
    return res.status(500).json({ message: "Unable to search events" });
  }
};

const updateEvent = async (req: Request, res: Response) => {
  try {
    const schema = z.object({
      code: z.string().trim().min(1).optional(),
      name: z.string().trim().min(1).optional(),
      venue: z.string().trim().min(1).optional(),
      category: z.string().trim().min(1).optional(),
      date: z.coerce.date().optional(),
      price: z.coerce.number().int().nonnegative().optional(),
      seats: z.coerce.number().int().positive().optional(),
    });

    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ message: errorText(result.error) });
    }

    const { seats, ...changes } = result.data;
    const data = {
      ...changes,
      ...(seats !== undefined ? { seatsAvailable: seats } : {}),
    };

    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      if (!id) {
        return res.status(400).json({ message: "Event id is required" });
      }

      const event = await prisma.event.update({
        where: { id },
        data,
      });

      return res.status(200).json(publicEvent(event));
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2025") {
          return res.status(404).json({ message: "Event not found" });
        }
        if (error.code === "P2002") {
          return res.status(409).json({ message: "Event code already exists" });
        }
      }
      throw error;
    }
  } catch (error) {
    console.error("updateEvent", error);
    return res.status(500).json({ message: "Unable to update event" });
  }
};

const deleteEvent = async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ message: "Event id is required" });
    }

    await prisma.event.delete({ where: { id } });
    return res.status(204).send();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return res.status(404).json({ message: "Event not found" });
      }
      if (error.code === "P2003") {
        return res.status(409).json({
          message: "Cannot delete an event with existing bookings",
        });
      }
    }
    console.error("deleteEvent", error);
    return res.status(500).json({ message: "Unable to delete event" });
  }
};

const addSeats = async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ message: "Event id is required" });
    }

    const result = z
      .object({ seats: z.coerce.number().int().positive() })
      .safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({ message: errorText(result.error) });
    }

    const event = await prisma.event.findUnique({
      where: { id },
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    const updated = await prisma.event.update({
      where: { id },
      data: { seatsAvailable: { increment: result.data.seats } },
    });

    return res.status(200).json(publicEvent(updated));
  } catch (error) {
    console.error("addSeats", error);
    return res.status(500).json({ message: "Unable to add seats" });
  }
};

const bookSeat = async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const userId = req.user?.userId;

    if (!id) {
      return res.status(400).json({ message: "Event id is required" });
    }
    if (!userId) {
      return res.status(401).json({ message: "User is not authenticated" });
    }
    if (req.user?.role === "ADMIN") {
      return res.status(403).json({ message: "Admins cannot book event tickets" });
    }

    const result = z
      .object({ tickets: z.coerce.number().int().positive() })
      .safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({ message: errorText(result.error) });
    }

    const tickets = result.data.tickets;

    const booking = await prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id } });

      if (!event) {
        throw Object.assign(new Error("Event not found"), { status: 404 });
      }
      if (event.date <= new Date()) {
        throw Object.assign(new Error("Event has already started"), { status: 400 });
      }
      if (tickets > event.seatsAvailable) {
        throw Object.assign(new Error("Not enough seats available"), { status: 400 });
      }

      const updated = await tx.event.updateMany({
        where: { id, seatsAvailable: { gte: tickets } },
        data: { seatsAvailable: { decrement: tickets } },
      });

      if (updated.count === 0) {
        throw Object.assign(new Error("Not enough seats available"), { status: 400 });
      }

      return tx.booking.create({
        data: {
          eventId: id,
          userId,
          tickets,
          totalPrice: event.price * tickets,
          status: "confirmed",
        },
      });
    });

    return res.status(201).json(booking);
  } catch (error) {
    if (
      error instanceof Object &&
      "status" in error
    ) {
      const statusError = error as Error & { status: number };
      return res.status(statusError.status).json({ message: statusError.message });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return res.status(404).json({ message: "Event not found" });
      }
    }
    if (error instanceof Error) {
      console.log("bookSeat ", error.message);
      return res.status(500).json({ error: error.message });
    }
    return res.status(500).json({ error: "Unable to book ticket" });
  }
};

export {
  addEvent,
  allEvents,
  upcomingEvents,
  searchEvent,
  getEventById,
  updateEvent,
  deleteEvent,
  addSeats,
  bookSeat
};