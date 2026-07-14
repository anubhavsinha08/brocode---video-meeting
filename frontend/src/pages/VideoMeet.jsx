import React, { useEffect, useRef, useState, useCallback } from 'react';
import io from "socket.io-client";
import { Badge, TextField } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';
import CallEndIcon from '@mui/icons-material/CallEnd';
import MicIcon from '@mui/icons-material/Mic';
import MicOffIcon from '@mui/icons-material/MicOff';
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare';
import ChatIcon from '@mui/icons-material/Chat';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import PeopleIcon from '@mui/icons-material/People';
import server from '../environment';
import '../styles/VideoMeet.css';

const server_url = server;
var connections = {};
const peerConfigConnections = {
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

// ---- Helper: is the browser's media API actually available? ----
// navigator.mediaDevices is only exposed in "secure contexts": https:// or
// http://localhost. Loading the app from a plain http://<lan-ip> address
// (e.g. http://192.168.1.5:3000) makes navigator.mediaDevices undefined,
// which is what causes "Cannot read properties of undefined (reading
// 'getUserMedia')". Every call site below checks this first instead of
// assuming the API exists.
const hasUserMedia = () =>
    !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
const hasDisplayMedia = () =>
    !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);

// ---- Helper media utils (no deps on state/hooks, safe to define at module scope) ----
const silence = () => {
    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const dst = oscillator.connect(ctx.createMediaStreamDestination());
    oscillator.start(); ctx.resume();
    return Object.assign(dst.stream.getAudioTracks()[0], { enabled: false });
};
const black = ({ width = 640, height = 480 } = {}) => {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext('2d').fillRect(0, 0, width, height);
    const stream = canvas.captureStream();
    return Object.assign(stream.getVideoTracks()[0], { enabled: false });
};

