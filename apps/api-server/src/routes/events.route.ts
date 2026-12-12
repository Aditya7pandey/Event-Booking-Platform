import express, { Router, Request, Response } from 'express';
import authMiddleware from '../middlewares/auth.middleware.js';
import adminMiddleware from '../middlewares/admin.middleware.js';
import {
  addEvent,
  upcomingEvents,
  searchEvent,
  updateEvent,
  deleteEvent,
  addSeats,
} from '../controllers/events.controller.js';

const router: Router = express.Router();
const notImplemented = (_req: Request, res: Response) =>
  res.status(501).json({ message: 'Not implemented' });

// add a new event admin only
router.post('/', authMiddleware, adminMiddleware, addEvent);

// view a list of all upcoming events
router.get('/', authMiddleware, upcomingEvents);

// Search for events by name, venue, category, date range, or price range.
router.get('/search', authMiddleware, searchEvent);

// update an event's details (Admin only)
router.put('/:id', authMiddleware, adminMiddleware, updateEvent);

// delete an event (Admin only)
router.delete('/:id', authMiddleware, adminMiddleware, deleteEvent);

// book tickets for an event
router.post('/:id/book', authMiddleware, notImplemented);

// to add seats to an event
router.post('/:id/add-seats', authMiddleware, adminMiddleware, addSeats);

export default router;