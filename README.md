# HelloHii

![HelloHii chat](assets/chat.png)

A real-time 1:1 chat app (MERN + Socket.IO) built to scale horizontally: several stateless Node.js instances behind Nginx, kept in sync through Redis.

## Features

- **Real-time messaging**: text and images, delivered over Socket.IO to every open tab of the receiver
- **Auth**: signup and login with a JWT in an httpOnly, SameSite=Strict cookie, shared by REST and WebSocket
- **Seen receipts (✓ / ✓✓)**: one bulk update per chat open, pushed live to the sender
- **Cursor pagination**: opens on the latest 30 messages and loads older ones on scroll-up, backed by a compound index (`senderId, receiverId, _id`)
- **Idempotent sends**: a client-generated `clientMsgId` plus a partial unique index, so retries never create duplicates
- **Online presence**: correct across multiple tabs and instances, using Redis entries that expire unless refreshed by heartbeats
- **Horizontal scaling**: 3 backend instances, the Socket.IO Redis adapter, sticky sessions in Nginx, failover and graceful shutdown
- **Tested failover**: stopping an instance moves its users to a healthy one in ~4 s, with no impact on users of other instances

## Architecture

```mermaid
flowchart LR
    B[Browser] -->|HTTP + WebSocket| N[Nginx<br/>sticky: hash of jwt cookie]
    N --> B1[backend1]
    N --> B2[backend2]
    N --> B3[backend3]
    B1 & B2 & B3 <-->|pub/sub + presence| R[(Redis)]
    B1 & B2 & B3 --> M[(MongoDB Atlas)]
```

- Each backend serves the REST API, Socket.IO and the built React app, all from one image.
- **Redis adapter**: `io.to("user:<id>").emit(...)` on any instance is published to Redis, and every instance delivers it to its own sockets.
- **Presence**: sorted sets whose scores are expiry times. Each instance refreshes its sockets every 10 s, and users of a crashed instance expire after about 30 s.
- **Nginx**: WebSocket upgrade, `hash $cookie_jwt consistent` (Socket.IO's long-polling needs every request of a session on the same instance), 2 s connect timeout with failover, 6 MB body limit.
- **Without `REDIS_URL`**, the app runs as a single instance with in-memory presence (`npm run dev`).

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite, Zustand, Tailwind CSS + daisyUI, socket.io-client |
| Backend | Node.js, Express, Socket.IO, Mongoose, JWT, bcrypt |
| Data | MongoDB Atlas, Redis (pub/sub + presence) |
| Infra | Docker (multi-stage image), Docker Compose, Nginx |
| Services | Cloudinary (images), Resend (welcome email) |

## Running locally

Create `backend/.env`:

```env
PORT=3000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=<your MongoDB connection string>
JWT_SECRET=<random secret>
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
RESEND_API_KEY=...          # optional: welcome emails
EMAIL_FROM=...
EMAIL_FROM_NAME=...
```

### Option 1: development (single instance, no Redis)

```bash
cd backend && npm install && npm run dev     # http://localhost:3000
cd frontend && npm install && npm run dev    # http://localhost:5173
```

### Option 2: scaled stack (Nginx + 3 backends + Redis)

Requires Docker. It uses the MongoDB from `backend/.env`, which is read at runtime and never copied into the image.

```bash
docker compose up --build -d     # open http://localhost:8080
docker compose ps                # backends should report (healthy)
docker compose logs -f nginx     # upstream=... shows which instance served each request
docker compose down
```

Notes:
- Every response carries an `X-Served-By: backendN` header.
- Use `http://localhost:8080`. The stack runs with `NODE_ENV=production`, so the login cookie is `Secure`, which browsers accept over plain http only on localhost.
- Try failover with `docker compose stop backend2`: its users reconnect to another instance within a few seconds.

## License

MIT
