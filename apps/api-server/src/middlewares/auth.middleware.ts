import { Request, Response, NextFunction } from "express"
import jwt from 'jsonwebtoken'

export interface JWTPayload {
    userId: string
    role: 'USER' | 'ADMIN'
}

declare global {
    namespace Express {
        interface Request {
            user?: JWTPayload
        }
    }
}

const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
    try {
        const header = req.headers.authorization

        if (!header?.startsWith('Bearer ')) {
            return res.status(401).json({
                error: 'Missing or malformed Authorization header'
            })
        }

        const secret = process.env.JWT_SECRET

        if (!secret) {
            return res.status(500).json({
                error: 'JWT_SECRET is not configured'
            })
        }

        const token = header.slice('Bearer '.length)
        const decoded = jwt.verify(token, secret)

        if (
            typeof decoded === 'string' ||
            typeof decoded.userId !== 'string' ||
            (decoded.role !== 'USER' && decoded.role !== 'ADMIN')
        ) {
            return res.status(401).json({
                error: 'Invalid token payload'
            })
        }

        req.user = {
            userId: decoded.userId,
            role: decoded.role
        }

        return next()

    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({
                error: 'Invalid or expired token'
            })
        }

        if (error instanceof Error) {
            console.error('authmiddleware', error.message)
            return res.status(500).json({
                error: error.message
            })
        }

        return res.status(500).json({ error: 'Authentication failed' })
    }
}

export default authMiddleware