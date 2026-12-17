# Habesha Tender — Phase 10: Prisma Schema + Redis Helper + Lua Scripts

**Version:** 1.4

---

## 1. Prisma Schema (`prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ====================== ENUMS ======================

enum UserStatus {
  active
  suspended
  banned
}

enum MatchStatus {
  waiting_for_opponent
  auction_active
  player_sold
  bankruptcy_loss
  final_scoring
  finished
  cancelled
  voided
}

enum PositionType {
  GK
  DEF
  MID
  FWD
}

enum ScoringMethod {
  total_sum
  weighted_sum
  average
}

enum TimeoutBehavior {
  award_to_highest
  unsold_skip
}

enum BidIncrementType {
  fixed
  percentage
  any
}

enum FeeType {
  percentage
  flat
}

enum DrawOrderType {
  random
  position_block
  alternating
}

enum TransactionType {
  deposit
  withdrawal
  entry_fee
  prize
  refund
  manual_credit
  manual_debit
  platform_fee
}

enum TransactionStatus {
  pending
  completed
  failed
  cancelled
  manual_review
}

enum KillSwitchType {
  pause_new_matches
  pause_deposits
  pause_withdrawals
  full_maintenance
}

enum FraudFlagType {
  collusion
  duplicate_txn
  rate_limit
  abnormal_bidding
  multi_account
}

enum FraudSeverity {
  low
  medium
  high
}

enum FraudStatus {
  open
  reviewed_safe
  action_taken
}

// ====================== MODELS ======================

model User {
  id             String     @id @default(uuid())
  telegramId     BigInt     @unique @map("telegram_id")
  username       String?
  firstName      String?    @map("first_name")
  lastName       String?    @map("last_name")
  photoUrl       String?    @map("photo_url")
  languageCode   String?    @default("en") @map("language_code")
  status         UserStatus @default(active)
  isWalletFrozen Boolean    @default(false) @map("is_wallet_frozen")

  totalMatches   Int        @default(0) @map("total_matches")
  wins           Int        @default(0)
  losses         Int        @default(0)

  createdAt      DateTime   @default(now()) @map("created_at")
  updatedAt      DateTime   @updatedAt @map("updated_at")
  lastActiveAt   DateTime?  @map("last_active_at")

  wallet         Wallet?
  transactions   WalletTransaction[]
  matchPlayers   MatchPlayer[]
  auditLogs      AdminAuditLog[]     @relation("AdminActions")
  fraudFlagsReviewed FraudFlag[]     @relation("ReviewedBy")

  @@map("users")
}

model Wallet {
  userId        String   @id @map("user_id")
  balance       Decimal  @default(0) @db.Decimal(18, 2)
  lockedBalance Decimal  @default(0) @map("locked_balance") @db.Decimal(18, 2)
  updatedAt     DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("wallets")
}

model WalletTransaction {
  id            String            @id @default(uuid())
  userId        String            @map("user_id")
  type          TransactionType
  amount        Decimal           @db.Decimal(18, 2)
  balanceBefore Decimal           @map("balance_before") @db.Decimal(18, 2)
  balanceAfter  Decimal           @map("balance_after") @db.Decimal(18, 2)
  status        TransactionStatus @default(pending)

  referenceId   String?           @map("reference_id")
  matchId       String?           @map("match_id")
  adminId       String?           @map("admin_id")
  reason        String?
  metadata      Json              @default("{}")

  createdAt     DateTime          @default(now()) @map("created_at")
  processedAt   DateTime?         @map("processed_at")

  user User @relation(fields: [userId], references: [id])

  @@index([userId])
  @@index([status])
  @@index([referenceId])
  @@map("wallet_transactions")
}

