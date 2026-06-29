// Simple token-based authentication middleware
export const authMiddleware = (req, res, next) => {
    // Check for Authorization header
    const authHeader = req.headers.authorization;
    
    // Check for API key in query (for simple GET requests if needed)
    const apiKey = req.query.api_key;

    const token = authHeader && authHeader.startsWith('Bearer ') 
        ? authHeader.split(' ')[1] 
        : apiKey;

    if (!token) {
        return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }

    // In a real production app, verify JWT or check against database
    // For this demo, check against environment variable or default secret
    const secret = process.env.API_SECRET || 'ecc-secret-key-123';

    if (token !== secret) {
        return res.status(403).json({ error: 'Forbidden: Invalid token' });
    }

    next();
};