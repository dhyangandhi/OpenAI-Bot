import jwt from 'jsonwebtoken';

export async function requireAuth (req, res, next) {
    
    try {
        const token = req.cookies.token;
        if (!token) {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await UserfindById(decoded.id).select("password").lean();
        
        if (!user) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        req.user = user;
        next();

    } catch {
        return res.status(401).json({ error: "Invalid or expired token" });
    }
}