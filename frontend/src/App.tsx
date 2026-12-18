import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3001";

type Screen = "lobby" | "waiting" | "auction" | "result" | "wallet" | "squad" | "leaderboard" | "rules";

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [screen, setScreen] = useState<Screen>("lobby");
  const [balance, setBalance] = useState(0);
  const [selectedTier, setSelectedTier] = useState<"starter" | "standard" | "vip">("starter");

  useEffect(() => {
    const tg = (window as any).Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      tg.setHeaderColor("#0f172a");
      tg.setBackgroundColor("#0f172a");
      setUser(tg.initDataUnsafe?.user || null);
    }

    const newSocket = io(BACKEND_URL, {
      transports: ["websocket", "polling"],
    });

    newSocket.on("connect", () => setConnected(true));
    newSocket.on("disconnect", () => setConnected(false));
    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const tiers = [
    { id: "starter", name: "Starter", entry: 10, estWin: 18 },
    { id: "standard", name: "Standard", entry: 50, estWin: 90 },
    { id: "vip", name: "VIP", entry: 200, estWin: 360 },
  ];

  const createMatch = async () => {
    try {
      const tier = tiers.find((t) => t.id === selectedTier);
      const res = await fetch(`${BACKEND_URL}/api/match/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryFee: tier?.entry || 10, roomSlug: selectedTier }),
      });
      const data = await res.json();
      if (data.success) {
        setScreen("waiting");
        socket?.emit("match:join", {
          matchId: data.matchId,
          userId: user?.id || "guest",
        });
      }
    } catch (err) {
      console.error(err);
      alert("Backend ጋር መገናኘት አልተቻለም። ትንሽ ጠብቅና እንደገና ሞክር።");
    }
  };

  const Header = () => (
    <div className="flex items-center justify-between px-4 py-3 bg-slate-900/80 backdrop-blur sticky top-0 z-50 border-b border-slate-800">
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 via-yellow-400 to-red-500 flex items-center justify-center shadow-lg">
          <span className="text-slate-900 font-black text-sm">HT</span>
        </div>
        <div>
          <h1 className="text-sm font-bold tracking-wide text-white leading-none">HABESHA TENDER</h1>
          <p className="text-[10px] text-slate-400 leading-none mt-0.5">1v1 Live Auction</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={() => setScreen("wallet")}
          className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-full transition"
        >
          <span className="text-yellow-400 text-xs">★</span>
          <span className="text-sm font-semibold">{balance}</span>
        </button>

        <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-xs font-medium overflow-hidden">
          {user?.photo_url ? (
            <img src={user.photo_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <span>{user?.first_name?.[0] || "U"}</span>
          )}
        </div>
      </div>
    </div>
  );

  const BottomNav = () => (
    <div className="fixed bottom-0 left-0 right-0 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-2 py-2 z-50">
      <div className="flex justify-around items-center max-w-md mx-auto">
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
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg transition ${
              screen === item.id ? "text-emerald-400" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="text-[10px] font-medium">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const LobbyScreen = () => (
    <div className="px-4 pb-24 pt-4 space-y-5">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 p-5">
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-500/10 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="relative">
          <p className="text-xs text-emerald-400 font-medium mb-1">LIVE AUCTION</p>
          <h2 className="text-xl font-bold text-white mb-1">1v1 Live Auction</h2>
          <p className="text-sm text-slate-400 mb-4">ቡድን ገንብተህ ተፎካካሪህን አሸንፍ</p>

          <div className="flex items-center gap-2 text-[11px] text-slate-300 mb-5">
            <span className="bg-slate-700 px-2 py-0.5 rounded">3-2-1</span>
            <span className="bg-slate-700 px-2 py-0.5 rounded">6 Players</span>
            <span className="bg-slate-700 px-2 py-0.5 rounded">15s Bid</span>
          </div>

          <button
            onClick={createMatch}
            className="w-full py-3.5 rounded-xl font-bold text-slate-900 bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 transition shadow-lg shadow-emerald-500/20 active:scale-[0.98]"
          >
            አዲስ ጨዋታ ጀምር
          </button>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-3">የመግቢያ እርከን ምረጥ</h3>
        <div className="grid grid-cols-3 gap-2.5">
          {tiers.map((tier) => (
            <button
              key={tier.id}
              onClick={() => setSelectedTier(tier.id as any)}
              className={`relative p-3 rounded-xl border transition text-left ${
                selectedTier === tier.id
                  ? "border-emerald-500 bg-emerald-500/10"
                  : "border-slate-700 bg-slate-800/50 hover:border-slate-600"
              }`}
            >
              {selectedTier === tier.id && (
                <div className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400" />
              )}
              <p className="text-xs text-slate-400 mb-1">{tier.name}</p>
              <p className="text-lg font-bold text-white">{tier.entry}★</p>
              <p className="text-[10px] text-emerald-400 mt-1">Win ~{tier.estWin}★</p>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between bg-slate-800/80 rounded-xl p-3.5 border border-slate-700">
        <div>
          <p className="text-xs text-slate-400">የእኔ ቀሪ ሂሳብ</p>
          <p className="text-lg font-bold text-yellow-400">{balance} ★</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setScreen("wallet")}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-xs font-medium rounded-lg transition"
          >
            + Deposit
          </button>
          <button
            onClick={() => setScreen("wallet")}
            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-xs font-medium rounded-lg transition"
          >
            Withdraw
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 text-xs text-slate-400">
        <span>ይደግፋል:</span>
        <span className="bg-slate-800 px-2.5 py-1 rounded-md border border-slate-700">Telebirr</span>
        <span className="bg-slate-800 px-2.5 py-1 rounded-md border border-slate-700">CBE</span>
      </div>
    </div>
  );

  const WaitingScreen = () => (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
      <div className="relative mb-6">
        <div className="w-16 h-16 rounded-full border-4 border-emerald-500/30 border-t-emerald-400 animate-spin" />
      </div>
      <h2 className="text-lg font-semibold mb-1">ተፎካካሪ እየጠበቅን ነው...</h2>
      <p className="text-sm text-slate-400 mb-6">ብዙም አይቆይም</p>
      <button
        onClick={() => setScreen("lobby")}
        className="text-sm text-slate-400 underline hover:text-white transition"
      >
        ሰርዝና ተመለስ
      </button>
    </div>
  );

  const WalletScreen = () => (
    <div className="px-4 pb-24 pt-4 space-y-5">
      <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-5 border border-slate-700 text-center">
        <p className="text-sm text-slate-400 mb-1">ጠቅላላ ቀሪ ሂሳብ</p>
        <p className="text-4xl font-bold text-yellow-400 mb-4">{balance} ★</p>
        <div className="flex gap-3">
          <button className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-medium transition">
            + Deposit
          </button>
          <button className="flex-1 py-3 bg-slate-700 hover:bg-slate-600 rounded-xl font-medium transition">
            Withdraw
          </button>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-300 mb-3">የክፍያ ዘዴዎች</h3>
        <div className="space-y-2">
          <div className="flex items-center justify-between bg-slate-800 rounded-xl p-4 border border-slate-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-600/20 flex items-center justify-center text-blue-400 font-bold text-sm">
                TB
              </div>
              <div>
                <p className="font-medium">Telebirr</p>
                <p className="text-xs text-slate-400">ፈጣን • ሞባይል</p>
              </div>
            </div>
            <span className="text-xs text-emerald-400">Active</span>
          </div>
          <div className="flex items-center justify-between bg-slate-800 rounded-xl p-4 border border-slate-700">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-400 font-bold text-sm">
                CBE
              </div>
              <div>
                <p className="font-medium">Commercial Bank</p>
                <p className="text-xs text-slate-400">ለከፍተኛ መጠን</p>
              </div>
            </div>
            <span className="text-xs text-emerald-400">Active</span>
          </div>
        </div>
      </div>
    </div>
  );

  const PlaceholderScreen = ({ title }: { title: string }) => (
    <div className="flex flex-col items-center justify-center min-h-[50vh] px-4 text-center">
      <p className="text-4xl mb-3">🚧</p>
      <h2 className="text-lg font-semibold mb-1">{title}</h2>
      <p className="text-sm text-slate-400">በቅርቡ ይመጣል</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white max-w-lg mx-auto relative">
      <Header />

      {screen === "lobby" && <LobbyScreen />}
      {screen === "waiting" && <WaitingScreen />}
      {screen === "wallet" && <WalletScreen />}
      {screen === "squad" && <PlaceholderScreen title="የእኔ ቡድኖች" />}
      {screen === "leaderboard" && <PlaceholderScreen title="የደረጃ ሰንጠረዥ" />}
      {screen === "rules" && <PlaceholderScreen title="የጨዋታ ህጎች" />}
      {screen === "auction" && <PlaceholderScreen title="Live Auction" />}
      {screen === "result" && <PlaceholderScreen title="ውጤት" />}

      {["lobby", "squad", "leaderboard", "wallet", "rules"].includes(screen) && <BottomNav />}
    </div>
  );
}

export default App;
