import { useEffect, useState, useRef } from "react";
import { io, Socket } from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3001";
const ADMIN_KEY = "habesha2026";

type Screen =
  | "lobby"
  | "waiting"
  | "auction"
  | "wallet"
  | "deposit"
  | "withdraw"
  | "squad"
  | "leaderboard"
  | "rules"
  | "admin"
  | "admin-deposits"
  | "admin-withdrawals"
  | "admin-kills";

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [userId, setUserId] = useState("guest");
  const [screen, setScreen] = useState<Screen>("lobby");
  const [balance, setBalance] = useState(0);
  const [selectedTier, setSelectedTier] = useState<"starter" | "standard" | "vip">("starter");
  const [matchId, setMatchId] = useState<string | null>(null);
  const [opponent, setOpponent] = useState<any>(null);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [timedOut, setTimedOut] = useState(false);
  const timerRef = useRef<any>(null);

  // Deposit form
  const [depMethod, setDepMethod] = useState<"telebirr" | "cbe">("telebirr");
  const [depAmount, setDepAmount] = useState("");
  const [depRef, setDepRef] = useState("");
  const [depMsg, setDepMsg] = useState("");
  const [depLoading, setDepLoading] = useState(false);

  // Withdraw form
  const [wdMethod, setWdMethod] = useState<"telebirr" | "cbe">("telebirr");
  const [wdAmount, setWdAmount] = useState("");
  const [wdAccount, setWdAccount] = useState("");
  const [wdMsg, setWdMsg] = useState("");
  const [wdLoading, setWdLoading] = useState(false);

  // Admin
  const [adminKey, setAdminKey] = useState("");
  const [adminAuthed, setAdminAuthed] = useState(false);
  const [pendingDeposits, setPendingDeposits] = useState<any[]>([]);
  const [pendingWithdrawals, setPendingWithdrawals] = useState<any[]>([]);
  const [killSwitches, setKillSwitches] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      try {
        tg.setHeaderColor("#0f172a");
        tg.setBackgroundColor("#0f172a");
      } catch {}
      const u = tg.initDataUnsafe?.user;
      setUser(u || null);
      if (u?.id) setUserId(String(u.id));
    } else {
      setUserId("guest_" + Math.random().toString(36).slice(2, 8));
    }

    const newSocket = io(BACKEND_URL, { transports: ["websocket", "polling"] });
    newSocket.on("connect", () => setConnected(true));
    newSocket.on("disconnect", () => setConnected(false));
    newSocket.on("match:found", (data: any) => {
      clearInterval(timerRef.current);
      setMatchId(data.matchId);
      setOpponent(data.opponent);
      setTimedOut(false);
      setScreen("auction");
    });
    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
      clearInterval(timerRef.current);
    };
  }, []);

  // Fetch balance
  useEffect(() => {
    if (!userId || userId === "guest") return;
    fetch(`${BACKEND_URL}/api/wallet/balance/${userId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setBalance(d.balance);
      })
      .catch(() => {});
  }, [userId, screen]);

  const tiers = [
    { id: "starter", name: "Starter", entry: 10, estWin: 18 },
    { id: "standard", name: "Standard", entry: 50, estWin: 90 },
    { id: "vip", name: "VIP", entry: 200, estWin: 360 },
  ];

  const startMatchmaking = () => {
    if (!socket || !connected) {
      alert("Backend አልተገናኘም");
      return;
    }
    setTimedOut(false);
    setWaitSeconds(0);
    setScreen("waiting");
    socket.emit("queue:join", {
      room: selectedTier,
      userId,
      telegramId: user?.id,
      firstName: user?.first_name || "Player",
    });
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setWaitSeconds((s) => {
        if (s >= 19) {
          clearInterval(timerRef.current);
          setTimedOut(true);
          socket.emit("queue:leave");
          return s;
        }
        return s + 1;
      });
    }, 1000);
  };

  const cancelWaiting = () => {
    clearInterval(timerRef.current);
    socket?.emit("queue:leave");
    setScreen("lobby");
    setTimedOut(false);
  };

  // ===== DEPOSIT =====
  const submitDeposit = async () => {
    setDepMsg("");
    setDepLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/wallet/deposit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          method: depMethod,
          amount: Number(depAmount),
          referenceNumber: depRef,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setDepMsg("✅ ጥያቄህ ተልኳል። Admin እስኪያረጋግጥ ይጠብቁ።");
        setDepAmount("");
        setDepRef("");
      } else {
        const errors: any = {
          DUPLICATE_REFERENCE: "ይህ Reference ቁጥር ከዚህ በፊት ተጠቅሟል",
          DEPOSITS_PAUSED: "Deposit ለጊዜው ዝግ ነው",
          MIN_AMOUNT_10: "ዝቅተኛ መጠን 10★ ነው",
          MISSING_FIELDS: "ሁሉንም መስኮች ሙላ",
        };
        setDepMsg("❌ " + (errors[data.error] || data.error));
      }
    } catch {
      setDepMsg("❌ ኔትወርክ ስህተት");
    }
    setDepLoading(false);
  };

  // ===== WITHDRAW =====
  const submitWithdraw = async () => {
    setWdMsg("");
    setWdLoading(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/wallet/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId,
          method: wdMethod,
          amount: Number(wdAmount),
          accountNumber: wdAccount,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setWdMsg("✅ የማውጣት ጥያቄ ተልኳል።");
        setBalance((b) => b - Number(wdAmount));
        setWdAmount("");
        setWdAccount("");
      } else {
        const errors: any = {
          INSUFFICIENT_BALANCE: "በቂ ቀሪ ሂሳብ የለም",
          WITHDRAWALS_PAUSED: "Withdrawal ለጊዜው ዝግ ነው",
          MIN_WITHDRAWAL_50: "ዝቅተኛ መጠን 50★ ነው",
          WALLET_FROZEN: "ኪስ ቦርሳህ ተቀዘቀዘ",
        };
        setWdMsg("❌ " + (errors[data.error] || data.error));
      }
    } catch {
      setWdMsg("❌ ኔትወርክ ስህተት");
    }
    setWdLoading(false);
  };

  // ===== ADMIN =====
  const loginAdmin = () => {
    if (adminKey === ADMIN_KEY) {
      setAdminAuthed(true);
      loadAdminData();
    } else {
      alert("የተሳሳተ Admin Key");
    }
  };

  const loadAdminData = async () => {
    const headers = { "x-admin-key": ADMIN_KEY };
    try {
      const [s, d, w, k] = await Promise.all([
        fetch(`${BACKEND_URL}/api/admin/stats`, { headers }).then((r) => r.json()),
        fetch(`${BACKEND_URL}/api/admin/deposits?status=pending`, { headers }).then((r) => r.json()),
        fetch(`${BACKEND_URL}/api/admin/withdrawals?status=pending`, { headers }).then((r) => r.json()),
        fetch(`${BACKEND_URL}/api/admin/kill-switches`, { headers }).then((r) => r.json()),
      ]);
      if (s.success) setStats(s.stats);
      if (d.success) setPendingDeposits(d.deposits);
      if (w.success) setPendingWithdrawals(w.withdrawals);
      if (k.success) setKillSwitches(k.switches);
    } catch (e) {
      console.error(e);
    }
  };

  const approveDep = async (id: string) => {
    await fetch(`${BACKEND_URL}/api/admin/deposits/${id}/approve`, {
      method: "POST",
      headers: { "x-admin-key": ADMIN_KEY, "Content-Type": "application/json" },
    });
    loadAdminData();
  };

  const rejectDep = async (id: string) => {
    const reason = prompt("ምክንያት:") || "Rejected";
    await fetch(`${BACKEND_URL}/api/admin/deposits/${id}/reject`, {
      method: "POST",
      headers: { "x-admin-key": ADMIN_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    loadAdminData();
  };

  const completeWd = async (id: string) => {
    await fetch(`${BACKEND_URL}/api/admin/withdrawals/${id}/complete`, {
      method: "POST",
      headers: { "x-admin-key": ADMIN_KEY, "Content-Type": "application/json" },
    });
    loadAdminData();
  };

  const rejectWd = async (id: string) => {
    const reason = prompt("ምክንያት:") || "Rejected";
    await fetch(`${BACKEND_URL}/api/admin/withdrawals/${id}/reject`, {
      method: "POST",
      headers: { "x-admin-key": ADMIN_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    loadAdminData();
  };

  const toggleKill = async (type: string, current: boolean) => {
    const reason = current ? "" : prompt("ምክንያት (optional):") || "Admin action";
    await fetch(`${BACKEND_URL}/api/admin/kill-switches/${type}`, {
      method: "POST",
      headers: { "x-admin-key": ADMIN_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ active: !current, reason }),
    });
    loadAdminData();
  };

  // ========== UI COMPONENTS ==========
  const Header = () => (
    <div className="flex items-center justify-between px-4 py-3 bg-slate-900/80 backdrop-blur sticky top-0 z-50 border-b border-slate-800">
      <div className="flex items-center gap-2" onClick={() => setScreen("lobby")}>
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 via-yellow-400 to-red-500 flex items-center justify-center shadow-lg cursor-pointer">
          <span className="text-slate-900 font-black text-sm">HT</span>
        </div>
        <div>
          <h1 className="text-sm font-bold tracking-wide text-white leading-none">HABESHA TENDER</h1>
          <p className="text-[10px] text-slate-400 leading-none mt-0.5">1v1 Live Auction</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-400" : "bg-red-400"}`} />
        <button onClick={() => setScreen("wallet")} className="flex items-center gap-1.5 bg-slate-800 px-3 py-1.5 rounded-full">
          <span className="text-yellow-400 text-xs">★</span>
          <span className="text-sm font-semibold">{balance}</span>
        </button>
        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-medium">
          {user?.first_name?.[0] || "U"}
        </div>
      </div>
    </div>
  );

  const BottomNav = () => (
    <div className="fixed bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-2 py-2 z-50">
      <div className="flex justify-around max-w-md mx-auto">
        {[
          { id: "lobby", label: "ጨዋታ", icon: "⚽" },
          { id: "squad", label: "ቡድኔ", icon: "👥" },
          { id: "leaderboard", label: "ደረጃ", icon: "🏆" },
          { id: "wallet", label: "ኪስ", icon: "💰" },
          { id: "rules", label: "ህግ", icon: "📋" },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setScreen(item.id as Screen)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 ${screen === item.id ? "text-emerald-400" : "text-slate-400"}`}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="text-[10px]">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  // LOBBY
  const LobbyScreen = () => (
    <div className="px-4 pb-24 pt-4 space-y-5">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 p-5">
        <p className="text-xs text-emerald-400 font-medium mb-1">LIVE AUCTION</p>
        <h2 className="text-xl font-bold mb-1">1v1 Live Auction</h2>
        <p className="text-sm text-slate-400 mb-4">ቡድን ገንብተህ ተፎካካሪህን አሸንፍ</p>
        <div className="flex gap-2 text-[11px] text-slate-300 mb-5">
          <span className="bg-slate-700 px-2 py-0.5 rounded">3-2-1</span>
          <span className="bg-slate-700 px-2 py-0.5 rounded">6 Players</span>
          <span className="bg-slate-700 px-2 py-0.5 rounded">15s Bid</span>
        </div>
        <button onClick={startMatchmaking} className="w-full py-3.5 rounded-xl font-bold text-slate-900 bg-gradient-to-r from-emerald-400 to-emerald-500 active:scale-[0.98]">
          አዲስ ጨዋታ ጀምር
        </button>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-3">የመግቢያ እርከን</h3>
        <div className="grid grid-cols-3 gap-2.5">
          {tiers.map((t) => (
            <button
              key={t.id}
              onClick={() => setSelectedTier(t.id as any)}
              className={`p-3 rounded-xl border text-left ${selectedTier === t.id ? "border-emerald-500 bg-emerald-500/10" : "border-slate-700 bg-slate-800/50"}`}
            >
              <p className="text-xs text-slate-400">{t.name}</p>
              <p className="text-lg font-bold">{t.entry}★</p>
              <p className="text-[10px] text-emerald-400">Win ~{t.estWin}★</p>
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between bg-slate-800/80 rounded-xl p-3.5 border border-slate-700">
        <div>
          <p className="text-xs text-slate-400">ቀሪ ሂሳብ</p>
          <p className="text-lg font-bold text-yellow-400">{balance} ★</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setScreen("deposit")} className="px-3 py-1.5 bg-emerald-600 text-xs rounded-lg">+ Deposit</button>
          <button onClick={() => setScreen("withdraw")} className="px-3 py-1.5 bg-slate-700 text-xs rounded-lg">Withdraw</button>
        </div>
      </div>
      {/* Hidden admin entry */}
      <button onClick={() => setScreen("admin")} className="text-[10px] text-slate-600 w-full text-center mt-4">
        admin
      </button>
    </div>
  );

  // WAITING
  const WaitingScreen = () =>
    timedOut ? (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
        <p className="text-4xl mb-4">😕</p>
        <h2 className="text-lg font-semibold mb-1">ተፎካካሪ አልተገኘም</h2>
        <p className="text-sm text-slate-400 mb-6">እንደገና ሞክር</p>
        <button onClick={startMatchmaking} className="w-full max-w-xs py-3 bg-emerald-600 rounded-xl mb-3">እንደገና ሞክር</button>
        <button onClick={cancelWaiting} className="text-sm text-slate-400 underline">ተመለስ</button>
      </div>
    ) : (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
        <div className="w-16 h-16 rounded-full border-4 border-emerald-500/30 border-t-emerald-400 animate-spin mb-6" />
        <h2 className="text-lg font-semibold mb-1">ተፎካካሪ እየጠበቅን ነው...</h2>
        <p className="text-xs text-slate-500 mb-6">{waitSeconds}s / 20s</p>
        <button onClick={cancelWaiting} className="text-sm text-slate-400 underline">ሰርዝ</button>
      </div>
    );

  // DEPOSIT
  const DepositScreen = () => (
    <div className="px-4 pb-24 pt-4 space-y-4">
      <button onClick={() => setScreen("wallet")} className="text-sm text-slate-400">← ተመለስ</button>
      <h2 className="text-xl font-bold">Deposit</h2>
      <div className="space-y-3">
        <div>
          <label className="text-xs text-slate-400">ዘዴ</label>
          <div className="flex gap-2 mt-1">
            {(["telebirr", "cbe"] as const).map((m) => (
              <button key={m} onClick={() => setDepMethod(m)} className={`flex-1 py-2.5 rounded-lg text-sm capitalize ${depMethod === m ? "bg-emerald-600" : "bg-slate-800"}`}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs text-slate-400">መጠን (★)</label>
          <input type="number" value={depAmount} onChange={(e) => setDepAmount(e.target.value)} placeholder="ለምሳሌ 100" className="w-full mt-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-white" />
        </div>
        <div>
          <label className="text-xs text-slate-400">Transaction / Reference Number</label>
          <input type="text" value={depRef} onChange={(e) => setDepRef(e.target.value)} placeholder="ከ Telebirr ወይም CBE" className="w-full mt-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-white" />
        </div>
        {depMsg && <p className="text-sm">{depMsg}</p>}
        <button onClick={submitDeposit} disabled={depLoading} className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-medium disabled:opacity-50">
          {depLoading ? "በሂደት ላይ..." : "Deposit አስገባ"}
        </button>
        <p className="text-xs text-slate-500 text-center">ከላከህ በኋላ Admin ያረጋግጣል። ቀሪ ሂሳብህ ይጨምራል።</p>
      </div>
    </div>
  );

  // WITHDRAW
  const WithdrawScreen = () => (
    <div className="px-4 pb-24 pt-4 space-y-4">
      <button onClick={() => setScreen("wallet")} className="text-sm text-slate-400">← ተመለስ</button>
      <h2 className="text-xl font-bold">Withdraw</h2>
      <p className="text-sm text-slate-400">ቀሪ፡ {balance} ★</p>
      <div className="space-y-3">
        <div>
          <label className="text-xs text-slate-400">ዘዴ</label>
          <div className="flex gap-2 mt-1">
            {(["telebirr", "cbe"] as const).map((m) => (
              <button key={m} onClick={() => setWdMethod(m)} className={`flex-1 py-2.5 rounded-lg text-sm capitalize ${wdMethod === m ? "bg-emerald-600" : "bg-slate-800"}`}>
                {m}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="text-xs text-slate-400">መጠን (★) — ዝቅተኛ 50</label>
          <input type="number" value={wdAmount} onChange={(e) => setWdAmount(e.target.value)} placeholder="50" className="w-full mt-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-white" />
        </div>
        <div>
          <label className="text-xs text-slate-400">ስልክ / Account Number</label>
          <input type="text" value={wdAccount} onChange={(e) => setWdAccount(e.target.value)} placeholder="09xxxxxxxx" className="w-full mt-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-white" />
        </div>
        {wdMsg && <p className="text-sm">{wdMsg}</p>}
        <button onClick={submitWithdraw} disabled={wdLoading} className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-medium disabled:opacity-50">
          {wdLoading ? "በሂደት ላይ..." : "Withdraw ጠይቅ"}
        </button>
      </div>
    </div>
  );

  // WALLET
  const WalletScreen = () => (
    <div className="px-4 pb-24 pt-4 space-y-5">
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-5 border border-slate-700 text-center">
        <p className="text-sm text-slate-400 mb-1">ጠቅላላ ቀሪ ሂሳብ</p>
        <p className="text-4xl font-bold text-yellow-400 mb-4">{balance} ★</p>
        <div className="flex gap-3">
          <button onClick={() => setScreen("deposit")} className="flex-1 py-3 bg-emerald-600 rounded-xl font-medium">+ Deposit</button>
          <button onClick={() => setScreen("withdraw")} className="flex-1 py-3 bg-slate-700 rounded-xl font-medium">Withdraw</button>
        </div>
      </div>
      <div className="flex gap-3 text-xs text-slate-400">
        <span className="bg-slate-800 px-2.5 py-1 rounded-md border border-slate-700">Telebirr</span>
        <span className="bg-slate-800 px-2.5 py-1 rounded-md border border-slate-700">CBE</span>
      </div>
    </div>
  );

  // ADMIN LOGIN
  const AdminLogin = () => (
    <div className="px-4 pt-8 space-y-4 max-w-sm mx-auto">
      <h2 className="text-xl font-bold text-center">Admin Panel</h2>
      <input
        type="password"
        value={adminKey}
        onChange={(e) => setAdminKey(e.target.value)}
        placeholder="Admin Key"
        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5"
      />
      <button onClick={loginAdmin} className="w-full py-3 bg-red-600 rounded-xl font-medium">Login</button>
      <button onClick={() => setScreen("lobby")} className="w-full text-sm text-slate-400">ተመለስ</button>
    </div>
  );

  // ADMIN DASHBOARD
  const AdminDashboard = () => (
    <div className="px-4 pb-8 pt-4 space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold">Admin</h2>
        <button onClick={() => { setAdminAuthed(false); setScreen("lobby"); }} className="text-sm text-slate-400">Logout</button>
      </div>
      {stats && (
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-slate-800 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-yellow-400">{stats.pendingDeposits}</p>
            <p className="text-xs text-slate-400">Pending Deposits</p>
          </div>
          <div className="bg-slate-800 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-blue-400">{stats.pendingWithdrawals}</p>
            <p className="text-xs text-slate-400">Pending Withdrawals</p>
          </div>
        </div>
      )}
      <div className="space-y-2">
        <button onClick={() => { setScreen("admin-deposits"); loadAdminData(); }} className="w-full py-3 bg-slate-800 rounded-xl text-left px-4">
          📥 Pending Deposits ({pendingDeposits.length})
        </button>
        <button onClick={() => { setScreen("admin-withdrawals"); loadAdminData(); }} className="w-full py-3 bg-slate-800 rounded-xl text-left px-4">
          📤 Pending Withdrawals ({pendingWithdrawals.length})
        </button>
        <button onClick={() => { setScreen("admin-kills"); loadAdminData(); }} className="w-full py-3 bg-slate-800 rounded-xl text-left px-4">
          🚨 Kill Switches
        </button>
      </div>
    </div>
  );

  const AdminDeposits = () => (
    <div className="px-4 pb-8 pt-4 space-y-3">
      <button onClick={() => setScreen("admin")} className="text-sm text-slate-400">← Admin</button>
      <h2 className="text-lg font-bold">Pending Deposits</h2>
      {pendingDeposits.length === 0 && <p className="text-slate-400 text-sm">ምንም የለም</p>}
      {pendingDeposits.map((d) => (
        <div key={d.id} className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <div className="flex justify-between text-sm mb-2">
            <span className="font-medium">{d.amount}★</span>
            <span className="text-slate-400 uppercase">{d.method}</span>
          </div>
          <p className="text-xs text-slate-400 mb-1">User: {d.userId}</p>
          <p className="text-xs text-slate-400 mb-3">Ref: {d.referenceNumber}</p>
          <div className="flex gap-2">
            <button onClick={() => approveDep(d.id)} className="flex-1 py-2 bg-emerald-600 rounded-lg text-sm">Approve</button>
            <button onClick={() => rejectDep(d.id)} className="flex-1 py-2 bg-red-600/80 rounded-lg text-sm">Reject</button>
          </div>
        </div>
      ))}
    </div>
  );

  const AdminWithdrawals = () => (
    <div className="px-4 pb-8 pt-4 space-y-3">
      <button onClick={() => setScreen("admin")} className="text-sm text-slate-400">← Admin</button>
      <h2 className="text-lg font-bold">Pending Withdrawals</h2>
      {pendingWithdrawals.length === 0 && <p className="text-slate-400 text-sm">ምንም የለም</p>}
      {pendingWithdrawals.map((w) => (
        <div key={w.id} className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <div className="flex justify-between text-sm mb-2">
            <span className="font-medium">{w.amount}★</span>
            <span className="text-slate-400 uppercase">{w.method}</span>
          </div>
          <p className="text-xs text-slate-400 mb-1">User: {w.userId}</p>
          <p className="text-xs text-slate-400 mb-3">Account: {w.accountNumber}</p>
          <div className="flex gap-2">
            <button onClick={() => completeWd(w.id)} className="flex-1 py-2 bg-emerald-600 rounded-lg text-sm">Complete</button>
            <button onClick={() => rejectWd(w.id)} className="flex-1 py-2 bg-red-600/80 rounded-lg text-sm">Reject</button>
          </div>
        </div>
      ))}
    </div>
  );

  const AdminKills = () => (
    <div className="px-4 pb-8 pt-4 space-y-3">
      <button onClick={() => setScreen("admin")} className="text-sm text-slate-400">← Admin</button>
      <h2 className="text-lg font-bold">Kill Switches</h2>
      {killSwitches.map((k) => (
        <div key={k.type} className="flex items-center justify-between bg-slate-800 rounded-xl p-4 border border-slate-700">
          <div>
            <p className="font-medium text-sm">{k.type.replace(/_/g, " ")}</p>
            {k.reason && <p className="text-xs text-slate-400">{k.reason}</p>}
          </div>
          <button
            onClick={() => toggleKill(k.type, k.isActive)}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium ${k.isActive ? "bg-red-600" : "bg-slate-600"}`}
          >
            {k.isActive ? "ON" : "OFF"}
          </button>
        </div>
      ))}
    </div>
  );

  const AuctionScreen = () => (
    <div className="px-4 pt-4 space-y-4">
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-center">
        <p className="text-emerald-400 text-sm">✓ Match Found</p>
        <p className="font-semibold mt-1">vs {opponent?.firstName || "Opponent"}</p>
      </div>
      <div className="bg-slate-800 rounded-xl p-6 text-center">
        <p className="text-4xl mb-3">🏟️</p>
        <p className="text-sm text-slate-400 mb-4">Auction logic በቅርቡ</p>
        <button onClick={() => setScreen("lobby")} className="px-6 py-2 bg-slate-700 rounded-lg text-sm">Lobby</button>
      </div>
    </div>
  );

  const Placeholder = ({ title }: { title: string }) => (
    <div className="flex flex-col items-center justify-center min-h-[50vh] text-center">
      <p className="text-4xl mb-3">🚧</p>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-slate-400">በቅርቡ</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white max-w-lg mx-auto relative">
      {!screen.startsWith("admin") && <Header />}
      {screen === "lobby" && <LobbyScreen />}
      {screen === "waiting" && <WaitingScreen />}
      {screen === "auction" && <AuctionScreen />}
      {screen === "wallet" && <WalletScreen />}
      {screen === "deposit" && <DepositScreen />}
      {screen === "withdraw" && <WithdrawScreen />}
      {screen === "squad" && <Placeholder title="ቡድኔ" />}
      {screen === "leaderboard" && <Placeholder title="ደረጃ" />}
      {screen === "rules" && <Placeholder title="ህጎች" />}
      {screen === "admin" && !adminAuthed && <AdminLogin />}
      {screen === "admin" && adminAuthed && <AdminDashboard />}
      {screen === "admin-deposits" && adminAuthed && <AdminDeposits />}
      {screen === "admin-withdrawals" && adminAuthed && <AdminWithdrawals />}
      {screen === "admin-kills" && adminAuthed && <AdminKills />}
      {["lobby", "squad", "leaderboard", "wallet", "rules"].includes(screen) && <BottomNav />}
    </div>
  );
}

export default App;
