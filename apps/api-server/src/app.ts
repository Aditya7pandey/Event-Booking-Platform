import express, { type Application } from "express";
import cors from "cors";
import authRoutes from "./routes/auth.route.js";
import eventRoutes from "./routes/events.route.js";
import bookingRoutes from "./routes/booking.route.js";

export function createApp(): Application {
  const app = express();

  app.use(cors());
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/bookings", bookingRoutes);

  return app;
}

