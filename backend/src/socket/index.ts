import { Server, Socket } from "socket.io";
import { joinQueue, leaveQueue, setIO } from "../services/matchmaking";

export function setupSocket(io: Server) {
  setIO(io);

  io.on("connection", (socket: Socket) => {
    console.log(`User connected: ${socket.id}`);

    // Join matchmaking queue
    socket.on(
      "queue:join",
      async (data: {
        room: string;
        userId: string;
        telegramId?: number;
        firstName?: string;
      }) => {
        const { room, userId, telegramId, firstName } = data;

        if (!room || !userId) {
          socket.emit("error", { code: "INVALID_DATA", message: "room and userId required" });
          return;
        }

        socket.data.userId = userId;
        socket.data.room = room;

        const result = await joinQueue(room, {
          userId,
          socketId: socket.id,
          telegramId,
          firstName,
          joinedAt: Date.now(),
        });

        if (result.matched) {
          // Already emitted match:found inside joinQueue
          console.log(`Matched immediately: ${result.matchId}`);
        } else {
          socket.emit("queue:waiting", {
            room,
            message: "Waiting for opponent...",
          });
        }
      }
    );

    // Leave queue (cancel)
    socket.on("queue:leave", async () => {
      const userId = socket.data.userId;
      if (userId) {
        await leaveQueue(userId);
        socket.emit("queue:left", { message: "Left queue" });
      }
    });

    // Join an existing match room (after match found)
    socket.on("match:join", (data: { matchId: string; userId: string }) => {
      const { matchId, userId } = data;
      socket.join(`match:${matchId}`);
      socket.data.userId = userId;
      socket.data.matchId = matchId;
      console.log(`User ${userId} joined match room ${matchId}`);
    });

    // Place a bid
    socket.on("bid:place", async (data: { amount: number }) => {
      const matchId = socket.data.matchId;
      const userId = socket.data.userId;

      if (!matchId || !userId) {
        socket.emit("error", { code: "NOT_IN_MATCH", message: "Not in a match" });
        return;
      }

      // TODO: full bid validation + Redis state
      io.to(`match:${matchId}`).emit("bid:updated", {
        amount: data.amount,
        bidderId: userId,
        timerEndsAt: Date.now() + 15000,
      });
    });

    // Agree to current bid
    socket.on("bid:agree", () => {
      const matchId = socket.data.matchId;
      if (!matchId) return;

      io.to(`match:${matchId}`).emit("player:sold", {
        message: "Player sold (logic pending)",
      });
    });

    socket.on("disconnect", async () => {
      console.log(`User disconnected: ${socket.id}`);
      const userId = socket.data.userId;
      if (userId) {
        await leaveQueue(userId);
      }
    });
  });
}
