# Habesha Tender — Phase 6: Granular Admin Control System

**Version:** 1.1  
**Focus:** ሙሉ Admin Panel ቁጥጥር (Room, Rules, Economy, Players, Security)

ይህ ሰነድ የቀደሙት Phase 1–5 ላይ ተጨማሪ **Admin-configurable** ስርዓት ያክላል። ሁሉም የጨዋታ ህጎች ከ hard-coded ወደ **Database-driven Configuration** ይለወጣሉ።

---

## 1. Core Concept: Configurable Room Templates

እያንዳንዱ ጨዋታ ከ **Room Template** ይወለዳል።

```typescript
interface RoomTemplate {
  id: string;
  name: string;                    // "Basic", "Pro", "VIP", "Custom Night"
  isActive: boolean;
  
  // === Formation & Quotas ===
  formation: {
    positions: {
      GK?: number;                 // 0 or 1
      DEF: number;                 // e.g. 3
      MID: number;                 // e.g. 2
      FWD: number;                 // e.g. 1
    };
    totalPlayers: number;          // auto-calculated
  };
  
  positionMultipliers: {           // for Weighted Scoring
    GK: number;                    // default 1.0
    DEF: number;
    MID: number;
    FWD: number;                   // e.g. 1.1
  };
  
  // === Auction Rules ===
  startingBudget: number;          // 15 | 50 | 100
  minOpeningBid: number;           // 1
  bidIncrementType: "fixed" | "percentage" | "any";
  fixedIncrement?: number;         // 1
  minReserveEnabled: boolean;      // true = Mandatory Lock ON
  
  // === Timer ===
  bidTimerSeconds: number;         // 15
  antiSnipingEnabled: boolean;
  antiSnipingThresholdSeconds: number;  // last 5 seconds
  antiSnipingResetToSeconds: number;    // reset to 8
  
  timeoutBehavior: "award_to_highest" | "unsold_skip";
  
  // === Win Rules ===
  bankruptcyLossEnabled: boolean;  // true = original rule
  scoringMethod: "total_sum" | "weighted_sum" | "average";
  tieBreakerOrder: Array<
    "remaining_budget" | 
    "highest_single_player" | 
    "most_bids_won" | 
    "split_refund"
  >;
  
  // === Economy ===
  entryFee: number;                // in Stars or internal coins
  feeType: "percentage" | "flat";
  feeValue: number;                // 10 (%) or flat amount
  platformSharePercent: number;    // from fee
  referralSharePercent?: number;
  
  // === Pool ===
  drawPoolSize: number;            // 12, 15, 20...
  drawOrder: "random" | "position_block" | "alternating";
  
  // === Limits ===
  maxConcurrentMatches?: number;
  createdAt: Date;
  updatedAt: Date;
  updatedBy: string;               // admin userId
}
```

---

## 2. Admin Panel Modules

### 2.1 Room & Formation Manager

**Features:**
- Create / Edit / Duplicate / Soft-delete Room Templates
- Live preview of formation (visual 3-2-1 / 4-3-3 etc.)
- Position quota editor with validation (total must match)
- Position Multiplier sliders (0.5x – 2.0x)
- Toggle `isActive` (Disabled rooms won’t appear in matchmaking)

**API:**
```
GET    /admin/rooms
POST   /admin/rooms
PUT    /admin/rooms/:id
PATCH  /admin/rooms/:id/toggle-active
DELETE /admin/rooms/:id          (soft delete)
```

---

### 2.2 Auction Rules Engine

Admin can change **per room**:

| Setting                    | Type          | Default     | Notes |
|---------------------------|---------------|-------------|-------|
| Starting Budget           | number        | 15          | |
| Min Opening Bid           | number        | 1           | |
| Bid Increment             | fixed / any   | fixed +1    | |
| Minimum Reserve           | boolean       | true        | Critical fairness rule |
| Bid Timer (seconds)       | number        | 15          | |
| Anti-Sniping              | boolean       | true        | |
| Anti-Sniping Window       | number        | 5           | last X seconds |
| Reset Timer To            | number        | 8           | |
| Timeout Behavior          | enum          | award_highest | |

**Runtime Impact:**  
When a match is created, it **copies** the current RoomTemplate values into `MatchConfig` (immutable for that match).  
Admin changes only affect **future** matches.

---

### 2.3 Scoring & Win Rules Manager

```typescript
interface ScoringConfig {
  method: "total_sum" | "weighted_sum" | "average";
  bankruptcyLossEnabled: boolean;
  tieBreakers: string[];           // ordered list
}
```

Admin can drag-and-drop the tie-breaker priority order.

**Validation:** At least one primary scoring method + at least one tie-breaker must be defined.

---

### 2.4 Economy & Wallet Controls

**Room Tiers Dashboard:**
- List all active entry fee levels
- Enable/Disable individual tiers instantly
- Change fee % or flat fee live (affects new matches only)