model RoomTemplate {
  id                       String           @id @default(uuid())
  name                     String
  slug                     String           @unique
  description              String?
  isActive                 Boolean          @default(true) @map("is_active")
  sortOrder                Int              @default(0) @map("sort_order")

  formation                Json
  positionMultipliers      Json             @default("{\"GK\":1,\"DEF\":1,\"MID\":1,\"FWD\":1}") @map("position_multipliers")
  totalPlayers             Int              @map("total_players")

  startingBudget           Decimal          @map("starting_budget") @db.Decimal(12, 2)
  minOpeningBid            Decimal          @default(1) @map("min_opening_bid") @db.Decimal(12, 2)
  bidIncrementType         BidIncrementType @default(fixed) @map("bid_increment_type")
  fixedIncrement           Decimal?         @default(1) @map("fixed_increment") @db.Decimal(12, 2)
  minReserveEnabled        Boolean          @default(true) @map("min_reserve_enabled")

  bidTimerSeconds          Int              @default(15) @map("bid_timer_seconds")
  antiSnipingEnabled       Boolean          @default(true) @map("anti_sniping_enabled")
  antiSnipingThresholdSeconds Int           @default(5) @map("anti_sniping_threshold_seconds")
  antiSnipingResetToSeconds   Int           @default(8) @map("anti_sniping_reset_to_seconds")
  timeoutBehavior          TimeoutBehavior  @default(award_to_highest) @map("timeout_behavior")

  scoringMethod            ScoringMethod    @default(total_sum) @map("scoring_method")
  bankruptcyLossEnabled    Boolean          @default(true) @map("bankruptcy_loss_enabled")
  tieBreakerOrder          Json             @map("tie_breaker_order")

  entryFee                 Decimal          @map("entry_fee") @db.Decimal(12, 2)
  feeType                  FeeType          @default(percentage) @map("fee_type")
  feeValue                 Decimal          @map("fee_value") @db.Decimal(8, 2)
  platformSharePercent     Decimal          @default(100) @map("platform_share_percent") @db.Decimal(5, 2)

  drawPoolSize             Int              @default(12) @map("draw_pool_size")
  drawOrder                DrawOrderType    @default(random) @map("draw_order")

  createdBy                String?          @map("created_by")
  updatedBy                String?          @map("updated_by")
  createdAt                DateTime         @default(now()) @map("created_at")
  updatedAt                DateTime         @updatedAt @map("updated_at")

  matches Match[]

  @@index([isActive])
  @@map("room_templates")
}

model Player {
  id            String       @id @default(uuid())
  name          String
  position      PositionType
  rating        Decimal      @db.Decimal(5, 2)
  imageUrl      String?      @map("image_url")
  club          String?
  league        String?
  nationality   String?

  isActive      Boolean      @default(true) @map("is_active")
  excludedUntil DateTime?    @map("excluded_until")
  metadata      Json         @default("{}")

  createdAt     DateTime     @default(now()) @map("created_at")
  updatedAt     DateTime     @updatedAt @map("updated_at")

  teamPlayers   MatchTeamPlayer[]
  bids          MatchBid[]

  @@index([position])
  @@index([isActive])
  @@index([rating])
  @@map("players")
}

model Match {
  id                String      @id @default(uuid())
  roomTemplateId    String?     @map("room_template_id")
  configSnapshot    Json        @map("config_snapshot")
  status            MatchStatus @default(waiting_for_opponent)

  player1Id         String      @map("player1_id")
  player2Id         String?     @map("player2_id")
  winnerId          String?     @map("winner_id")
  finishedReason    String?     @map("finished_reason")

  entryFee          Decimal     @map("entry_fee") @db.Decimal(12, 2)
  prizePool         Decimal     @map("prize_pool") @db.Decimal(12, 2)
  platformFee       Decimal     @default(0) @map("platform_fee") @db.Decimal(12, 2)

  currentPlayerId   String?     @map("current_player_id")
  currentBid        Decimal     @default(0) @map("current_bid") @db.Decimal(12, 2)
  highestBidderId   String?     @map("highest_bidder_id")
  bidTimerEndsAt    DateTime?   @map("bid_timer_ends_at")

  startedAt         DateTime?   @map("started_at")
  finishedAt        DateTime?   @map("finished_at")
  createdAt         DateTime    @default(now()) @map("created_at")
  updatedAt         DateTime    @updatedAt @map("updated_at")

  roomTemplate      RoomTemplate? @relation(fields: [roomTemplateId], references: [id])
  matchPlayers      MatchPlayer[]
  bids              MatchBid[]

  @@index([status])
  @@index([player1Id])
  @@index([player2Id])
  @@index([createdAt(sort: Desc)])
  @@map("matches")
}

model MatchPlayer {
  id              String    @id @default(uuid())
  matchId         String    @map("match_id")
  userId          String    @map("user_id")

  startingBudget  Decimal   @map("starting_budget") @db.Decimal(12, 2)
  currentBudget   Decimal   @map("current_budget") @db.Decimal(12, 2)
  totalRating     Decimal?  @map("total_rating") @db.Decimal(10, 2)

  isReady         Boolean   @default(false) @map("is_ready")
  disconnectedAt  DateTime? @map("disconnected_at")
  createdAt       DateTime  @default(now()) @map("created_at")

  match           Match     @relation(fields: [matchId], references: [id], onDelete: Cascade)
  user            User      @relation(fields: [userId], references: [id])
  teamPlayers     MatchTeamPlayer[]

  @@unique([matchId, userId])
  @@map("match_players")
}

model MatchTeamPlayer {
  id             String       @id @default(uuid())
  matchPlayerId  String       @map("match_player_id")
  playerId       String       @map("player_id")
  position       PositionType
  purchasePrice  Decimal      @map("purchase_price") @db.Decimal(12, 2)
  purchasedAt    DateTime     @default(now()) @map("purchased_at")

  matchPlayer    MatchPlayer  @relation(fields: [matchPlayerId], references: [id], onDelete: Cascade)
  player         Player       @relation(fields: [playerId], references: [id])

  @@unique([matchPlayerId, playerId])
  @@map("match_team_players")
}

