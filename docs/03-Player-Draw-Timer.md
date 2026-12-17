# Habesha Tender — Phase 3: Player Draw Logic + Timer Management

## 1. Player Pool Strategy

ለ MVP ሁለት አማራጮች አሉ፡

### Option A: Position-based Pools (Recommended)
- ሶስት የተለዩ pools፡ `defenders[]`, `midfielders[]`, `forwards[]`
- ሲቀርብ የሚያስፈልገው position ብቻ ይመረጣል
- አንድ position ሙሉ ከሆነ (ሁለቱም ተጫዋቾች quota ጨርሰው) ከዚያ pool አይመረጥም

### Option B: Single Pool + Filter
- አንድ ትልቅ pool
- ሲቀርብ random ይመረጣል ከዚያ position quota የተሞላ ተጫዋች Auto-Pass ይሆናል

**ለ MVP Option A ይመከራል** ምክንያቱም ጨረታው የበለጠ ትርጉም ያለው ይሆናል።

---

## 2. Player Draw Algorithm

```typescript
function drawNextPlayer(state: AuctionState): void {
  // 1. የትኛው position አሁን ማቅረብ እንዳለበት ውሰን
  const neededPositions = getNeededPositions(state);

  if (neededPositions.length === 0) {
    // ሁሉም ሞልቷል
    goToFinalScoring(state);
    return;
  }

  // 2. Random position ከ needed ውስጥ ምረጥ (ወይም round-robin)
  const position = pickRandom(neededPositions);

  // 3. ከዚያ position pool ውስጥ ገና ያልተሸጡ ተጫዋቾችን አጣራ
  const available = state.remainingPlayers.filter(p => p.position === position);

  if (available.length === 0) {
    // ይህ position አልቋል → ሌላ position ሞክር
    // (በተግባር player pool በቂ መሆን አለበት)
    return drawNextPlayer(state);
  }

  // 4. Random ተጫዋች ምረጥ
  const drawn = pickRandom(available);

  // 5. ከ remaining አስወግድ
  state.remainingPlayers = state.remainingPlayers.filter(p => p.id !== drawn.id);

  // 6. State አዘምን
  state.currentPlayer = drawn;
  state.currentBid = 0;
  state.highestBidderId = null;
  state.bidTimerEndsAt = Date.now() + 15_000; // 15 ሰከንድ
  state.status = "AUCTION_ACTIVE";

  // 7. ለ clients ላክ
  emitToMatch(state.matchId, "player:drawn", {
    player: drawn,
    timerEndsAt: state.bidTimerEndsAt,
    currentBid: 0
  });
}

function getNeededPositions(state: AuctionState): ("DEF" | "MID" | "FWD")[] {
  const needed: ("DEF" | "MID" | "FWD")[] = [];

  const max = { DEF: 3, MID: 2, FWD: 1 };

  for (const pos of ["DEF", "MID", "FWD"] as const) {
    // ቢያንስ አንድ ተጫዋች አሁንም ይህን position መግዛት ይችላል?
    const canStillBuy = Object.values(state.players).some(
      p => p.team[pos].length < max[pos]
    );
    if (canStillBuy) {
      needed.push(pos);
    }
  }
  return needed;
}
```

---

## 3. Timer Management

### Server-side Timer

```typescript
class AuctionTimer {
  private timers = new Map<string, NodeJS.Timeout>();

  start(matchId: string, endsAt: number, onExpire: () => void) {
    this.clear(matchId);

    const delay = Math.max(0, endsAt - Date.now());
    const timeout = setTimeout(() => {
      onExpire();
      this.timers.delete(matchId);
    }, delay);

    this.timers.set(matchId, timeout);
  }

  clear(matchId: string) {
    const t = this.timers.get(matchId);
    if (t) {
      clearTimeout(t);
      this.timers.delete(matchId);
    }
  }

  // Bid ሲደረግ timer እንደገና 15 ሰከንድ ያድሳል
  refresh(matchId: string, onExpire: () => void) {
    const newEndsAt = Date.now() + 15_000;
    this.start(matchId, newEndsAt, onExpire);
    return newEndsAt;
  }
}
```

### When Timer Expires

```typescript
function onBidTimerExpired(state: AuctionState): void {
  if (state.status !== "AUCTION_ACTIVE") return;

  if (state.highestBidderId && state.currentBid > 0) {
    // የመጨረሻው bidder ይገዛል
    sellPlayer(state);
  } else {
    // ማንም አልጨረተም → ተጫዋቹ ይተላለፋል (pass)
    // ወይም ዝቅተኛ ዋጋ 1 ብሎ ለ random / ለ መጀመሪያ bidder
    // ለ MVP: ተጫዋቹን ወደ pool መመለስ ወይም auto-pass
    passCurrentPlayer(state);
  }
}

function passCurrentPlayer(state: AuctionState): void {
  // ተጫዋቹን ወደ remaining መመለስ (optional)
  // ወይም ሙሉ በሙሉ ማስወገድ
  state.currentPlayer = null;
  state.currentBid = 0;
  state.highestBidderId = null;

  drawNextPlayer(state);
}
```

---

## 4. Bid Placement Flow (Server)

```typescript
function placeBid(state: AuctionState, userId: string, amount: number): Result {
  const user = state.players[userId];
  if (!user || !state.currentPlayer) {
    return { success: false, error: "INVALID_STATE" };
  }

  if (!canUserBid(user, amount, state.currentPlayer, state.currentBid)) {
    return { success: false, error: "BID_NOT_ALLOWED" };
  }

  // Bid ተቀበል
  state.currentBid = amount;
  state.highestBidderId = userId;

  // Timer አድስ
  state.bidTimerEndsAt = timerManager.refresh(state.matchId, () => {
    onBidTimerExpired(state);
  });

  // Broadcast
  emitToMatch(state.matchId, "bid:updated", {
    amount,
    bidderId: userId,
    timerEndsAt: state.bidTimerEndsAt
  });

  return { success: true };
}
```

---

## 5. Agree Logic

```typescript
function agreeToBid(state: AuctionState, userId: string): Result {
  // Agree የሚችለው highest bidder ያልሆነው ብቻ ነው
  if (state.highestBidderId === userId) {
    return { success: false, error: "CANNOT_AGREE_OWN_BID" };
  }

  if (!state.highestBidderId || state.currentBid === 0) {
    return { success: false, error: "NO_ACTIVE_BID" };
  }

  // Timer አቁም
  timerManager.clear(state.matchId);

  // ሻጭ
  sellPlayer(state);

  return { success: true };
}
```

---

## 6. Initial Player Pool Setup

ጨዋታ ሲጀመር፡

```typescript
function initializeMatch(matchId: string, player1: User, player2: User, entryFee: number) {
  const allPlayers = loadPlayerPool(); // ከ DB

  // Shuffle
  const shuffled = shuffle(allPlayers);

  const state: AuctionState = {
    matchId,
    status: "AUCTION_ACTIVE",
    currentPlayer: null,
    currentBid: 0,
    highestBidderId: null,
    bidTimerEndsAt: 0,
    remainingPlayers: shuffled,
    players: {
      [player1.id]: createMatchPlayer(player1, startingBudget),
      [player2.id]: createMatchPlayer(player2, startingBudget),
    },
    entryFee,
    prizePool: entryFee * 2 * (1 - platformFeePercent / 100),
    platformFeePercent: 10
  };

  // የመጀመሪያ ተጫዋች አቅርብ
  drawNextPlayer(state);

  return state;
}
```