**Global Economy Settings:**
```typescript
interface GlobalEconomyConfig {
  minDeposit: number;
  maxDeposit: number;
  minWithdrawal: number;
  maxWithdrawal: number;
  dailyWithdrawalCap: number;          // amount
  dailyWithdrawalCountCap: number;     // times
  autoApprovalThreshold: number;       // below this → auto
  manualReviewAbove: number;           // above this → admin review
  platformFeeDefaultPercent: number;
}
```

**Wallet Actions (per user):**
- View balance + transaction history
- Manual credit / debit (with mandatory reason + admin note)
- Freeze / Unfreeze wallet
- Force logout + session invalidate

---

### 2.5 Player Pool Manager

**Full CRUD + Bulk:**
- Add / Edit / Deactivate individual players
- Fields: name, position, rating (0-100), image, club, league, isActive
- **Bulk Import:** CSV / JSON upload
- **Bulk Rating Update:** select by filter → set new rating or ± adjustment
- **Pool Exclusion:** temporarily remove players from all future draws (with expiry date)
- Filters: Position, Rating range, Club, League, Active status

**API Examples:**
```
POST   /admin/players/bulk-import
POST   /admin/players/bulk-rating-update
PATCH  /admin/players/:id/exclude
GET    /admin/players?position=FWD&minRating=80&active=true
```

---

### 2.6 Matchmaking Controls

```typescript
interface MatchmakingConfig {
  mode: "fifo" | "skill_based" | "tier_based";
  skillMatchingRange: number;          // ± rating points
  maxWaitSeconds: number;              // 120
  onTimeout: "retry" | "cancel" | "bot_match";  // if bots exist
  allowCrossTier: boolean;
}
```

---

## 3. Security, Anti-Fraud & Kill Switches

### 3.1 User Moderation
- Suspend (temporary) / Ban (permanent)
- Freeze Wallet
- Manual Balance Adjustment (logged)
- View full audit trail of a user

### 3.2 Fraud Detection Flags (Auto)
- Duplicate payment reference
- Same two users playing each other > N times in 24h (Collusion flag)
- Abnormal bid patterns (e.g. always bidding exact max)
- Rate limit exceeded (IP + userId)

Admin can:
- Review flagged matches/users
- Mark as “Reviewed – Safe” or “Action Taken”

### 3.3 Emergency Kill Switches (Global)

| Switch                        | Effect                                      | Scope          |
|------------------------------|---------------------------------------------|----------------|
| `PAUSE_NEW_MATCHES`          | No new matches can be created               | Global         |
| `PAUSE_DEPOSITS`             | Deposit endpoints return 503                | Global         |
| `PAUSE_WITHDRAWALS`          | Withdrawal endpoints return 503             | Global         |
| `FULL_MAINTENANCE`           | Entire Mini App shows maintenance page      | Global         |
| `FORCE_REFUND_MATCH`         | Specific match → Void + full refund         | Per match      |
| `FORCE_FINISH_MATCH`         | Override result (with reason)               | Per match      |

All kill switches are:
- Instant (Redis flag)
- Logged with admin ID + timestamp + reason
- Visible on Admin Dashboard with big red indicators

---

## 4. Admin Audit Log

Every critical action is logged:

```typescript
interface AdminAuditLog {
  id: string;
  adminId: string;
  action: string;                 // "UPDATE_ROOM", "BAN_USER", "KILL_SWITCH"...
  targetType: "room" | "user" | "match" | "global" | "player";
  targetId?: string;
  oldValue?: any;
  newValue?: any;
  reason?: string;
  ip: string;
  createdAt: Date;
}
```

**Retention:** minimum 12 months.

---

## 5. Recommended Admin Tech Stack

- **Frontend:** React Admin / Refine / custom React + Ant Design / Shadcn
- **Auth:** Separate Admin JWT + 2FA (Telegram Login or TOTP)
- **Permissions:** Role-based (SuperAdmin, EconomyAdmin, Support, Viewer)
- **Realtime Dashboard:** Socket.IO or Server-Sent Events for live match count, active users, flags

---

## 6. Implementation Priority for Admin

1. Room Template CRUD + Formation builder
2. Kill Switches (highest operational value)
3. Player Pool management + Bulk tools
4. Economy settings + Wallet tools
5. Fraud flags + Audit log
6. Advanced scoring / tie-breaker UI

---

## 7. Data Flow Summary

```
Admin changes RoomTemplate
        ↓
Saved to DB + Redis cache invalidated
        ↓
New Match created → copies current Template into MatchConfig (snapshot)
        ↓
Match runs with frozen rules (fairness)
        ↓
Admin can still use Kill Switches / Force actions on live matches
```

ይህ ስርዓት ጨዋታውን **ሙሉ በሙሉ configurable** ያደርገዋል ሳይገድል የቀደመውን fairness እና anti-cheat መርሆችን።
