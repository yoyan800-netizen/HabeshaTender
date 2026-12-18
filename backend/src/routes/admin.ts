import { Router } from "express";
import {
  getDeposits,
  getWithdrawals,
  approveDeposit,
  rejectDeposit,
  completeWithdrawal,
  rejectWithdrawal,
  getKillSwitches,
  setKillSwitch,
  getStats,
  getWallet,
} from "../services/store";

export const adminRouter = Router();

// Simple admin auth middleware
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "habesha2026";

function adminAuth(req: any, res: any, next: any) {
  const key = req.headers["x-admin-key"] || req.query.key;
  if (key !== ADMIN_PASSWORD) {
    return res.status(401).json({ success: false, error: "UNAUTHORIZED" });
  }
  next();
}

adminRouter.use(adminAuth);

// Dashboard stats
adminRouter.get("/stats", (_req, res) => {
  res.json({ success: true, stats: getStats() });
});

// Pending deposits
adminRouter.get("/deposits", (req, res) => {
  const status = req.query.status as string | undefined;
  res.json({ success: true, deposits: getDeposits(status) });
});

adminRouter.post("/deposits/:id/approve", (req, res) => {
  const dep = approveDeposit(req.params.id, "admin");
  if (!dep) return res.status(404).json({ success: false, error: "NOT_FOUND" });
  res.json({ success: true, deposit: dep });
});

adminRouter.post("/deposits/:id/reject", (req, res) => {
  const reason = req.body.reason || "Rejected by admin";
  const dep = rejectDeposit(req.params.id, "admin", reason);
  if (!dep) return res.status(404).json({ success: false, error: "NOT_FOUND" });
  res.json({ success: true, deposit: dep });
});

// Withdrawals
adminRouter.get("/withdrawals", (req, res) => {
  const status = req.query.status as string | undefined;
  res.json({ success: true, withdrawals: getWithdrawals(status) });
});

adminRouter.post("/withdrawals/:id/complete", (req, res) => {
  const wd = completeWithdrawal(req.params.id, "admin");
  if (!wd) return res.status(404).json({ success: false, error: "NOT_FOUND" });
  res.json({ success: true, withdrawal: wd });
});

adminRouter.post("/withdrawals/:id/reject", (req, res) => {
  const reason = req.body.reason || "Rejected by admin";
  const wd = rejectWithdrawal(req.params.id, "admin", reason);
  if (!wd) return res.status(404).json({ success: false, error: "NOT_FOUND" });
  res.json({ success: true, withdrawal: wd });
});

// Kill switches
adminRouter.get("/kill-switches", (_req, res) => {
  res.json({ success: true, switches: getKillSwitches() });
});

adminRouter.post("/kill-switches/:type", (req, res) => {
  const { active, reason } = req.body;
  const result = setKillSwitch(req.params.type, !!active, reason);
  if (!result) return res.status(400).json({ success: false, error: "INVALID_TYPE" });
  res.json({ success: true, switch: result });
});

// User wallet lookup
adminRouter.get("/wallet/:userId", (req, res) => {
  const wallet = getWallet(req.params.userId);
  res.json({ success: true, wallet });
});
