# brocode

A real-time video calling app — clear video calls, live chat, call history, and a simple account system, wrapped in a quiet, dark UI.

## Features

- **Peer-to-peer video calls** over WebRTC, signaled through a Socket.IO server
- **WhatsApp-style call layout**
  - 1-on-1 calls: the other person fills the center, your own video is a small tappable tile you can swap to the center
  - 3+ participants: an equal grid, everyone gets the same size tile
- **Live in-call chat** with unread-message badge
- **Screen sharing**, mute/camera toggle
- **Accounts**: register/login, with a call history page showing meeting code, date, time, and duration
- Dark, minimal UI with a single accent color — no default component-library look

## Tech stack

**Frontend**
- React + React Router
- MUI (Material UI) for form controls, themed to match the brand rather than MUI defaults
- `socket.io-client` for signaling
- Native WebRTC APIs for the actual audio/video/screen-share streams

**Backend**
- Node.js + Socket.IO for signaling (join/leave, SDP/ICE relay, chat relay)
- REST API for auth and call history (adjust below to match your actual DB/framework choice)

## Project structure

```
.
├── client/                 # React app
│   └── src/
│       ├── components/     # LandingPage, Authentication, HomeComponent, History, VideoMeetComponent
│       ├── contexts/        # AuthContext
│       ├── styles/          # per-page CSS
│       └── utils/           # withAuth, etc.
└── server/                 # Node backend
    └── src/
        ├── SocketManager.js # Socket.IO signaling: rooms, chat relay, cleanup
        └── ...              # auth routes, history routes/models
```

> Adjust this tree to match your actual repo layout before publishing — this is based on the files discussed while building the app, not a full listing.

## Getting started

### Prerequisites
- Node.js (v18+ recommended)
- npm or yarn
- A MongoDB instance (or whichever database your auth/history routes use)

### Installation

```bash
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>

# backend
cd server
npm install

# frontend
cd ../client
npm install
```

### Environment variables

Create a `.env` in `backend/`:

```
PORT=8000
MONGO_URI=<your MongoDB connection string>
CLIENT_ORIGIN=http://localhost:3000

```

And point the frontend at your backend (e.g. in `frontend/src/environment.js`):

```js
export default "http://localhost:8000";
```

### Running locally

```bash
# terminal 1 — backend
cd server
npm start

# terminal 2 — frontend
cd client
npm start
```

The app should be running at `http://localhost:3000`.

## How calls work

1. A user creates or enters a meeting code and lands on the call screen.
2. The client joins a Socket.IO room named after the meeting code.
3. New participants exchange SDP offers/answers and ICE candidates through the signaling server (`signal` events), then connect to each other directly over WebRTC.
4. Chat messages are relayed through the same room and echoed to anyone who joins later (capped history, so long calls don't grow unbounded).

**A note on scale**: video connections are a full mesh — every participant connects directly to every other participant. This works well for small calls but gets expensive fast as the group grows (bandwidth/CPU scale roughly with the square of participant count). For reliably larger group calls, the next step is routing media through an SFU (e.g. mediasoup, LiveKit, Janus) instead of a full mesh.

## Roadmap / known limitations

- [ ] Persist call duration to history (currently tracked client-side during the call; needs to be sent to the backend and stored)
- [ ] SFU-based media routing for larger group calls
- [ ] Reconnect handling if a participant's connection drops mid-call

## License

Add your license of choice here (MIT is a common default for personal/portfolio projects).