model MatchBid {
  id            String   @id @default(uuid())
  matchId       String   @map("match_id")
  playerId      String   @map("player_id")
  bidderId      String   @map("bidder_id")
  amount        Decimal  @db.Decimal(12, 2)
  isWinningBid  Boolean  @default(false) @map("is_winning_bid")
  createdAt     DateTime @default(now()) @map("created_at")

  match         Match    @relation(fields: [matchId], references: [id], onDelete: Cascade)
  player        Player   @relation(fields: [playerId], references: [id])

  @@index([matchId])
  @@map("match_bids")
}

model KillSwitch {
  type           KillSwitchType @id
  isActive       Boolean        @default(false) @map("is_active")
  reason         String?
  activatedBy    String?        @map("activated_by")
  activatedAt    DateTime?      @map("activated_at")
  deactivatedBy  String?        @map("deactivated_by")
  deactivatedAt  DateTime?      @map("deactivated_at")
  updatedAt      DateTime       @updatedAt @map("updated_at")

  @@map("kill_switches")
}

model AdminAuditLog {
  id         String   @id @default(uuid())
  adminId    String   @map("admin_id")
  action     String
  targetType String   @map("target_type")
  targetId   String?  @map("target_id")
  oldValue   Json?    @map("old_value")
  newValue   Json?    @map("new_value")
  reason     String?
  ipAddress  String?  @map("ip_address") @db.Inet
  userAgent  String?  @map("user_agent")
  createdAt  DateTime @default(now()) @map("created_at")

  admin User @relation("AdminActions", fields: [adminId], references: [id])

  @@index([adminId])
  @@index([action])
  @@index([createdAt(sort: Desc)])
  @@index([targetType, targetId])
  @@map("admin_audit_logs")
}

model FraudFlag {
  id          String        @id @default(uuid())
  type        FraudFlagType
  severity    FraudSeverity @default(medium)
  status      FraudStatus   @default(open)

  userIds     String[]      @map("user_ids")
  matchId     String?       @map("match_id")
  details     Json          @default("{}")
  detectedAt  DateTime      @default(now()) @map("detected_at")

  reviewedBy  String?       @map("reviewed_by")
  reviewedAt  DateTime?     @map("reviewed_at")
  reviewNote  String?       @map("review_note")

  reviewer    User?         @relation("ReviewedBy", fields: [reviewedBy], references: [id])

  @@index([status])
  @@index([detectedAt(sort: Desc)])
  @@map("fraud_flags")
}

model GlobalConfig {
  key       String   @id
  value     Json
  updatedBy String?  @map("updated_by")
  updatedAt DateTime @updatedAt @map("updated_at")

  @@map("global_config")
}
```

---

## 2. Redis Connection Helper + Utilities

```typescript
// src/lib/redis.ts
import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: 3,
  enableReadyCheck: true,
  lazyConnect: false,
});

redis.on("error", (err) => {
  console.error("[Redis] Error:", err);
});

export default redis;

// ---------- Kill Switch Helpers ----------

export type KillSwitchType =
  | "pause_new_matches"
  | "pause_deposits"
  | "pause_withdrawals"
  | "full_maintenance";

export async function isKillSwitchActive(type: KillSwitchType): Promise<boolean> {
  const value = await redis.get(`habesha:kill:${type}`);
  return value === "1";
}

export async function setKillSwitch(
  type: KillSwitchType,
  active: boolean,
  meta?: { reason?: string; adminId?: string }
) {
  const key = `habesha:kill:${type}`;
  await redis.set(key, active ? "1" : "0");

  if (meta) {
    const metaKey = `habesha:kill:meta:${type}`;
    if (active) {
      await redis.hset(metaKey, {
        reason: meta.reason || "",
        activated_by: meta.adminId || "",
        activated_at: Date.now().toString(),
      });
    } else {
      await redis.hset(metaKey, {
        deactivated_by: meta.adminId || "",
        deactivated_at: Date.now().toString(),
      });
    }
  }
}

export async function checkCriticalKillSwitches() {
  const [maintenance, pauseMatches] = await redis.mget(
    "habesha:kill:full_maintenance",
    "habesha:kill:pause_new_matches"
  );

  if (maintenance === "1") {
    throw new Error("FULL_MAINTENANCE");
  }
  if (pauseMatches === "1") {
    throw new Error("NEW_MATCHES_PAUSED");
  }
}

// ---------- Match State Helpers ----------

