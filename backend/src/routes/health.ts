import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "habesha-tender-backend",
    timestamp: new Date().toISOString(),
  });
});
