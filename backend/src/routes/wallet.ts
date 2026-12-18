import { Router } from "express";
import {
  getWallet,
  createDeposit,
  createWithdrawal,
  getDeposits,
} from "../services/store";

export const walletRouter = Router();

// Get balance
walletRouter.get("/balance/:userId", (req, res) => {
  const wallet = getWallet(req.params.userId);
  res.json({ success: true, balance: wallet.balance, frozen: wallet.frozen });
});

// Create deposit request
walletRouter.post("/deposit", (req, res) => {
  const { userId, method, amount, referenceNumber } = req.body;

  if (!userId || !method || !amount || !referenceNumber) {
    return res.status(400).json({ success: false, error: "MISSING_FIELDS" });
  }
  if (!["telebirr", "cbe"].includes(method)) {
    return res.status(400).json({ success: false, error: "INVALID_METHOD" });
  }

  const result = createDeposit({
    userId,
    method,
    amount: Number(amount),
    referenceNumber: String(referenceNumber),
  });

  if ("error" in result) {
    return res.status(400).json({ success: false, error: result.error });
  }

  res.json({
    success: true,
    deposit: result,
    message: "Deposit request submitted. Waiting for admin approval.",
  });
});

// Create withdrawal request
walletRouter.post("/withdraw", (req, res) => {
  const { userId, method, amount, accountNumber, accountName } = req.body;

  if (!userId || !method || !amount || !accountNumber) {
    return res.status(400).json({ success: false, error: "MISSING_FIELDS" });
  }

  const result = createWithdrawal({
    userId,
    method,
    amount: Number(amount),
    accountNumber: String(accountNumber),
    accountName,
  });

  if ("error" in result) {
    return res.status(400).json({ success: false, error: result.error });
  }

  res.json({
    success: true,
    withdrawal: result,
    message: "Withdrawal request submitted.",
  });
});

// User's deposit history
walletRouter.get("/deposits/:userId", (req, res) => {
  const list = getDeposits().filter((d) => d.userId === req.params.userId);
  res.json({ success: true, deposits: list.slice(0, 20) });
});
