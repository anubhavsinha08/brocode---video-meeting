import * as React from 'react';
import Button from '@mui/material/Button';
import CssBaseline from '@mui/material/CssBaseline';
import TextField from '@mui/material/TextField';
import Box from '@mui/material/Box';
import Snackbar from '@mui/material/Snackbar';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { AuthContext } from '../contexts/AuthContext';
import '../styles/Authentication.css';

// Custom theme instead of MUI's default demo palette — ties the form's
// focus/underline/button colors back to the brocode brand accent.
const brocodeTheme = createTheme({
    palette: {
        mode: 'dark',
        primary: { main: '#00a884' },
        background: { default: '#0c1210', paper: '#121a17' },
        text: { primary: '#eef2f0', secondary: '#8a978f' },
    },
    typography: {
        fontFamily: "'Inter', -apple-system, sans-serif",
    },
    shape: { borderRadius: 8 },
});

export default function Authentication() {
    const [username, setUsername] = React.useState('');
    const [password, setPassword] = React.useState('');
    const [name, setName] = React.useState('');
    const [error, setError] = React.useState('');
    const [message, setMessage] = React.useState('');
    const [formState, setFormState] = React.useState(0); // 0 = sign in, 1 = sign up
    const [open, setOpen] = React.useState(false);

    const { handleRegister, handleLogin } = React.useContext(AuthContext);

    const handleAuth = async () => {
        try {
            if (formState === 0) {
                await handleLogin(username, password);
            }
            if (formState === 1) {
                const result = await handleRegister(name, username, password);
                setUsername('');
                setPassword('');
                setMessage(result);
                setOpen(true);
                setError('');
                setFormState(0);
            }
        } catch (err) {
            setError(err?.response?.data?.message || 'Something went wrong. Please try again.');
        }
    };

    return (
        <ThemeProvider theme={brocodeTheme}>
            <CssBaseline />
            <div className="bc-auth-page">
                <div className="bc-auth-card">
                    <a href="/" className="bc-wordmark">brocode</a>

                    <div className="bc-segmented" role="tablist" aria-label="Sign in or sign up">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={formState === 0}
                            className={`bc-seg-btn ${formState === 0 ? 'active' : ''}`}
                            onClick={() => setFormState(0)}
                        >
                            Sign in
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={formState === 1}
                            className={`bc-seg-btn ${formState === 1 ? 'active' : ''}`}
                            onClick={() => setFormState(1)}
                        >
                            Sign up
                        </button>
                    </div>

                    <Box component="form" noValidate sx={{ mt: 1 }}>
                        {formState === 1 && (
                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                variant="standard"
                                id="name"
                                label="Full name"
                                name="name"
                                value={name}
                                autoFocus
                                onChange={(e) => setName(e.target.value)}
                            />
                        )}

                        <TextField
                            margin="normal"
                            required
                            fullWidth
                            variant="standard"
                            id="username"
                            label="Username"
                            name="username"
                            value={username}
                            autoFocus={formState === 0}
                            onChange={(e) => setUsername(e.target.value)}
                        />

                        <TextField
                            margin="normal"
                            required
                            fullWidth
                            variant="standard"
                            name="password"
                            label="Password"
                            value={password}
                            type="password"
                            onChange={(e) => setPassword(e.target.value)}
                            id="password"
                        />

                        {error && <p className="bc-error">{error}</p>}

                        <Button
                            type="button"
                            fullWidth
                            variant="contained"
                            disableElevation
                            sx={{ mt: 3, mb: 1, py: 1.1, textTransform: 'none', fontWeight: 500 }}
                            onClick={handleAuth}
                        >
                            {formState === 0 ? 'Log in' : 'Create account'}
                        </Button>
                    </Box>
                </div>
            </div>

            <Snackbar
                open={open}
                autoHideDuration={4000}
                onClose={() => setOpen(false)}
                message={message}
            />
        </ThemeProvider>
    );
}