import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

export async function requireAuth (req, res, next) {
    
    try {
        const bearerToken = req.headers.authorization?.startsWith("Bearer ")
            ? req.headers.authorization.slice(7)
            : null;
        const token = req.cookies?.token || bearerToken;
        if (!token) {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select("-passwordHash").lean();
        
        if (!user) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        req.user = user;
        next();

    } catch {
        return res.status(401).json({ error: "Invalid or expired token" });
    }
}