export default function VideoMeetComponent() {
    const socketRef = useRef();
    const socketIdRef = useRef();
    const localVideoref = useRef();
    const videoRef = useRef([]);

    const [videoAvailable, setVideoAvailable] = useState(true);
    const [audioAvailable, setAudioAvailable] = useState(true);
    const [video, setVideo] = useState([]);
    const [audio, setAudio] = useState();
    const [screen, setScreen] = useState();
    const [showModal, setModal] = useState(false);
    const [screenAvailable, setScreenAvailable] = useState();
    const [messages, setMessages] = useState([]);
    const [message, setMessage] = useState("");
    const [newMessages, setNewMessages] = useState(0);
    const [askForUsername, setAskForUsername] = useState(true);
    const [username, setUsername] = useState("");
    const [videos, setVideos] = useState([]);
    const [callTime, setCallTime] = useState(0);
    // Surfaced to the user when the browser can't provide camera/mic access
    // at all (e.g. insecure origin), so the lobby can explain why instead of
    // silently failing or throwing.
    const [mediaError, setMediaError] = useState("");

    // ---- WhatsApp-style swap state ----
    // 'local' means your own video is focused (big/center); otherwise holds a remote socketId.
    // 'local' | <socketId> => that participant is focused (big/center), everyone
    // else is a small tappable tile.
    // null => grid mode: nobody is focused, everyone (incl. you) gets an equal tile.
    const [focusedId, setFocusedId] = useState('local');
    // Tracks whether the user has manually tapped/pinned a tile, so auto-focus
    // (putting the other participant in the center, or falling back to the grid)
    // doesn't override an intentional choice made afterwards.
    const manualFocusRef = useRef(false);

    // Call timer
    useEffect(() => {
        if (!askForUsername) {
            const t = setInterval(() => setCallTime((s) => s + 1), 1000);
            return () => clearInterval(t);
        }
    }, [askForUsername]);

    const formatTime = (s) => {
        const m = Math.floor(s / 60).toString().padStart(2, '0');
        const sec = (s % 60).toString().padStart(2, '0');
        return `${m}:${sec}`;
    };

    // Keep the "who is in the center / grid" state sane as people join/leave.
    useEffect(() => {
        const totalParticipants = videos.length + 1; // + you

        if (totalParticipants <= 2) {
            // 1-on-1: always use the swappable focus + PiP (WhatsApp) layout.
            if (focusedId === null || (focusedId === 'local' && !manualFocusRef.current)) {
                setFocusedId(videos.length > 0 ? videos[0].socketId : 'local');
                return;
            }
            // If whoever was focused left the call, fall back to another participant.
            if (focusedId !== 'local' && !videos.find((v) => v.socketId === focusedId)) {
                setFocusedId(videos.length > 0 ? videos[0].socketId : 'local');
            }
            return;
        }

        // 3+ participants: always show the plain equal grid. No pinning/swapping here.
        manualFocusRef.current = false;
        if (focusedId !== null) setFocusedId(null);
    }, [videos]); // eslint-disable-line react-hooks/exhaustive-deps

    // Tap a small PiP tile to swap who's in the center — only meaningful (and
    // only wired up in the JSX) for 1-on-1 calls.
    const handleFocus = (id) => {
        manualFocusRef.current = true;
        setFocusedId(id);
    };

    // Callback ref for the local video element so that whichever spot it's
    // rendered in (center or small tile) it immediately gets the live stream.
    const attachLocalVideo = (el) => {
        localVideoref.current = el;
        if (el && window.localStream) el.srcObject = window.localStream;
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const getPermissions = useCallback(async () => {
        try {
            if (!hasUserMedia()) {
                console.error(
                    "navigator.mediaDevices.getUserMedia is not available. " +
                    "This API only works on HTTPS or http://localhost — " +
                    "open the app via localhost, or serve it over HTTPS."
                );
                setVideoAvailable(false);
                setAudioAvailable(false);
                setScreenAvailable(false);
                setMediaError(
                    "Camera/microphone access isn't available on this connection. " +
                    "Try opening this page via http://localhost instead of an IP address, " +
                    "or use HTTPS."
                );
                return;
            }

            setScreenAvailable(hasDisplayMedia());

            const stream = await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: true,
            });

            setVideoAvailable(true);
            setAudioAvailable(true);
            setMediaError("");

            window.localStream = stream;

            if (localVideoref.current) {
                localVideoref.current.srcObject = stream;
            }

        } catch (err) {
            console.error(err);
            setVideoAvailable(false);
            setAudioAvailable(false);
            setMediaError("Couldn't access your camera/microphone: " + (err.message || err.name || "unknown error"));
        }
    }, []);

    useEffect(() => { getPermissions(); }, [getPermissions]);

    const getUserMediaSuccess = useCallback((stream) => {
        try { window.localStream.getTracks().forEach(t => t.stop()); } catch (e) {}
        window.localStream = stream;
        if (localVideoref.current) localVideoref.current.srcObject = stream;
        for (let id in connections) {
            if (id === socketIdRef.current) continue;
            connections[id].addStream(window.localStream);
            connections[id].createOffer().then((desc) => {
                connections[id].setLocalDescription(desc).then(() => {
                    socketRef.current.emit('signal', id, JSON.stringify({ sdp: connections[id].localDescription }));
                });
            });
        }
        stream.getTracks().forEach(track => track.onended = () => {
            setVideo(false); setAudio(false);
            try { localVideoref.current.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {}
            const blackSilence = (...args) => new MediaStream([black(...args), silence()]);
            window.localStream = blackSilence();
            if (localVideoref.current) localVideoref.current.srcObject = window.localStream;
        });
    }, []);

    const getUserMedia = useCallback(() => {
        if ((video && videoAvailable) || (audio && audioAvailable)) {
            if (!hasUserMedia()) {
                console.error("getUserMedia not available — needs HTTPS or http://localhost.");
                setMediaError(
                    "Camera/microphone access isn't available on this connection. " +
                    "Try opening this page via http://localhost instead of an IP address, " +
                    "or use HTTPS."
                );
                return;
            }
            navigator.mediaDevices.getUserMedia({ video, audio })
                .then(getUserMediaSuccess)
                .catch(e => {
                    console.log(e);
                    setMediaError("Couldn't access your camera/microphone: " + (e.message || e.name || "unknown error"));
                });
        } else {
            try { localVideoref.current.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {}
        }
    }, [video, audio, videoAvailable, audioAvailable, getUserMediaSuccess]);

    const getMedia = () => {
        setVideo(videoAvailable);
        setAudio(audioAvailable);
        connectToSocketServer();
    };

    useEffect(() => {
        if (video !== undefined && audio !== undefined) getUserMedia();
    }, [video, audio, getUserMedia]);

    const getDislayMediaSuccess = useCallback((stream) => {
        try { window.localStream.getTracks().forEach(t => t.stop()); } catch (e) {}
        window.localStream = stream;
        if (localVideoref.current) localVideoref.current.srcObject = stream;
        for (let id in connections) {
            if (id === socketIdRef.current) continue;
            connections[id].addStream(window.localStream);
            connections[id].createOffer().then((desc) => {
                connections[id].setLocalDescription(desc).then(() => {
                    socketRef.current.emit('signal', id, JSON.stringify({ sdp: connections[id].localDescription }));
                });
            });
        }
        stream.getTracks().forEach(track => track.onended = () => {
            setScreen(false);
            try { localVideoref.current.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {}
            const blackSilence = (...args) => new MediaStream([black(...args), silence()]);
            window.localStream = blackSilence();
            if (localVideoref.current) localVideoref.current.srcObject = window.localStream;
            getUserMedia();
        });
    }, [getUserMedia]);

    const getDislayMedia = useCallback(() => {
        if (screen) {
            if (!hasDisplayMedia()) {
                console.error("getDisplayMedia not available — needs HTTPS or http://localhost.");
                setMediaError(
                    "Screen sharing isn't available on this connection. " +
                    "Try opening this page via http://localhost instead of an IP address, " +
                    "or use HTTPS."
                );
                setScreen(false);
                return;
            }
            navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
                .then(getDislayMediaSuccess)
                .catch(e => console.log(e));
        }
    }, [screen, getDislayMediaSuccess]);

    useEffect(() => { if (screen !== undefined) getDislayMedia(); }, [screen, getDislayMedia]);

    const gotMessageFromServer = (fromId, message) => {
        const signal = JSON.parse(message);
        if (fromId !== socketIdRef.current) {
            if (signal.sdp) {
                connections[fromId].setRemoteDescription(new RTCSessionDescription(signal.sdp)).then(() => {
                    if (signal.sdp.type === 'offer') {
                        connections[fromId].createAnswer().then((desc) => {
                            connections[fromId].setLocalDescription(desc).then(() => {
                                socketRef.current.emit('signal', fromId, JSON.stringify({ sdp: connections[fromId].localDescription }));
                            });
                        });
                    }
                });
            }
            if (signal.ice) connections[fromId].addIceCandidate(new RTCIceCandidate(signal.ice)).catch(e => console.log(e));
        }
    };

    const connectToSocketServer = () => {
        socketRef.current = io.connect(server_url, { secure: false });
        socketRef.current.on('signal', gotMessageFromServer);
        socketRef.current.on('connect', () => {
            socketRef.current.emit('join-call', window.location.href);
            socketIdRef.current = socketRef.current.id;
            socketRef.current.on('chat-message', addMessage);
            socketRef.current.on('user-left', (id) => setVideos((v) => v.filter((x) => x.socketId !== id)));
            socketRef.current.on('user-joined', (id, clients) => {
                clients.forEach((socketListId) => {
                    connections[socketListId] = new RTCPeerConnection(peerConfigConnections);
                    connections[socketListId].onicecandidate = (event) => {
                        if (event.candidate != null)
                            socketRef.current.emit('signal', socketListId, JSON.stringify({ ice: event.candidate }));
                    };
                    connections[socketListId].onaddstream = (event) => {
                        const exists = videoRef.current.find(v => v.socketId === socketListId);
                        if (exists) {
                            setVideos((vs) => {
                                const updated = vs.map(v => v.socketId === socketListId ? { ...v, stream: event.stream } : v);
                                videoRef.current = updated;
                                return updated;
                            });
                        } else {
                            const newVideo = { socketId: socketListId, stream: event.stream, autoplay: true, playsinline: true };
                            setVideos((vs) => {
                                const updated = [...vs, newVideo];
                                videoRef.current = updated;
                                return updated;
                            });
                        }
                    };
                    if (window.localStream) connections[socketListId].addStream(window.localStream);
                    else {
                        const blackSilence = (...args) => new MediaStream([black(...args), silence()]);
                        window.localStream = blackSilence();
                        connections[socketListId].addStream(window.localStream);
                    }
                });

                if (id === socketIdRef.current) {
                    for (let id2 in connections) {
                        if (id2 === socketIdRef.current) continue;
                        try { connections[id2].addStream(window.localStream); } catch (e) {}
                        connections[id2].createOffer().then((desc) => {
                            connections[id2].setLocalDescription(desc).then(() => {
                                socketRef.current.emit('signal', id2, JSON.stringify({ sdp: connections[id2].localDescription }));
                            });
                        });
                    }
                }
            });
        });
    };

    const handleVideo = () => setVideo(!video);
    const handleAudio = () => setAudio(!audio);
    const handleScreen = () => setScreen(!screen);
    const handleEndCall = () => {
        try { localVideoref.current.srcObject.getTracks().forEach(t => t.stop()); } catch (e) {}
        window.location.href = "/";
    };
    const openChat = () => { setModal(true); setNewMessages(0); };
    const closeChat = () => setModal(false);

    const addMessage = (data, sender, socketIdSender) => {
        setMessages((prev) => [...prev, { sender, data }]);
        if (socketIdSender !== socketIdRef.current) setNewMessages((n) => n + 1);
    };

    const sendMessage = () => {
        if (!message.trim()) return;
        socketRef.current.emit('chat-message', message, username);
        setMessage("");
    };

    const connect = () => { setAskForUsername(false); getMedia(); };

    // ---------------- LOBBY ----------------
    if (askForUsername) {
        return (
            <div className="wa-lobby d-flex align-items-center justify-content-center">
                <div className="wa-lobby-card p-4 p-md-5 shadow-lg">
                    <div className="text-center mb-4">
                        <div className="wa-logo-circle mx-auto mb-3">
                            <VideocamIcon style={{ fontSize: 40, color: '#fff' }} />
                        </div>
                        <h3 className="wa-lobby-title mb-1">Join video call</h3>
                        <p className="wa-lobby-sub mb-0">Enter your name to enter the lobby</p>
                    </div>

                    {mediaError && (
                        <div className="wa-media-error mb-3" role="alert">
                            {mediaError}
                        </div>
                    )}

                    <div className="mb-3">
                        <TextField
                            fullWidth
                            label="Your name"
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            variant="outlined"
                        />
                    </div>

                    <button
                        className="btn wa-btn-primary w-100 py-2 mb-4"
                        onClick={connect}
                        disabled={!username.trim()}
                    >
                        Connect
                    </button>

                    <div className="wa-preview">
                        <video ref={attachLocalVideo} autoPlay muted playsInline />
                        <span className="wa-preview-label">Camera preview</span>
                    </div>
                </div>
            </div>
        );
    }

    // Build the list of all participant "tiles" (you + every remote peer).
    const allTiles = [
        { socketId: 'local', isLocal: true },
        ...videos.map((v) => ({ ...v, isLocal: false })),
    ];
    const totalParticipants = allTiles.length;
    const isGridMode = focusedId === null;
    const mainTile = !isGridMode ? (allTiles.find((t) => t.socketId === focusedId) || allTiles[0]) : null;
    const smallTiles = !isGridMode ? allTiles.filter((t) => t.socketId !== mainTile.socketId) : [];

    const renderVideo = (tile) =>
        tile.isLocal ? (
            <video ref={attachLocalVideo} autoPlay muted playsInline />
        ) : (
            <video
                data-socket={tile.socketId}
                ref={(ref) => { if (ref && tile.stream) ref.srcObject = tile.stream; }}
                autoPlay
                playsInline
            />
        );

    // ---------------- CALL SCREEN ----------------
    return (
        <div className="wa-call-wrapper">
            {/* Top bar — single source of truth for participant count, shown once. */}
            <header className="wa-topbar">
                <div className="wa-topbar-identity">
                    <div className="wa-avatar">{(username || 'U').charAt(0).toUpperCase()}</div>
                    <div className="wa-topbar-text">
                        <div className="wa-topbar-title">{username || 'Meeting'}</div>
                        <div className="wa-topbar-sub">
                            <span className="wa-live-dot" aria-hidden="true" />
                            {formatTime(callTime)}
                        </div>
                    </div>
                </div>
                <div className="wa-badge-people">
                    <PeopleIcon fontSize="small" />
                    <span>{totalParticipants}</span>
                </div>
            </header>

            {/* Video stage:
                - Exactly 2 participants: focused participant fills the center,
                  the other is a small tile — tap it to swap, WhatsApp-style.
                - 3+ participants: a plain equal grid, no tap-to-swap. */}
            <main className="wa-stage">
                {isGridMode ? (
                    <div className={`wa-equal-grid participants-${totalParticipants}`}>
                        {allTiles.map((tile) => (
                            <div className="wa-grid-tile" key={tile.socketId}>
                                {renderVideo(tile)}
                                <span className="wa-tile-name">{tile.isLocal ? 'You' : 'Guest'}</span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <>
                        <div className="wa-main-tile">
                            {renderVideo(mainTile)}
                            <span className="wa-tile-name">{mainTile.isLocal ? 'You' : 'Guest'}</span>
                        </div>

                        <div className="wa-pip-stack">
                            {smallTiles.map((tile) => (
                                <button
                                    type="button"
                                    className="wa-pip-tile"
                                    key={tile.socketId}
                                    onClick={() => handleFocus(tile.socketId)}
                                    title="Tap to swap"
                                    aria-label={`Bring ${tile.isLocal ? 'your video' : 'guest video'} to the center`}
                                >
                                    {renderVideo(tile)}
                                    <span className="wa-tile-name">{tile.isLocal ? 'You' : 'Guest'}</span>
                                </button>
                            ))}
                        </div>
                    </>
                )}
            </main>

            {/* Chat panel */}
            {showModal && (
                <aside className="wa-chat-panel" role="dialog" aria-label="Chat">
                    <div className="wa-chat-header">
                        <span className="wa-chat-title">Chat</span>
                        <button className="wa-icon-btn" onClick={closeChat} aria-label="Close chat">
                            <CloseIcon fontSize="small" />
                        </button>
                    </div>
                    <div className="wa-chat-body">
                        {messages.length === 0 && (
                            <div className="wa-chat-empty">No messages yet — say hello.</div>
                        )}
                        {messages.map((m, i) => {
                            const isOwn = m.sender === username;
                            return (
                                <div className={`wa-msg ${isOwn ? 'wa-msg-own' : ''}`} key={i}>
                                    {!isOwn && <div className="wa-msg-sender">{m.sender}</div>}
                                    <div className="wa-msg-bubble">{m.data}</div>
                                </div>
                            );
                        })}
                    </div>
                    <div className="wa-chat-input">
                        <input
                            type="text"
                            className="wa-input"
                            placeholder="Type a message"
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                        />
                        <button className="wa-btn-send" onClick={sendMessage} aria-label="Send message" disabled={!message.trim()}>
                            <SendIcon fontSize="small" />
                        </button>
                    </div>
                </aside>
            )}

            {/* Bottom control bar — grouped so related actions sit together and
                the destructive "end call" action stays visually separated. */}
            <footer className="wa-controls">
                <div className="wa-controls-group">
                    <button className={`wa-ctrl-btn ${audio ? '' : 'off'}`} onClick={handleAudio} aria-label={audio ? 'Mute microphone' : 'Unmute microphone'} title="Mic">
                        {audio ? <MicIcon /> : <MicOffIcon />}
                    </button>
                    <button className={`wa-ctrl-btn ${video ? '' : 'off'}`} onClick={handleVideo} aria-label={video ? 'Turn camera off' : 'Turn camera on'} title="Camera">
                        {video ? <VideocamIcon /> : <VideocamOffIcon />}
                    </button>
                    {screenAvailable && (
                        <button className={`wa-ctrl-btn ${screen ? 'active' : ''}`} onClick={handleScreen} aria-label={screen ? 'Stop screen share' : 'Share screen'} title="Share screen">
                            {screen ? <StopScreenShareIcon /> : <ScreenShareIcon />}
                        </button>
                    )}
                    <button className="wa-ctrl-btn" onClick={() => (showModal ? closeChat() : openChat())} aria-label="Toggle chat" title="Chat">
                        <Badge badgeContent={newMessages} color="error">
                            <ChatIcon />
                        </Badge>
                    </button>
                </div>

                <div className="wa-controls-divider" aria-hidden="true" />

                <button className="wa-ctrl-btn end" onClick={handleEndCall} aria-label="End call" title="End call">
                    <CallEndIcon />
                </button>
            </footer>
        </div>
    );
}