import express from "express";
import authRoutes from "./routes/auth.route.js";
import eventRoutes from "./routes/events.route.js";
import bookingRoutes from "./routes/booking.route.js";

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/bookings", bookingRoutes);

  return app;
}

