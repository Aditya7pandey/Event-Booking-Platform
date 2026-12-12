import express, { Router } from 'express'
import { login, register } from '../controllers/auth.controller.js';

const router:Router = express.Router();

// register routes
router.post('/register',register);

// login routes
router.post('/login',login);

export default router;