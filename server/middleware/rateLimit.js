// Small in-memory rate limiter. Counts per signed-in user, otherwise per address.
// Keep in sync with MOCK_INTERVIEW/backend/middleware/rateLimit.js (identical copy; a test checks it).

/** rateLimit({ max: 30, windowMs: 60000 }) -> express middleware that answers 429 once `max` is passed. */
function rateLimit({ max, windowMs = 60 * 1000 }) {
    const hits = new Map(); // key -> { count, resetAt }
    setInterval(() => {
        const now = Date.now();
        for (const [key, h] of hits) if (now > h.resetAt) hits.delete(key);
    }, windowMs).unref();

    return (req, res, next) => {
        const key = req.user ? `user:${req.user.id}` : `ip:${req.ip}`;
        const now = Date.now();
        let h = hits.get(key);
        if (!h || now > h.resetAt) hits.set(key, (h = { count: 0, resetAt: now + windowMs }));
        if (++h.count > max) {
            const wait = Math.ceil((h.resetAt - now) / 1000);
            res.set("Retry-After", String(wait));
            return res.status(429).json({ success: false, error: `Too many requests. Please try again in ${wait} seconds.` });
        }
        next();
    };
}

module.exports = { rateLimit };
