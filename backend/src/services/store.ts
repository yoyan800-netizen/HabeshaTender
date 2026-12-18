// Simple in-memory store (works without DB for MVP)
// Later replace with Prisma + PostgreSQL

export interface UserWallet {
  userId: string;
  balance: number;
  frozen: boolean;
}

export interface DepositRequest {
  id: string;
  userId: string;
  method: "telebirr" | "cbe";
  amount: number;
  referenceNumber: string;
  status: "pending" | "approved" | "rejected";
  createdAt: number;
  processedAt?: number;
  processedBy?: string;
  rejectionReason?: string;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  method: "telebirr" | "cbe";
  amount: number;
  accountNumber: string;
  accountName?: string;
  status: "pending" | "processing" | "completed" | "rejected";
  createdAt: number;
  processedAt?: number;
  processedBy?: string;
  rejectionReason?: string;
}

export interface KillSwitch {
  type: "pause_new_matches" | "pause_deposits" | "pause_withdrawals" | "full_maintenance";
  isActive: boolean;
  reason?: string;
  activatedAt?: number;
}

const wallets = new Map<string, UserWallet>();
const deposits: DepositRequest[] = [];
const withdrawals: WithdrawalRequest[] = [];
const usedReferences = new Set<string>();

const killSwitches: Record<string, KillSwitch> = {
  pause_new_matches: { type: "pause_new_matches", isActive: false },
  pause_deposits: { type: "pause_deposits", isActive: false },
  pause_withdrawals: { type: "pause_withdrawals", isActive: false },
  full_maintenance: { type: "full_maintenance", isActive: false },
};

export function getWallet(userId: string): UserWallet {
  if (!wallets.has(userId)) {
    wallets.set(userId, { userId, balance: 0, frozen: false });
  }
  return wallets.get(userId)!;
}

export function creditWallet(userId: string, amount: number) {
  const w = getWallet(userId);
  w.balance += amount;
  return w;
}

export function debitWallet(userId: string, amount: number): boolean {
  const w = getWallet(userId);
  if (w.balance < amount || w.frozen) return false;
  w.balance -= amount;
  return true;
}

export function createDeposit(data: Omit<DepositRequest, "id" | "status" | "createdAt">): DepositRequest | { error: string } {
  if (killSwitches.pause_deposits.isActive || killSwitches.full_maintenance.isActive) {
    return { error: "DEPOSITS_PAUSED" };
  }
  const ref = data.referenceNumber.trim().toUpperCase();
  if (usedReferences.has(ref)) {
    return { error: "DUPLICATE_REFERENCE" };
  }
  if (data.amount < 10) return { error: "MIN_AMOUNT_10" };

  const dep: DepositRequest = {
    id: `dep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...data,
    referenceNumber: ref,
    status: "pending",
    createdAt: Date.now(),
  };
  deposits.unshift(dep);
  usedReferences.add(ref);
  return dep;
}

export function approveDeposit(id: string, adminId: string): DepositRequest | null {
  const dep = deposits.find((d) => d.id === id);
  if (!dep || dep.status !== "pending") return null;
  dep.status = "approved";
  dep.processedAt = Date.now();
  dep.processedBy = adminId;
  creditWallet(dep.userId, dep.amount);
  return dep;
}

export function rejectDeposit(id: string, adminId: string, reason: string): DepositRequest | null {
  const dep = deposits.find((d) => d.id === id);
  if (!dep || dep.status !== "pending") return null;
  dep.status = "rejected";
  dep.processedAt = Date.now();
  dep.processedBy = adminId;
  dep.rejectionReason = reason;
  usedReferences.delete(dep.referenceNumber);
  return dep;
}

export function createWithdrawal(data: Omit<WithdrawalRequest, "id" | "status" | "createdAt">): WithdrawalRequest | { error: string } {
  if (killSwitches.pause_withdrawals.isActive || killSwitches.full_maintenance.isActive) {
    return { error: "WITHDRAWALS_PAUSED" };
  }
  if (data.amount < 50) return { error: "MIN_WITHDRAWAL_50" };
  const w = getWallet(data.userId);
  if (w.frozen) return { error: "WALLET_FROZEN" };
  if (w.balance < data.amount) return { error: "INSUFFICIENT_BALANCE" };

  // Lock balance
  w.balance -= data.amount;

  const wd: WithdrawalRequest = {
    id: `wd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...data,
    status: "pending",
    createdAt: Date.now(),
  };
  withdrawals.unshift(wd);
  return wd;
}

export function completeWithdrawal(id: string, adminId: string): WithdrawalRequest | null {
  const wd = withdrawals.find((w) => w.id === id);
  if (!wd || wd.status !== "pending") return null;
  wd.status = "completed";
  wd.processedAt = Date.now();
  wd.processedBy = adminId;
  return wd;
}

export function rejectWithdrawal(id: string, adminId: string, reason: string): WithdrawalRequest | null {
  const wd = withdrawals.find((w) => w.id === id);
  if (!wd || wd.status !== "pending") return null;
  wd.status = "rejected";
  wd.processedAt = Date.now();
  wd.processedBy = adminId;
  wd.rejectionReason = reason;
  // Refund
  creditWallet(wd.userId, wd.amount);
  return wd;
}

export function getDeposits(status?: string) {
  if (status) return deposits.filter((d) => d.status === status);
  return deposits;
}

export function getWithdrawals(status?: string) {
  if (status) return withdrawals.filter((w) => w.status === status);
  return withdrawals;
}

export function getKillSwitches() {
  return Object.values(killSwitches);
}

export function setKillSwitch(type: string, active: boolean, reason?: string) {
  if (!killSwitches[type]) return null;
  killSwitches[type].isActive = active;
  killSwitches[type].reason = reason;
  killSwitches[type].activatedAt = active ? Date.now() : undefined;
  return killSwitches[type];
}

export function isKillSwitchActive(type: string): boolean {
  return killSwitches[type]?.isActive || killSwitches.full_maintenance?.isActive || false;
}

export function getStats() {
  return {
    totalDeposits: deposits.length,
    pendingDeposits: deposits.filter((d) => d.status === "pending").length,
    totalWithdrawals: withdrawals.length,
    pendingWithdrawals: withdrawals.filter((w) => w.status === "pending").length,
    totalUsers: wallets.size,
  };
}
