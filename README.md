# Momento

Momento is a photo-sharing social app inspired by Instagram. Users can create accounts, share photos with captions and hashtags, explore posts, follow people, like and comment on posts, and receive live notifications.

## What it uses

- **Next.js, React, TypeScript, and Tailwind CSS** build the web interface.
- **Express and TypeScript** provide the REST API under `/api/v1`.
- **Supabase Auth** manages sign-in and user tokens; **Supabase PostgreSQL** stores profiles, posts, follows, likes, and comments.
- **Cloudinary** stores and serves images. The browser uploads images directly using a short-lived signed upload request.
- **Upstash Redis** supports caching, background jobs, and notification messaging. **BullMQ** runs the queued jobs.
- **WebSockets** deliver notifications while a user is online. Resend email and Sentry monitoring are optional integrations.

## How the parts work together

1. The user signs in; the web app sends the API a token with requests that need authentication.
2. To publish a photo, the API provides signed Cloudinary upload details. The browser uploads the image and sends its URL, ID, and caption to the API.
3. The API saves the post in PostgreSQL and queues background work. A worker creates image versions and adds the post to followers' cached feeds.
4. The feed is served from Redis when possible, with PostgreSQL used to rebuild it when needed.
5. Likes, comments, and follows can create notifications. Redis Pub/Sub passes them to the WebSocket server, which sends them to connected users.

## Run locally

Use Node.js 22 or newer. Copy `.env.example` to `.env` and add your service credentials, then run:

```bash
npm install
npm run db:migrate
npm run dev
```

The web app runs at [http://localhost:3000](http://localhost:3000); the API runs on port `4000`. Supabase, Redis, and Cloudinary must be configured.

## Short presentation summary

“Momento is a full-stack photo-sharing app. Next.js provides the interface, an Express API handles requests, Supabase manages users and data, and Cloudinary stores images. Redis, BullMQ, and WebSockets make feed updates and notifications faster and asynchronous.”
