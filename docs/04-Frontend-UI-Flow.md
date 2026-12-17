# Habesha Tender — Phase 4: Frontend State & UI Flow

## 1. Recommended Frontend Stack

- **Framework:** React + Vite (ወይም Preact ለ ቀለል)
- **Telegram:** `@telegram-apps/sdk-react` ወይም official WebApp script
- **State:** Zustand ወይም React Context + useReducer
- **Realtime:** Socket.IO client
- **UI:** Tailwind CSS + Headless UI / Radix (ለ mobile-first)

---

## 2. Frontend Global State Shape

```typescript
interface FrontendState {
  // Connection
  isConnected: boolean;
  matchId: string | null;

  // Match
  status: GameState;
  me: MatchPlayer | null;
  opponent: MatchPlayer | null;

  // Current Auction
  currentPlayer: Player | null;
  currentBid: number;
  highestBidderId: string | null;
  timerEndsAt: number;
  remainingSeconds: number;

  // UI Helpers
  isMyTurnToAct: boolean;      // እኔ highest bidder ካልሆንኩ
  canIBid: boolean;
  maxBidAllowed: number;
  isPositionLocked: boolean;   // የአሁኑ position quota ሞልቷል

  // Result
  winnerId: string | null;
  finishedReason: string | null;
}
```

---

## 3. Main Screens / Views

### Screen 1: Lobby / Home
- "አዲስ ጨዋታ ፍጠር" ቁልፍ
- Entry Fee ምረጥ (ለምሳሌ 10, 25, 50 Stars)
- "በ Invite Link ግባ"
- የእኔ ስታቲስቲክስ (Wins, Win rate, Balance)

### Screen 2: Waiting for Opponent
- Match ID / Invite Link አሳይ
- "ተጫዋች እየጠበቅን ነው..."
- Cancel ቁልፍ

### Screen 3: Auction Screen (ዋናው)
**Layout (Mobile-first):**

```
┌─────────────────────────────────────┐
│  Habesha Tender          [Budget]   │
│  ቀሪ በጀት፡ 12          Opponent: 9  │
├─────────────────────────────────────┤
│                                     │
│         [Player Photo]              │
│       Virgil van Dijk               │
│         DEF  •  Rating 89           │
│                                     │
│     Current Bid: 4                  │
│     Highest: Opponent               │
│                                     │
│         ⏱  00:12                    │
│                                     │
├─────────────────────────────────────┤
│  Your Team          Opponent Team   │
│  DEF: 1/3           DEF: 2/3        │
│  MID: 0/2           MID: 1/2        │
│  FWD: 0/1           FWD: 0/1        │
├─────────────────────────────────────┤
│  [ - ]  [ Bid: 5 ]  [ + ]           │
│                                     │
│        [   Agree   ]                │
└─────────────────────────────────────┘
```

**ቁልፍ ባህሪያት:**
- Bid amount በ +/- ወይም ቀጥተኛ input
- `maxBidAllowed` ከ Reserve Rule የሚመጣ → ከዚያ በላይ መጨመር አይቻልም
- Position locked ከሆነ Bid እና Agree disabled + "Position Full" መልዕክት
- Timer ቀይ ሲሆን (የመጨረሻ 5 ሰከንድ) ማስጠንቀቂያ

### Screen 4: Player Sold Animation
- አጭር (1.5-2 ሰከንድ) overlay
- "Virgil van Dijk → You (4 coins)" ወይም "→ Opponent"
- ከዚያ ወደ ቀጣይ ተጫዋች

### Screen 5: Result Screen
- አሸናፊ / ተሸናፊ ትልቅ ጽሑፍ
- ሁለቱም ቡድኖች ጎን ለጎን
- Total Rating ንጽጽር
- Remaining Budget
- "Prize: XX Stars" (አሸናፊ ከሆነ)
- "ዳግም ጫወት" / "ወደ Home"

---

## 4. Key UI Interactions

### Bidding
1. ተጫዋች +/- ይጫናል → local preview
2. "Bid" ይጫናል → `bid:place` event ይልካል
3. Server ሲቀበል `bid:updated` ይመጣል → ሁሉም UI ያዘምናል
4. Timer እንደገና 15 ሰከንድ ይጀምራል

### Agree
- ብቻ highest bidder ካልሆነው ተጫዋች ይታያል
- ሲጫን ወዲያውኑ `bid:agree` → Server `player:sold` ያስተላልፋል

### Auto behaviors
- Position quota ሞልቶ ከሆነ → አውቶ "Locked" badge
- Budget + Reserve አለመቻል → Bid disabled + ቀይ ማስጠንቀቂያ

---

## 5. Telegram Mini App Specifics

```typescript
// Init
import { init, viewport, mainButton, backButton } from '@telegram-apps/sdk';

init();
viewport.expand();

// MainButton ምሳሌ (ለ Bid)
mainButton.setText(`Bid ${amount}`);
mainButton.on('click', () => placeBid(amount));
mainButton.show();

// BackButton
backButton.show();
backButton.on('click', () => {
  // Confirm leave
});
```

**Theme:** Telegram theme colors ተጠቀም (`--tg-theme-button-color` ወዘተ)

---

## 6. Optimistic UI vs Server Authority

- Bid ሲደረግ **optimistic update** አትጠቀም (cheat መከላከል)
- Client ሁልጊዜ Server eventን ይጠብቃል
- Local timer countdown ብቻ ነው የሚፈቀደው (visual only)

---

## 7. Loading & Error States

- Connecting...
- Reconnecting... (ቢጫ banner)
- "ተጫዋች ወጥቷል" → ጨዋታ ይሰረዛል ወይም win ይሰጣል
- Network error → retry button
