import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3001";

function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [screen, setScreen] = useState<"home" | "waiting" | "auction" | "result">("home");

  useEffect(() => {
    // Telegram WebApp init
    const tg = (window as any).Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      setUser(tg.initDataUnsafe?.user || null);
    }

    // Socket connection
    const newSocket = io(BACKEND_URL, {
      transports: ["websocket", "polling"],
    });

    newSocket.on("connect", () => {
      console.log("Connected to backend");
      setConnected(true);
    });

    newSocket.on("disconnect", () => {
      setConnected(false);
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const createMatch = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/match/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryFee: 10, roomSlug: "basic" }),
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
      alert("Backend ጋር መገናኘት አልተቻለም");
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-xl font-bold text-emerald-400">Habesha Tender</h1>
        <div className="text-sm">
          {connected ? (
            <span className="text-green-400">● Online</span>
          ) : (
            <span className="text-red-400">● Offline</span>
          )}
        </div>
      </div>

      {/* User Info */}
      {user && (
        <div className="mb-4 p-3 bg-gray-800 rounded-lg">
          <p className="text-sm text-gray-400">ሰላም</p>
          <p className="font-medium">{user.first_name || "ተጫዋች"}</p>
        </div>
      )}

      {/* Screens */}
      {screen === "home" && (
        <div className="space-y-4">
          <div className="bg-gray-800 p-6 rounded-xl text-center">
            <h2 className="text-lg font-semibold mb-2">1v1 Live Auction</h2>
            <p className="text-gray-400 text-sm mb-4">
              ቡድን ገንብተህ ተፎካካሪህን አሸንፍ
            </p>
            <button
              onClick={createMatch}
              className="w-full bg-emerald-600 hover:bg-emerald-500 py-3 rounded-lg font-medium transition"
            >
              አዲስ ጨዋታ ጀምር
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-800 p-4 rounded-lg text-center">
              <p className="text-2xl font-bold">10★</p>
              <p className="text-xs text-gray-400">Basic</p>
            </div>
            <div className="bg-gray-800 p-4 rounded-lg text-center opacity-50">
              <p className="text-2xl font-bold">50★</p>
              <p className="text-xs text-gray-400">Pro (soon)</p>
            </div>
          </div>
        </div>
      )}

      {screen === "waiting" && (
        <div className="text-center py-12">
          <div className="animate-spin w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-lg">ተፎካካሪ እየጠበቅን ነው...</p>
          <p className="text-sm text-gray-400 mt-2">Invite link በቅርቡ ይታያል</p>
          <button
            onClick={() => setScreen("home")}
            className="mt-6 text-sm text-gray-400 underline"
          >
            ተመለስ
          </button>
        </div>
      )}

      {screen === "auction" && (
        <div>
          <p>Auction screen (implement next)</p>
        </div>
      )}
    </div>
  );
}

export default App;