export async function getMatchState<T = any>(matchId: string): Promise<T | null> {
  const raw = await redis.get(`habesha:match:${matchId}:state`);
  return raw ? JSON.parse(raw) : null;
}

export async function saveMatchState(matchId: string, state: any, ttlSeconds = 7200) {
  await redis.set(
    `habesha:match:${matchId}:state`,
    JSON.stringify(state),
    "EX",
    ttlSeconds
  );
}

export async function deleteMatchState(matchId: string) {
  const keys = await redis.keys(`habesha:match:${matchId}:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

// ---------- Rate Limit ----------

export async function checkBidRateLimit(userId: string, matchId: string, windowMs = 400): Promise<boolean> {
  const key = `habesha:ratelimit:bid:${userId}:${matchId}`;
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.pexpire(key, windowMs);
  }
  return count === 1; // true = allowed
}
```

---

## 3. Lua Scripts (Atomic Operations)

### 3.1 Atomic Place Bid

```typescript
// scripts/placeBid.lua
export const PLACE_BID_LUA = `
local stateKey = KEYS[1]
local lockKey  = KEYS[2]
local requestId = ARGV[1]
local userId    = ARGV[2]
local amount    = tonumber(ARGV[3])
local now       = tonumber(ARGV[4])
local timerSeconds = tonumber(ARGV[5])

-- Try to acquire lock
local lock = redis.call("SET", lockKey, requestId, "PX", 8000, "NX")
if not lock then
  return {err = "LOCK_FAILED"}
end

local raw = redis.call("GET", stateKey)
if not raw then
  redis.call("DEL", lockKey)
  return {err = "MATCH_NOT_FOUND"}
end

local state = cjson.decode(raw)

if state.status ~= "auction_active" then
  redis.call("DEL", lockKey)
  return {err = "AUCTION_NOT_ACTIVE"}
end

if not state.currentPlayer then
  redis.call("DEL", lockKey)
  return {err = "NO_CURRENT_PLAYER"}
end

if amount <= state.currentBid then
  redis.call("DEL", lockKey)
  return {err = "BID_TOO_LOW"}
end

local user = state.players[userId]
if not user then
  redis.call("DEL", lockKey)
  return {err = "USER_NOT_IN_MATCH"}
end

-- Position lock check
local pos = state.currentPlayer.position
local maxPos = ({DEF=3, MID=2, FWD=1, GK=1})[pos]
if #(user.team[pos] or {}) >= maxPos then
  redis.call("DEL", lockKey)
  return {err = "POSITION_FULL"}
end

-- Reserve rule
local totalPlayers = #(user.team.DEF or {}) + #(user.team.MID or {}) + #(user.team.FWD or {}) + #(user.team.GK or {})
local emptySlots = 6 - totalPlayers   -- adjust if formation changes
local maxAllowed = user.budget - emptySlots
if amount > maxAllowed then
  redis.call("DEL", lockKey)
  return {err = "EXCEEDS_RESERVE"}
end

if amount > user.budget then
  redis.call("DEL", lockKey)
  return {err = "INSUFFICIENT_BUDGET"}
end

-- Apply bid
state.currentBid = amount
state.highestBidderId = userId
state.bidTimerEndsAt = now + (timerSeconds * 1000)
state.version = (state.version or 0) + 1

redis.call("SET", stateKey, cjson.encode(state), "EX", 7200)
redis.call("DEL", lockKey)

return {ok = "BID_PLACED", bid = amount, timerEndsAt = state.bidTimerEndsAt, version = state.version}
`;
```

### 3.2 Usage Example

```typescript
import redis from "../lib/redis";
import { PLACE_BID_LUA } from "../scripts/placeBid";

export async function placeBidAtomic(
  matchId: string,
  userId: string,
  amount: number,
  timerSeconds: number
) {
  const requestId = `${userId}-${Date.now()}`;
  const keys = [
    `habesha:match:${matchId}:state`,
    `habesha:match:${matchId}:lock`,
  ];
  const args = [
    requestId,
    userId,
    amount.toString(),
    Date.now().toString(),
    timerSeconds.toString(),
  ];

  const result = await redis.eval(PLACE_BID_LUA, keys.length, ...keys, ...args);

  if (result.err) {
    throw new Error(result.err);
  }
  return result;
}
```

---

## 4. Quick Seed for Kill Switches (Prisma)

```typescript
// prisma/seed.ts (partial)
await prisma.killSwitch.createMany({
  data: [
    { type: "pause_new_matches" },
    { type: "pause_deposits" },
    { type: "pause_withdrawals" },
    { type: "full_maintenance" },
  ],
  skipDuplicates: true,
});
```

---

ይህ ሰነድ (Prisma + Redis helper + Lua) ከቀደሙት Phaseዎች ጋር ሙሉ በሙሉ የተጣጣመ ነው።

ዚፑን አዘምኜልሃለሁ።
