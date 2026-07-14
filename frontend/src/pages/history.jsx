import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import HomeIcon from '@mui/icons-material/Home';
import '../styles/History.css';

// Same palette as the auth/home pages — worth moving to a shared theme.js
// so it isn't redefined in three files.
const brocodeTheme = createTheme({
    palette: {
        mode: 'dark',
        primary: { main: '#00a884' },
        background: { default: '#0c1210', paper: '#121a17' },
        text: { primary: '#eef2f0', secondary: '#8a978f' },
    },
    typography: { fontFamily: "'Inter', -apple-system, sans-serif" },
    shape: { borderRadius: 8 },
});

export default function History() {
    const { getHistoryOfUser } = useContext(AuthContext);
    const [meetings, setMeetings] = useState([]);
    const [loading, setLoading] = useState(true);

    const routeTo = useNavigate();

    useEffect(() => {
        const fetchHistory = async () => {
            try {
                const history = await getHistoryOfUser();
                setMeetings(history);
            } catch {
                // IMPLEMENT SNACKBAR
            } finally {
                setLoading(false);
            }
        };

        fetchHistory();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${day}/${month}/${year}`;
    };

    const formatTime = (dateString) => {
        const date = new Date(dateString);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    // Expects duration in seconds. Returns null (rendered as nothing) if the
    // record has no duration yet — see note below on wiring this up server-side.
    const formatDuration = (seconds) => {
        if (seconds === undefined || seconds === null) return null;
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`;
        if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
        return `${s}s`;
    };

    return (
        <ThemeProvider theme={brocodeTheme}>
            <div className="bc-history">
                <nav className="bc-nav">
                    <span className="bc-wordmark">brocode</span>
                    <button className="bc-nav-icon" onClick={() => routeTo('/home')}>
                        <HomeIcon fontSize="small" />
                        <span>Home</span>
                    </button>
                </nav>

                <section className="bc-history-body">
                    <p className="bc-eyebrow">Call history</p>
                    <h1 className="bc-history-title">Your past meetings</h1>

                    {!loading && meetings.length === 0 && (
                        <p className="bc-history-empty">No meetings yet — join a call and it'll show up here.</p>
                    )}

                    <div className="bc-history-list">
                        {meetings.map((m, i) => (
                            <div className="bc-history-row" key={i}>
                                <span className="bc-history-code">{m.meetingCode}</span>
                                <span className="bc-history-when">
                                    <span className="bc-history-date">{formatDate(m.date)}</span>
                                    <span className="bc-history-time">{formatTime(m.date)}</span>
                                    {formatDuration(m.duration) && (
                                        <span className="bc-history-duration">{formatDuration(m.duration)}</span>
                                    )}
                                </span>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </ThemeProvider>
    );
}