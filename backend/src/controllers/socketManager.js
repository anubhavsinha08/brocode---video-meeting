import { Server } from "socket.io";

const socketToRoom = new Map();   
const roomMembers = new Map();    
const roomMessages = new Map();   
const joinedAt = new Map();       

const MAX_HISTORY_PER_ROOM = 200; 
                                  
const MAX_MESSAGE_LENGTH = 2000;

export const connectToSocket = (server) => {
    const io = new Server(server, {
        cors: {
            
            origin: process.env.CLIENT_ORIGIN || "*",
            methods: ["GET", "POST"],
            credentials: true,
        },
        
        transports: ["websocket", "polling"],
        perMessageDeflate: false,
    });

    io.on("connection", (socket) => {
        socket.on("join-call", (path) => {
            if (typeof path !== "string" || !path) return;

            socket.join(path);
            socketToRoom.set(socket.id, path);

            if (!roomMembers.has(path)) roomMembers.set(path, new Set());
            roomMembers.get(path).add(socket.id);
            joinedAt.set(socket.id, Date.now());

            io.to(path).emit("user-joined", socket.id, Array.from(roomMembers.get(path)));

            const history = roomMessages.get(path);
            if (history) {
                for (const m of history) {
                    socket.emit("chat-message", m.data, m.sender, m["socket-id-sender"]);
                }
            }
        });

        socket.on("signal", (toId, message) => {
            io.to(toId).emit("signal", socket.id, message);
        });

        socket.on("chat-message", (data, sender) => {
            // O(1) room lookup — the old version rebuilt and scanned every
            // room's member list on every single chat message.
            const room = socketToRoom.get(socket.id);
            if (!room) return;
            if (typeof data !== "string" || !data.trim() || data.length > MAX_MESSAGE_LENGTH) return;

            const entry = { sender, data, "socket-id-sender": socket.id };

            if (!roomMessages.has(room)) roomMessages.set(room, []);
            const history = roomMessages.get(room);
            history.push(entry);
            if (history.length > MAX_HISTORY_PER_ROOM) history.shift();

            io.to(room).emit("chat-message", data, sender, socket.id);
        });

        socket.on("disconnect", () => {
            const room = socketToRoom.get(socket.id);
            socketToRoom.delete(socket.id);

            const startedAt = joinedAt.get(socket.id);
            joinedAt.delete(socket.id);
            const durationMs = startedAt ? Date.now() - startedAt : 0;
            
            void durationMs;

            if (!room) return;

            io.to(room).emit("user-left", socket.id);

            const members = roomMembers.get(room);
            if (members) {
                members.delete(socket.id);
                if (members.size === 0) {
                    roomMembers.delete(room);
                    roomMessages.delete(room); 
                }
            }
        });
    });

    return io;
};

