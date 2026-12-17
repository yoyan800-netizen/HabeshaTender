# Habesha Tender — Phase 9: Redis Key Design

**Version:** 1.3  
**Purpose:** Live match state, Kill switches, Matchmaking, Rate limiting, Presence

Redis is used as a **high-speed cache + ephemeral state store**.  
PostgreSQL remains the source of truth for durable data.

---

## 1. Naming Convention

```
habesha:{domain}:{id}:{suffix}
```

Examples:
- `habesha:match:550e8400-e29b-41d4-a716-446655440000:state`
- `habesha:kill:pause_new_matches`
- `habesha:mm:queue:basic`

**TTL Policy:**
- Live match state → expires after match finishes + 1 hour buffer
- Kill switches → no TTL (persistent until changed)
- Rate limits → short TTL (seconds/minutes)
- Presence → short TTL with refresh

---

## 2. Kill Switches (Highest Priority)

These must be **extremely fast** to read on every critical request.

| Key | Type | Value | TTL |
|-----|------|-------|-----|
| `habesha:kill:pause_new_matches` | STRING | `"1"` or `"0"` | none |
| `habesha:kill:pause_deposits` | STRING | `"1"` or `"0"` | none |
| `habesha:kill:pause_withdrawals` | STRING | `"1"` or `"0"` | none |
| `habesha:kill:full_maintenance` | STRING | `"1"` or `"0"` | none |

**Optional metadata (Hash):**
```
habesha:kill:meta:{type}  →  Hash
  - reason
  - activated_by
  - activated_at
```

**Usage Pattern:**
```typescript
// On every match create / deposit / withdrawal
const isPaused = await redis.get(`habesha:kill:pause_new_matches`);
if (isPaused === "1") {
  throw new Error("NEW_MATCHES_PAUSED");
}
```

**Activation (Admin):**
```typescript
await redis.set(`habesha:kill:pause_new_matches`, "1");
await redis.hset(`habesha:kill:meta:pause_new_matches`, {
  reason: "High server load",
  activated_by: adminId,
  activated_at: Date.now()
});
// Also write to PostgreSQL audit + kill_switches table
```

---

## 3. Live Match State

### Primary Key (Hash or JSON String)

**Recommended:** Store the full `AuctionState` as a JSON string (simpler) or as a Hash.

```
habesha:match:{matchId}:state          → STRING (JSON)
TTL: 2 hours after last update (or explicit delete on finish)
```

**Content Example:**
```json
{
  "matchId": "uuid",
  "status": "auction_active",
  "config": { ...snapshot },
  "currentPlayer": { "id": "...", "name": "Van Dijk", "position": "DEF", "rating": 89 },
  "currentBid": 4,
  "highestBidderId": "user-uuid",
  "bidTimerEndsAt": 1734350000000,
  "players": {
    "user1-uuid": {
      "budget": 11,
      "team": { "DEF": [...], "MID": [], "FWD": [] },
      "disconnectedAt": null
    },
    "user2-uuid": { ... }
  },
  "remainingPlayerIds": ["p1", "p2", ...]
}
```

### Supporting Keys

| Key | Type | Purpose | TTL |
|-----|------|---------|-----|
| `habesha:match:{matchId}:lock` | STRING | Distributed lock for bid processing | 5–10s |
| `habesha:match:{matchId}:version` | STRING | Optimistic concurrency version | same as state |
| `habesha:match:{matchId}:bids` | LIST / STREAM | Optional bid history buffer | 2h |
| `habesha:user:{userId}:active_match` | STRING | Quick lookup: which match is this user in | 2h |

**Bid Processing Pattern (with lock):**
```typescript
const lockKey = `habesha:match:${matchId}:lock`;
const acquired = await redis.set(lockKey, requestId, "PX", 8000, "NX");

if (!acquired) {
  throw new Error("BID_IN_PROGRESS");
}

try {
  const state = JSON.parse(await redis.get(`habesha:match:${matchId}:state`));
  // validate + apply bid
  state.currentBid = amount;
  state.highestBidderId = userId;
  state.bidTimerEndsAt = Date.now() + (config.bidTimerSeconds * 1000);
  state.version += 1;

  await redis.set(`habesha:match:${matchId}:state`, JSON.stringify(state), "EX", 7200);
} finally {
  await redis.del(lockKey);
}
```

---

## 4. Matchmaking Queues

```
habesha:mm:queue:{roomSlug}          → LIST (userIds waiting)
habesha:mm:user:{userId}             → HASH { roomSlug, joinedAt, telegramId }
```

**Example:**
```
LPUSH habesha:mm:queue:basic user-uuid-1
LPUSH habesha:mm:queue:pro   user-uuid-2
```

