# Habesha Tender — Phase 1: State Machine + Data Models + Core Logic

## 1. Game State Machine

| State                  | መግለጫ                                                                 | ሊሄድባቸው የሚችሉ Next States                  |
|------------------------|----------------------------------------------------------------------|---------------------------------------------|
| `WAITING_FOR_OPPONENT` | ሁለተኛ ተጫዋች እስኪገባ ድረስ መጠበቅ                                      | `AUCTION_ACTIVE`                            |
| `AUCTION_ACTIVE`       | ጨረታ በሂደት ላይ ነው (ተጫዋች ቀርቧል፣ timer እየሄደ ነው)                   | `PLAYER_SOLD`, `BANKRUPTCY_LOSS`, `FINISHED`|
| `PLAYER_SOLD`          | አንድ ተጫዋች ተሸጧል → ቀጣይ ተጫዋች ማቅረብ ወይም ውጤት ማስላት             | `AUCTION_ACTIVE`, `FINAL_SCORING`           |
| `BANKRUPTCY_LOSS`      | አንድ ተጫዋች ቦታ ማሟላት አልቻለም (በጀት አልቋል) → ጨዋታው ወዲያውኑ ያበቃል | `FINISHED`                                  |
| `FINAL_SCORING`        | ሁለቱም 6-6 ሞልተዋል → Rating ድምር + Tie-breaker                         | `FINISHED`                                  |
| `FINISHED`             | ጨዋታው አልቋል (አሸናፊ ተወስኗል)                                          | -                                           |

### Transition Rules
- ሁለቱም ተጫዋቾች ሲገቡ → `AUCTION_ACTIVE`
- ተጫዋች ሲሸጥ → `PLAYER_SOLD` → ቀጣይ ተጫዋች ካለ `AUCTION_ACTIVE`፣ ሁለቱም 6 ሞልተው ከሆነ `FINAL_SCORING`
- በጀት + Remaining slots አለመቻል ሲታወቅ → `BANKRUPTCY_LOSS` → `FINISHED`
- Rating ሲሰላ → `FINISHED`

---

## 2. Core Data Models

```typescript
// Player (ከ database / static list)
interface Player {
  id: string;
  name: string;
  position: "DEF" | "MID" | "FWD";
  rating: number;          // ዓለም አቀፍ ጥንካሬ ነጥብ
  imageUrl?: string;
}

// User in a match
interface MatchPlayer {
  userId: string;
  telegramId: number;
  budget: number;                 // የቀረ በጀት
  team: {
    DEF: Player[];                // max 3
    MID: Player[];                // max 2
    FWD: Player[];                // max 1
  };
  totalRating: number;            // የቡድኑ ድምር rating (በመጨረሻ ይሰላል)
}

// Current Auction State
interface AuctionState {
  matchId: string;
  status: GameState;
  currentPlayer: Player | null;
  currentBid: number;
  highestBidderId: string | null;
  bidTimerEndsAt: number;         // Unix timestamp
  remainingPlayers: Player[];
  players: {
    [userId: string]: MatchPlayer;
  };
  winnerId?: string;
  finishedReason?: "bankruptcy" | "higher_rating" | "higher_remaining_budget" | "higher_single_player";
  entryFee: number;
  prizePool: number;
  platformFeePercent: number;     // ለምሳሌ 10
}
```

---

## 3. Core Auction Logic (Server-side only)

### A. Minimum Reserve Rule

```typescript
function getMaxAllowedBid(player: MatchPlayer): number {
  const emptySlots = 6 - (player.team.DEF.length + player.team.MID.length + player.team.FWD.length);
  return Math.max(0, player.budget - emptySlots);
}
```

### B. Can this user bid?

```typescript
function canUserBid(
  user: MatchPlayer, 
  amount: number, 
  currentPlayer: Player, 
  currentBid: number
): boolean {
  // 1. Position quota ሙሉ ከሆነ → locked
  if (user.team[currentPlayer.position].length >= getMaxForPosition(currentPlayer.position)) {
    return false;
  }

  // 2. በጀት በቂ መሆን + Reserve rule
  if (amount > getMaxAllowedBid(user)) {
    return false;
  }

  // 3. ከአሁኑ ከፍተኛ bid ከፍ ያለ መሆን አለበት
  return amount > currentBid;
}
```

### C. Position Limits

```typescript
function getMaxForPosition(pos: "DEF" | "MID" | "FWD"): number {
  return { DEF: 3, MID: 2, FWD: 1 }[pos];
}
```

### D. When a player is sold

```typescript
function sellPlayer(state: AuctionState): void {
  if (!state.highestBidderId || !state.currentPlayer) return;

  const buyer = state.players[state.highestBidderId];
  const soldPlayer = state.currentPlayer;

  // Budget ቀንስ
  buyer.budget -= state.currentBid;

  // ወደ ቡድን ጨምር
  buyer.team[soldPlayer.position].push(soldPlayer);

  // ሁኔታ አዘምን
  state.status = "PLAYER_SOLD";

  // ቀጣይ ተጫዋች አቅርብ ወይም ውጤት አስላ
  if (bothTeamsFull(state)) {
    goToFinalScoring(state);
  } else {
    drawNextPlayer(state);
  }
}
```

---

## 4. Win Condition Logic

```typescript
function checkWinConditions(state: AuctionState): void {
  // 1. Bankruptcy check
  for (const user of Object.values(state.players)) {
    const emptySlots = 6 - totalPlayersInTeam(user);
    if (user.budget < emptySlots) {
      state.status = "BANKRUPTCY_LOSS";
      state.winnerId = getOpponentId(state, user.userId);
      state.finishedReason = "bankruptcy";
      state.status = "FINISHED";
      return;
    }
  }

  // 2. ሁለቱም ሙሉ ከሆኑ
  if (bothTeamsFull(state)) {
    calculateFinalWinner(state);
  }
}

function calculateFinalWinner(state: AuctionState): void {
  const players = Object.values(state.players);
  if (players.length !== 2) return;

  const [p1, p2] = players;

  p1.totalRating = sumRatings(p1.team);
  p2.totalRating = sumRatings(p2.team);

  if (p1.totalRating !== p2.totalRating) {
    state.winnerId = p1.totalRating > p2.totalRating ? p1.userId : p2.userId;
    state.finishedReason = "higher_rating";
  } else if (p1.budget !== p2.budget) {
    state.winnerId = p1.budget > p2.budget ? p1.userId : p2.userId;
    state.finishedReason = "higher_remaining_budget";
  } else {
    const p1Max = getHighestPlayerRating(p1);
    const p2Max = getHighestPlayerRating(p2);
    state.winnerId = p1Max >= p2Max ? p1.userId : p2.userId;
    state.finishedReason = "higher_single_player";
  }

  state.status = "FINISHED";
}

function bothTeamsFull(state: AuctionState): boolean {
  return Object.values(state.players).every(p => totalPlayersInTeam(p) === 6);
}

function totalPlayersInTeam(player: MatchPlayer): number {
  return player.team.DEF.length + player.team.MID.length + player.team.FWD.length;
}

function sumRatings(team: MatchPlayer["team"]): number {
  return [...team.DEF, ...team.MID, ...team.FWD].reduce((sum, p) => sum + p.rating, 0);
}

function getHighestPlayerRating(player: MatchPlayer): number {
  const all = [...player.team.DEF, ...player.team.MID, ...player.team.FWD];
  return Math.max(...all.map(p => p.rating), 0);
}
```
