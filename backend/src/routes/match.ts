import { Router } from "express";

export const matchRouter = Router();

// Create a new match
matchRouter.post("/create", async (req, res) => {
  try {
    const { entryFee, roomSlug } = req.body;

    // TODO: Implement with Prisma + Redis
    // For now return mock
    const matchId = `match_${Date.now()}`;

    res.json({
      success: true,
      matchId,
      inviteLink: `https://t.me/YourBot/app?startapp=${matchId}`,
      entryFee: entryFee || 10,
      roomSlug: roomSlug || "basic",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Join a match
matchRouter.post("/join", async (req, res) => {
  try {
    const { matchId, userId } = req.body;

    res.json({
      success: true,
      matchId,
      status: "waiting_for_opponent",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get match state
matchRouter.get("/:matchId", async (req, res) => {
  try {
    const { matchId } = req.params;

    res.json({
      success: true,
      matchId,
      status: "waiting_for_opponent",
      message: "Implement with Redis getMatchState",
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});
