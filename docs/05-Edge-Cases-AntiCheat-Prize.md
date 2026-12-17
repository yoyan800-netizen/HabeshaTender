# Habesha Tender — Phase 5: Edge Cases + Anti-cheat + Prize Distribution

## 1. Edge Cases ዝርዝር

| # | Edge Case                                      | እንዴት እንይያዝ                                                                 |
|---|------------------------------------------------|-----------------------------------------------------------------------------|
| 1 | ተጫዋች ጨዋታ ከመጀመሩ በፊት ወጣ               | Match cancel → Entry fee ተመላሽ                                              |
| 2 | ተጫዋች ጨዋታ ላይ እያለ disconnect ሆነ         | 60 ሰከንድ timeout → ተፎካካሪው ያሸንፋል (Disconnect Loss)                      |
| 3 | ሁለቱም ተጫዋቾች በአንድ ጊዜ disconnect          | Match cancel ወይም draw                                                      |
| 4 | Timer ሲያልቅ ማንም bid አላደረገም                 | Current player pass → ቀጣይ ተጫዋች                                            |
| 5 | አንድ position ሙሉ በሙሉ ተሞልቷል               | ያን position ተጫዋች አይቀርብም                                                 |
| 6 | ተጫዋች ባዶ ቦታ አለው ግን budget = 0            | Bankruptcy → ተፎካካሪው ያሸንፋል                                              |
| 7 | ሁለቱም ቡድኖች በአንድ ጊዜ 6 ሞሉ                 | ወዲያውኑ Final Scoring                                                       |
| 8 | Rating እኩል + Remaining budget እኩል           | Highest single player rating → አሁንም እኩል ከሆነ Host ያሸንፋል (ወይም random) |
| 9 | Server restart በጨዋታ መሃል                     | Redis persistence → state recover                                           |
|10 | ተጫዋች በጣም ፈጣን bid ይደጋግማል               | Rate limit (ለምሳሌ በ 300ms አንድ ጊዜ)                                       |

---

## 2. Anti-cheat & Fairness Rules

### Server is the single source of truth
- ሁሉም budget, bid, team composition **Server-side** ብቻ ይቀየራል
- Client የሚልከው request ብቻ ነው፤ validation ሁሉ Server ላይ

### Validation Checklist (በየ bid)

```typescript
function validateBid(state: AuctionState, userId: string, amount: number): string | null {
  if (state.status !== "AUCTION_ACTIVE") return "AUCTION_NOT_ACTIVE";
  if (!state.currentPlayer) return "NO_PLAYER";
  if (amount !== Math.floor(amount) || amount < 1) return "INVALID_AMOUNT";
  if (amount <= state.currentBid) return "BID_TOO_LOW";

  const user = state.players[userId];
  if (!user) return "USER_NOT_IN_MATCH";

  // Position lock
  if (user.team[state.currentPlayer.position].length >= getMaxForPosition(state.currentPlayer.position)) {
    return "POSITION_FULL";
  }

  // Reserve rule
  const maxAllowed = getMaxAllowedBid(user);
  if (amount > maxAllowed) return "EXCEEDS_RESERVE_RULE";

  // Budget
  if (amount > user.budget) return "INSUFFICIENT_BUDGET";

  return null; // valid
}
```

### Additional Protections
- **Rate Limiting:** ተጫዋች በ 400ms ውስጥ ከ አንድ በላይ bid ማድረግ አይችልም
- **Replay Protection:** እያንዳንዱ action `actionId` ወይም timestamp + nonce ይኖረዋል
- **State Hash (optional):** አስፈላጊ ከሆነ client የአሁኑን state hash ያወዳድራል
- **Logging:** ሁሉም bids እና state changes audit log ይቀመጣሉ

---

## 3. Prize Pool & Economy

### Flow
1. ሁለቱም ተጫዋቾች Entry Fee ያስያዛሉ (Telegram Stars ወይም internal balance)
2. ጨዋታ ሲጀመር፡
   ```
   prizePool = (entryFee * 2) * (1 - platformFeePercent / 100)
   platformFee = (entryFee * 2) * (platformFeePercent / 100)
   ```
3. ጨዋታ ሲያልቅ አሸናፊው `prizePool` ይቀበላል
4. ተሸናፊው ምንም አያገኝም

### Recommended Platform Fee
- 5% – 10% (ለ MVP 10% ጥሩ ነው)

### Telegram Stars Integration (ምክር)
- Entry Fee በ Telegram Stars ይከፈላል
- `Telegram.WebApp.openInvoice` ተጠቀም
- Successful payment webhook → match create / join

### Internal Balance (አማራጭ)
- ተጫዋቾች አስቀድመው Stars → internal coins ይቀይራሉ
- Auction Coins የተለየ ነው (ጨዋታ ውስጥ ብቻ)
- Prize በ internal balance ይመለሳል → በኋላ Stars withdraw

---

## 4. Disconnect Policy (ዝርዝር)

```typescript
const DISCONNECT_GRACE_MS = 60_000; // 60 ሰከንድ

function onPlayerDisconnect(state: AuctionState, userId: string) {
  state.players[userId].disconnectedAt = Date.now();

  // Grace period timer
  setTimeout(() => {
    if (state.status === "FINISHED") return;
    if (state.players[userId].disconnectedAt) {
      // አሁንም አልተመለሰም
      state.winnerId = getOpponentId(state, userId);
      state.finishedReason = "opponent_disconnect";
      state.status = "FINISHED";
      emitMatchFinished(state);
    }
  }, DISCONNECT_GRACE_MS);
}

function onPlayerReconnect(state: AuctionState, userId: string) {
  delete state.players[userId].disconnectedAt;
  // ሙሉ state ላክለት
  sendFullState(userId, state);
}
```

---

## 5. Match Cancellation Rules

- **ከመጀመሩ በፊት:** ሁለቱም Entry Fee ተመላሽ
- **ከጀመረ በኋላ አንዱ ከወጣ:** ተፎካካሪው ያሸንፋል + prizePool ይወስዳል
- **ሁለቱም ከወጡ:** prizePool ወደ platform ወይም burn (policy ይወስናል)

---

## 6. Logging & Monitoring Recommendations

የሚከታተሉ Metrics:
- Average match duration
- Average bids per player
- Bankruptcy rate
- Disconnect rate
- Platform fee collected
- Most expensive players (average sold price)

Error tracking: Sentry ወይም ተመሳሳይ

---

## 7. Future-proof Notes (ከ MVP በኋላ)

- 11-a-side (4-3-3 ወይም 3-5-2) ማስፋት → position limits ብቻ መቀየር
- Multi-player auction (3-4 ሰው)
- Spectator mode
- Seasonal player ratings update
- Clan / Team battles
