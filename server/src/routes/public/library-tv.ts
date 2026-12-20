import { Router } from "express";
import { getShelvesDisplay } from "../../lib/shelf-display";
import { cache } from "../../lib/cache";

const router = Router();

// GET /api/public/library-tv - Public shelf data for the TV / kiosk display.
// Cached in memory (invalidated automatically on libraryBook writes) and
// served with short edge SWR headers so lobby TVs never hammer Postgres.
router.get("/", async (_req, res) => {
  try {
    const data = await cache.getOrSet(
      "public:library-tv:24",
      () => getShelvesDisplay(24),
      { ttl: 30_000, tags: ["librarybook", "library"] }
    );
    res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=60");
    return res.json({ success: true, data });
  } catch (error) {
    console.error("Library TV fetch error:", error);
    return res.status(500).json({ success: false, error: "Failed to load library display" });
  }
});

export default router;
