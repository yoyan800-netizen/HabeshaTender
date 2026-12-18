import { Router } from "express";
import { getQueueLength } from "../services/matchmaking";

export const matchRouter = Router();

// Debug: queue status
matchRouter.get("/queue/:room", async (req, res) => {
  try {
    const length = await getQueueLength(req.params.room);
    res.json({ room: req.params.room, waiting: length });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Keep create for compatibility (optional)
matchRouter.post("/create", async (req, res) => {
  try {
    const { entryFee, roomSlug } = req.body;
    res.json({
      success: true,
      message: "Use socket event queue:join instead",
      entryFee: entryFee || 10,
      roomSlug: roomSlug || "starter",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});