**Matching Logic:**
```typescript
const user1 = await redis.rpop(`habesha:mm:queue:${roomSlug}`);
const user2 = await redis.rpop(`habesha:mm:queue:${roomSlug}`);

if (user1 && user2) {
  // create match in Postgres + Redis state
} else {
  // put back the one we took
  if (user1) await redis.lpush(...);
}
```

**Timeout handling:** Use a separate sorted set for expiry.
```
habesha:mm:expiry                    → ZSET  score = joinTimestamp
```

---

## 5. Presence / Online Status

```
habesha:presence:{userId}            → STRING "1"   TTL = 45–60 seconds
```

Client sends heartbeat every 20–30 seconds.  
If key expires → user is considered offline → trigger disconnect logic on their active match.

**Active matches presence check:**
```
habesha:match:{matchId}:presence     → HASH
  user1-uuid → lastSeen timestamp
  user2-uuid → lastSeen timestamp
```

---

## 6. Rate Limiting

```
habesha:ratelimit:bid:{userId}:{matchId}     → STRING counter   TTL 1–2 seconds
habesha:ratelimit:api:{userId}               → STRING counter   TTL 60 seconds
habesha:ratelimit:ip:{ip}                    → STRING counter   TTL 60 seconds
```

**Example (bid rate limit – max 1 bid per 400ms):**
```typescript
const key = `habesha:ratelimit:bid:${userId}:${matchId}`;
const count = await redis.incr(key);
if (count === 1) await redis.pexpire(key, 400);

if (count > 1) {
  throw new Error("RATE_LIMITED");
}
```

---

## 7. Full Key Map Summary

| Domain | Key Pattern | Type | TTL | Notes |
|--------|-------------|------|-----|-------|
| **Kill Switches** | `habesha:kill:{type}` | STRING | none | `"1"` / `"0"` |
| | `habesha:kill:meta:{type}` | HASH | none | reason, admin, time |
| **Match State** | `habesha:match:{id}:state` | STRING (JSON) | ~2h | Full AuctionState |
| | `habesha:match:{id}:lock` | STRING | 5–10s | Distributed lock |
| | `habesha:match:{id}:version` | STRING | ~2h | Optimistic locking |
| | `habesha:user:{id}:active_match` | STRING | ~2h | Reverse lookup |
| **Matchmaking** | `habesha:mm:queue:{room}` | LIST | none | Waiting users |
| | `habesha:mm:user:{userId}` | HASH | 10m | User queue info |
| | `habesha:mm:expiry` | ZSET | — | Timeout support |
| **Presence** | `habesha:presence:{userId}` | STRING | 45–60s | Heartbeat |
| | `habesha:match:{id}:presence` | HASH | ~2h | Per-match last seen |
| **Rate Limit** | `habesha:ratelimit:bid:{u}:{m}` | STRING | 400ms–2s | Bid spam |
| | `habesha:ratelimit:api:{userId}` | STRING | 60s | General API |
| **Pub/Sub** | `habesha:channel:match:{id}` | PUB/SUB | — | Optional real-time fanout |

---

## 8. Recommended Redis Commands Usage

```typescript
// Kill switch check (pipeline friendly)
const [pauseMatches, maintenance] = await redis.mget(
  "habesha:kill:pause_new_matches",
  "habesha:kill:full_maintenance"
);

// Atomic state update with version check (Lua recommended for production)
const luaUpdateState = `
  local current = redis.call("GET", KEYS[1])
  if not current then return {err="NOT_FOUND"} end
  local state = cjson.decode(current)
  if state.version ~= tonumber(ARGV[1]) then
    return {err="VERSION_MISMATCH"}
  end
  state.version = state.version + 1
  -- apply changes from ARGV...
  redis.call("SET", KEYS[1], cjson.encode(state), "EX", 7200)
  return {ok=state.version}
`;
```

---

## 9. Cleanup Strategy

- When match reaches `FINISHED` / `CANCELLED` / `VOIDED`:
  1. Persist final state to PostgreSQL
  2. Delete `habesha:match:{id}:*` keys
  3. Delete `habesha:user:{userId}:active_match` for both players
- Use Redis `EXPIRE` aggressively on live keys
- Optional: nightly job to scan and clean orphaned match keys

---

## 10. Memory Estimation (Rough)

| Item | Approx Size | Notes |
|------|-------------|-------|
| One match state | 3–8 KB | Depends on team size |
| 500 concurrent matches | ~4 MB | Very light |
| Kill switches | < 1 KB | Negligible |
| Presence (10k users) | ~1–2 MB | |

Redis will easily handle thousands of concurrent matches with very low memory.

---

ይህ Redis design ከ PostgreSQL schema (Phase 8) እና ከ Admin Kill Switches (Phase 6) ጋር በጥብቅ የተጣጣመ ነው።

ቀጥሎ የምትፈልገው ካለ ንገረኝ (Lua scripts, connection helper, ወይም ሌላ).
