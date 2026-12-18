import { Server } from "socket.io";
import {
  redisLPush,
  redisRPop,
  redisLRem,
  redisLRange,
  redisSet,
  redisGet,
  redisDel,
} from "../lib/redis";

export interface QueuePlayer {
  userId: string;
  socketId: string;
  telegramId?: number;
  firstName?: string;
  joinedAt: number;
}

const QUEUE_KEY = (room: string) => `habesha:mm:queue:${room}`;
const USER_KEY = (userId: string) => `habesha:mm:user:${userId}`;
const MATCH_KEY = (matchId: string) => `habesha:match:${matchId}:state`;

let ioRef: Server | null = null;

export function setIO(io: Server) {
  ioRef = io;
}

/**
 * Join matchmaking queue for a room (starter / standard / vip)
 */
export async function joinQueue(
  room: string,
  player: QueuePlayer
): Promise<{ matched: boolean; matchId?: string; opponent?: QueuePlayer }> {
  // Remove from any previous queue first
  await leaveQueue(player.userId);

  // Check if someone is already waiting
  const waitingRaw = await redisRPop(QUEUE_KEY(room));

  if (waitingRaw) {
    const opponent: QueuePlayer = JSON.parse(waitingRaw);

    // Don't match with yourself
    if (opponent.userId === player.userId) {
      await redisLPush(QUEUE_KEY(room), waitingRaw);
      await redisLPush(QUEUE_KEY(room), JSON.stringify(player));
      await redisSet(USER_KEY(player.userId), JSON.stringify({ room, ...player }), 300);
      return { matched: false };
    }

    // Create match
    const matchId = `match_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const matchState = {
      matchId,
      room,
      status: "auction_active",
      players: {
        [opponent.userId]: opponent,
        [player.userId]: player,
      },
      createdAt: Date.now(),
    };

    await redisSet(MATCH_KEY(matchId), JSON.stringify(matchState), 7200);
    await redisDel(USER_KEY(opponent.userId));
    await redisDel(USER_KEY(player.userId));

    // Notify both players via Socket.IO
    if (ioRef) {
      ioRef.to(opponent.socketId).emit("match:found", {
        matchId,
        opponent: {
          userId: player.userId,
          firstName: player.firstName,
        },
      });
      ioRef.to(player.socketId).emit("match:found", {
        matchId,
        opponent: {
          userId: opponent.userId,
          firstName: opponent.firstName,
        },
      });

      // Join both to the match room
      const oppSocket = ioRef.sockets.sockets.get(opponent.socketId);
      const mySocket = ioRef.sockets.sockets.get(player.socketId);
      oppSocket?.join(`match:${matchId}`);
      mySocket?.join(`match:${matchId}`);
    }

    console.log(`[Matchmaking] Match created: ${matchId} (${opponent.userId} vs ${player.userId})`);
    return { matched: true, matchId, opponent };
  }

  // No one waiting → join queue
  await redisLPush(QUEUE_KEY(room), JSON.stringify(player));
  await redisSet(USER_KEY(player.userId), JSON.stringify({ room, ...player }), 300);

  console.log(`[Matchmaking] ${player.userId} joined queue: ${room}`);
  return { matched: false };
}

/**
 * Leave matchmaking queue
 */
export async function leaveQueue(userId: string) {
  const data = await redisGet(USER_KEY(userId));
  if (!data) return;

  const parsed = JSON.parse(data);
  const room = parsed.room;
  if (!room) return;

  const list = await redisLRange(QUEUE_KEY(room));
  for (const item of list) {
    try {
      const p = JSON.parse(item);
      if (p.userId === userId) {
        await redisLRem(QUEUE_KEY(room), 1, item);
      }
    } catch {}
  }
  await redisDel(USER_KEY(userId));
  console.log(`[Matchmaking] ${userId} left queue`);
}

/**
 * Get queue length (for debugging)
 */
export async function getQueueLength(room: string): Promise<number> {
  const list = await redisLRange(QUEUE_KEY(room));
  return list.length;
}
