import prisma from "@repo/db";
import { Request, Response } from "express";

const myBookings = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.userId;
        if (!userId) {
            return res.status(401).json({ message: "User is not authenticated" });
        }
        if (req.user?.role === "ADMIN") {
            return res.status(403).json({ message: "Admins do not have personal bookings" });
        }

        const bookings = await prisma.booking.findMany({
            where: { userId },
            include: { event: true },
            orderBy: { bookedAt: "desc" },
        });

        return res.status(200).json(bookings);
    } catch (error) {
        if (error instanceof Error) {
            return res.status(500).json({ error: error.message });
        }
        return res.status(500).json({ error: "Unable to retrieve bookings" });
    }
}

const cancelBooking = async (req: Request, res: Response) => {
    try {
        const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
        const userId = req.user?.userId;

        if (!id) {
            return res.status(400).json({ message: "Booking id is required" });
        }
        if (!userId) {
            return res.status(401).json({ message: "User is not authenticated" });
        }
        if (req.user?.role === "ADMIN") {
            return res.status(403).json({ message: "Admins cannot cancel personal bookings" });
        }

        const booking = await prisma.$transaction(async (tx) => {
            const existing = await tx.booking.findUnique({
                where: { id },
                include: { event: true },
            });

            if (!existing) {
                throw Object.assign(new Error("Booking not found"), { status: 404 });
            }
            if (existing.userId !== userId) {
                throw Object.assign(new Error("You cannot cancel this booking"), { status: 403 });
            }
            if (existing.status === "cancelled") {
                throw Object.assign(new Error("Booking is already cancelled"), { status: 409 });
            }
            if (existing.event.date <= new Date()) {
                throw Object.assign(new Error("Event has already started"), { status: 400 });
            }

            await tx.event.update({
                where: { id: existing.eventId },
                data: { seatsAvailable: { increment: existing.tickets } },
            });

            return tx.booking.update({
                where: { id: existing.id },
                data: { status: "cancelled" },
            });
        });

        return res.status(200).json(booking);
    } catch (error) {
        if (
            error instanceof Object &&
            "status" in error
        ) {
            const statusError = error as Error & { status: number };
            return res.status(statusError.status).json({ message: statusError.message });
        }
        if (error instanceof Error) {
            console.error("cancel booking ", error.message);
            return res.status(500).json({ error: error.message });
        }
        return res.status(500).json({ error: "Unable to cancel booking" });
    }
}

export {
    cancelBooking,
    myBookings
}