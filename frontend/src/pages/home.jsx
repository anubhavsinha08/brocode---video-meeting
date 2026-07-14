import React, { useContext, useState } from 'react';
import withAuth from '../utils/withAuth';
import { useNavigate } from 'react-router-dom';
import '../styles/Home.css';
import { Button, TextField, ThemeProvider, createTheme } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import { AuthContext } from '../contexts/AuthContext';

// Same palette as the auth page — keeps MUI's focus/button colors on-brand
// instead of falling back to the default blue theme.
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

function HomeComponent() {
    const navigate = useNavigate();
    const [meetingCode, setMeetingCode] = useState('');

    const { addToUserHistory } = useContext(AuthContext);

    const handleJoinVideoCall = async () => {
        await addToUserHistory(meetingCode);
        navigate(`/${meetingCode}`);
    };

    return (
        <ThemeProvider theme={brocodeTheme}>
            <div className="bc-home">
                <nav className="bc-nav">
                    <span className="bc-wordmark">brocode</span>

                    <div className="bc-nav-links">
                        <button className="bc-nav-icon" onClick={() => navigate('/history')}>
                            <RestoreIcon fontSize="small" />
                            <span>History</span>
                        </button>
                        <button
                            className="bc-nav-icon"
                            onClick={() => {
                                localStorage.removeItem('token');
                                navigate('/auth');
                            }}
                        >
                            Log out
                        </button>
                    </div>
                </nav>

                <section className="bc-home-hero">
                    <div className="bc-home-left">
                        <p className="bc-eyebrow">Start or join a call</p>
                        <h1 className="bc-home-title">
                            Quality video calls,
                            <br />
                            built for focus.
                        </h1>

                        <div className="bc-join-row">
                            <TextField
                                variant="standard"
                                label="Meeting code"
                                value={meetingCode}
                                onChange={(e) => setMeetingCode(e.target.value)}
                                fullWidth
                            />
                            <Button
                                onClick={handleJoinVideoCall}
                                variant="contained"
                                disableElevation
                                sx={{ textTransform: 'none', fontWeight: 500, px: 3, whiteSpace: 'nowrap' }}
                            >
                                Join
                            </Button>
                        </div>
                    </div>

                    <div className="bc-home-right">
                        <img src="/logo3.png" alt="" className="bc-home-image" />
                    </div>
                </section>
            </div>
        </ThemeProvider>
    );
}

export default withAuth(HomeComponent);