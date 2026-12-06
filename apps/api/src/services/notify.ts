import { query } from "../db.js";
import { redis, safe } from "../redis.js";

export type Notification = {
  id: string;
  type: "like" | "comment" | "follow";
  fromUsername: string;
  postId?: string;
  createdAt: string;
};

export const channelFor = (userId: string) => `notifications:user:${userId}`;

export async function notify(
  toUserId: string,
  fromUserId: string,
  n: Omit<Notification, "id" | "createdAt">,
) {
  if (toUserId === fromUserId) return;

  const { rows } = await query(
    `insert into notifications (user_id, actor_id, type, post_id)
     values ($1, $2, $3, $4)
     returning notification_id as id, created_at as "createdAt"`,
    [toUserId, fromUserId, n.type, n.postId ?? null],
  );
  const payload: Notification = { ...n, ...rows[0] };
  await safe(() => redis.publish(channelFor(toUserId), JSON.stringify(payload)), 0);
}
