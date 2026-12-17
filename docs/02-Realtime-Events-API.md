# Habesha Tender — Phase 2: Real-time Events + API Endpoints

## 1. Real-time Architecture ምክር

ለ Telegram Mini App የሚመከረው አቀራረብ፡

**Option A (Recommended for MVP):**  
- Backend: Node.js + Socket.IO ወይም native WebSocket
- Database: Redis (ለ live state) + PostgreSQL (ለ persistent data)
- Frontend: Telegram WebApp + Socket.IO client

**Option B (ቀላል):**  
- Long Polling + Telegram Bot API updates (ለ ትንሽ traffic)

**Option C:**  
- Supabase Realtime ወይም Firebase Realtime Database

ከዚህ በታች **WebSocket + REST** hybrid አቀራረብ እናሳያለን።

---

## 2. WebSocket Events (Server → Client)

| Event Name              | Payload                                      | መቼ ይላካል                          |
|-------------------------|----------------------------------------------|-------------------------------------|
| `match:joined`          | `{ matchId, players, status }`              | ተጫዋች ሲገባ                         |
| `auction:started`       | `{ matchId, firstPlayer, timerEndsAt }`     | ጨረታ ሲጀምር                         |
| `player:drawn`          | `{ player, timerEndsAt, currentBid: 0 }`    | አዲስ ተጫዋች ሲቀርብ                   |
| `bid:updated`           | `{ amount, bidderId, timerEndsAt }`         | አዲስ bid ሲደረግ                      |
| `player:sold`           | `{ player, buyerId, price, teams }`         | ተጫዋች ሲሸጥ                         |
| `player:locked`         | `{ userId, position }`                      | አንድ ተጫዋች position quota ሲሞላ      |
| `timer:tick`            | `{ remainingSeconds }`                      | በየ ሰከንዱ (optional)                |
| `match:finished`        | `{ winnerId, reason, finalTeams, ratings }` | ጨዋታ ሲያልቅ                         |
| `error`                 | `{ code, message }`                         | ስህተት ሲከሰት                         |

---

## 3. Client → Server Events

| Event Name         | Payload                          | Validation (Server-side)                  |
|--------------------|----------------------------------|-------------------------------------------|
| `bid:place`        | `{ amount }`                     | `canUserBid()` + amount > currentBid     |
| `bid:agree`        | `{}`                             | ብቻ highest bidder ካልሆነው ተጫዋች         |
| `match:ready`      | `{}`                             | ተጫዋች ዝግጁ መሆኑን ያሳያል                   |
| `match:leave`      | `{}`                             | ጨዋታው ከመጀመሩ በፊት ብቻ                   |

---

## 4. REST API Endpoints

### Match Management

```
POST   /api/match/create
Body:  { entryFee: number }
Response: { matchId, inviteLink }

POST   /api/match/join
Body:  { matchId }
Response: { matchId, status, players }

GET    /api/match/:matchId
Response: { full AuctionState (public view) }

POST   /api/match/:matchId/start
(Only host or when both ready)
```

### Players Pool

```
GET    /api/players
Query: ?position=DEF|MID|FWD
Response: Player[]

GET    /api/players/random
Query: ?position=DEF|MID|FWD&exclude=id1,id2
Response: Player
```

### User & Wallet (Prize related)

```
GET    /api/user/me
Response: { telegramId, balance, stats }

POST   /api/wallet/deposit   (Telegram Stars / external)
POST   /api/wallet/withdraw
```

---

## 5. Recommended Room Structure (Socket.IO)

```typescript
// ሁሉም events በ match room ውስጥ ይሆናሉ
socket.join(`match:${matchId}`);

// Server emits
io.to(`match:${matchId}`).emit("bid:updated", payload);

// Private message (ለ አንድ ተጫዋች ብቻ)
io.to(socketId).emit("error", { code: "INSUFFICIENT_BUDGET", message: "..." });
```

---

## 6. Timer Synchronization

- Server ብቻ `bidTimerEndsAt` (Unix timestamp) ያስተዳድራል።
- Client የራሱን countdown ያሳያል ነገር ግን **Server time** ነው እውነተኛው።
- Client ሲገባ `serverTime` + `timerEndsAt` ይላካል → client offset ያሰላል።

```typescript
// Client side example
const offset = serverTime - Date.now();
const remaining = Math.max(0, timerEndsAt - (Date.now() + offset));
```

---

## 7. Reconnection Handling

ተጫዋች ኢንተርኔት ሲቋረጥና ሲመለስ፡

1. Client `match:rejoin` ከ `matchId` ጋር ይልካል።
2. Server የአሁኑን ሙሉ `AuctionState` ይልካል።
3. Client UIን ከ state ጋር ያመሳስላል።
