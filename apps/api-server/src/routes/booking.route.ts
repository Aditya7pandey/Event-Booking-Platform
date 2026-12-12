import express, { Router } from 'express'
import authMiddleware from '../middlewares/auth.middleware.js';
import { cancelBooking, loggedInBookings } from '../controllers/booking.controller.js';
const router:Router = express.Router();

// view the logged in user's booking
router.get('/me',authMiddleware,loggedInBookings);

// cancel a booking (only the user who made it)
router.post('/:id/cancel',authMiddleware,cancelBooking)

export default router;