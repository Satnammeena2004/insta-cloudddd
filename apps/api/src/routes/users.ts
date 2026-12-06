import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { redis, safe } from "../redis.js";
import { invalidateFeed } from "../services/feed.js";
import { notify } from "../services/notify.js";
import { postsWhere } from "../services/posts.js";

export const usersRouter = Router();
usersRouter.use(requireAuth);

export const countsKey = (id: string) => `counts:user:${id}`;

async function getCounts(userId: string) {
  const cached = await safe(() => redis.get(countsKey(userId)), null);
  if (cached) return JSON.parse(cached) as { followers: number; following: number; posts: number };
  const { rows } = await query(
    `select (select count(*)::int from follows where following_id = $1) as followers,
            (select count(*)::int from follows where follower_id = $1) as following,
            (select count(*)::int from posts where user_id = $1) as posts`,
    [userId],
  );
  await safe(() => redis.set(countsKey(userId), JSON.stringify(rows[0]), "EX", 300), null);
  return rows[0] as { followers: number; following: number; posts: number };
}

const connectionParams = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
});

async function listConnections(req: Request, res: Response, type: "followers" | "following") {
  const params = connectionParams.safeParse(req.query);
  if (!params.success) return res.status(400).json({ error: "Invalid pagination parameters" });

  const profile = await query(
    "select user_id from users where lower(username) = lower($1)",
    [req.params.username],
  );
  if (!profile.rows[0]) return res.status(404).json({ error: "User not found" });

  const subjectColumn = type === "followers" ? "follower_id" : "following_id";
  const targetColumn = type === "followers" ? "following_id" : "follower_id";
  const { limit, offset } = params.data;
  const { rows } = await query(
    `select u.user_id as id, u.username, u.profile_pic_url as "avatarUrl"
       from follows f join users u on u.user_id = f.${subjectColumn}
      where f.${targetColumn} = $1
      order by f.created_at desc
      limit $2 offset $3`,
    [profile.rows[0].user_id, limit + 1, offset],
  );
  const hasMore = rows.length > limit;
  res.json({ users: rows.slice(0, limit), hasMore });
}

// GET /api/v1/users?q=ali — username search
usersRouter.get("/", async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  if (!q) return res.json({ users: [] });
  const { rows } = await query(
    `select user_id as id, username, profile_pic_url as "avatarUrl" from users
      where username ilike $1 order by username limit 10`,
    [`${q.replace(/[%_]/g, "")}%`],
  );
  res.json({ users: rows });
});

// PATCH /api/v1/users/me
usersRouter.patch("/me", async (req, res) => {
  const body = z.object({ bio: z.string().max(300) }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "bio must be 300 characters or fewer" });
  await query("update users set bio = $1 where user_id = $2", [body.data.bio, req.userId]);
  res.status(204).end();
});

// GET /api/v1/users/me/notifications
usersRouter.get("/me/notifications", async (req, res) => {
  const { rows } = await query(
    `select n.notification_id as id, n.type, u.username as "fromUsername",
            n.post_id as "postId", n.created_at as "createdAt"
       from notifications n join users u on u.user_id = n.actor_id
      where n.user_id = $1 order by n.created_at desc limit 100`,
    [req.userId],
  );
  res.json({ notifications: rows });
});

// GET /api/v1/users/:username
usersRouter.get("/:username", async (req, res) => {
  const { rows } = await query(
    `select user_id as id, username, bio, profile_pic_url as "avatarUrl",
            exists(select 1 from follows where follower_id = $2 and following_id = users.user_id) as "isFollowing"
       from users where lower(username) = lower($1)`,
    [req.params.username, req.userId],
  );
  const user = rows[0];
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json({ user: { ...user, isMe: user.id === req.userId }, counts: await getCounts(user.id) });
});

// GET /api/v1/users/:username/posts
usersRouter.get("/:username/posts", async (req, res) => {
  res.json({ posts: await postsWhere(req.userId, "lower(u.username) = lower($2)", [req.params.username], 30) });
});

// GET /api/v1/users/:username/followers
usersRouter.get("/:username/followers", (req, res) => listConnections(req, res, "followers"));

// GET /api/v1/users/:username/following
usersRouter.get("/:username/following", (req, res) => listConnections(req, res, "following"));

// GET /api/v1/users/:username/saved — saved posts are private to their owner
usersRouter.get("/:username/saved", async (req, res) => {
  const { rows } = await query(
    "select user_id from users where lower(username) = lower($1)",
    [req.params.username],
  );
  if (!rows[0]) return res.status(404).json({ error: "User not found" });
  if (rows[0].user_id !== req.userId) return res.status(403).json({ error: "Saved posts are private" });
  res.json({
    posts: await postsWhere(req.userId, "p.post_id in (select post_id from saved_posts where user_id = $2)", [req.userId], 100),
  });
});

// POST /api/v1/users/:id/follow
usersRouter.post("/:id/follow", async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Invalid user id" });
  if (id.data === req.userId) return res.status(400).json({ error: "You can't follow yourself" });

  const target = await query("select 1 from users where user_id = $1", [id.data]);
  if (!target.rowCount) return res.status(404).json({ error: "User not found" });

  const ins = await query(
    "insert into follows (follower_id, following_id) values ($1, $2) on conflict do nothing returning 1",
    [req.userId, id.data],
  );
  if (ins.rowCount) {
    // Rebuild the follower's feed from Postgres next read (includes the new followee's posts).
    await Promise.all([invalidateFeed(req.userId), safe(() => redis.del(countsKey(req.userId), countsKey(id.data)), 0)]);
    const me = await query("select username from users where user_id = $1", [req.userId]);
    await notify(id.data, req.userId, { type: "follow", fromUsername: me.rows[0].username });
  }
  res.status(204).end();
});

// DELETE /api/v1/users/:id/follow
usersRouter.delete("/:id/follow", async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ error: "Invalid user id" });
  await query("delete from follows where follower_id = $1 and following_id = $2", [req.userId, id.data]);
  await Promise.all([invalidateFeed(req.userId), safe(() => redis.del(countsKey(req.userId), countsKey(id.data)), 0)]);
  res.status(204).end();
});
