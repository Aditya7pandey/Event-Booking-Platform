import express, { Router, Request, Response } from 'express';
import authMiddleware from '../middlewares/auth.middleware.js';
import adminMiddleware from '../middlewares/admin.middleware.js';
import {
  addEvent,
  allEvents,
  upcomingEvents,
  searchEvent,
  getEventById,
  updateEvent,
  deleteEvent,
  addSeats,
  bookSeat,
} from '../controllers/events.controller.js';

const router: Router = express.Router();

// public showcase of upcoming events for the home overview
router.get('/public', upcomingEvents);

// add a new event admin only
router.post('/', authMiddleware, adminMiddleware, addEvent);

// view a list of all upcoming events
router.get('/', authMiddleware, upcomingEvents);

// admin-only view of all events (including past)
router.get('/all', authMiddleware, adminMiddleware, allEvents);

// Search for events by name, venue, category, date range, or price range.
router.get('/search', authMiddleware, searchEvent);

// view a single event's details
router.get('/:id', authMiddleware, getEventById);

// update an event's details (Admin only)
router.put('/:id', authMiddleware, adminMiddleware, updateEvent);

// delete an event (Admin only)
router.delete('/:id', authMiddleware, adminMiddleware, deleteEvent);

// book tickets for an event
router.post('/:id/book', authMiddleware, bookSeat);

// to add seats to an event
router.post('/:id/add-seats', authMiddleware, adminMiddleware, addSeats);

export default router;