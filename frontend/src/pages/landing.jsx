import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import '../styles/LandingPage.css';

const FEATURES = [
  { t: 'Clear by default', d: 'Sharp video and clean audio without touching a setting.' },
  { t: 'One link, no friction', d: 'Guests join straight from the browser — nothing to install.' },
  { t: 'Private end to end', d: 'Calls stay encrypted between the people on them, always.' },
];

export default function LandingPage() {
  const navigate = useNavigate();

  // Deterministic, organic-looking bar heights for the waveform — no cliché
  // gradient blobs, just a quiet nod to what the product actually does.
  const bars = useMemo(
    () => Array.from({ length: 32 }, (_, i) => 28 + Math.abs(Math.sin(i * 0.6)) * 62),
    []
  );

  return (
    <div className="bc-page">
      <nav className="bc-nav">
        <a href="/" className="bc-wordmark">brocode</a>
        <div className="bc-nav-links">
          {/* <span onClick={() => navigate('/hello')}>Join as guest</span> */}
          <span onClick={() => navigate('/auth')}>Register</span>
          <button className="bc-btn bc-btn-ghost-sm" onClick={() => navigate('/auth')}>
            Log in
          </button>
        </div>
      </nav>

      <section className="bc-hero">
        <p className="bc-eyebrow">Video calls, without the noise</p>

        <h1 className="bc-title">
          Meetings that feel
          <br />
          like a conversation.
        </h1>

        <p className="bc-sub">
          Brocode is a quiet, dependable place to talk — clear video, clean
          audio, and nothing else competing for your attention.
        </p>

        <div className="bc-cta-row">
          <Link to="/auth" className="bc-btn bc-btn-primary">
            Get started
          </Link>
          <button className="bc-btn bc-btn-ghost" onClick={() => navigate('/hello')}>
            Start a guest call
          </button>
        </div>

        <div className="bc-waveform" aria-hidden="true">
          {bars.map((h, i) => (
            <span key={i} style={{ '--h': `${h}%`, '--i': i }} />
          ))}
        </div>
      </section>

      <section className="bc-features">
        {FEATURES.map((f, i) => (
          <div className="bc-feature-row" key={i}>
            <h3>{f.t}</h3>
            <p>{f.d}</p>
          </div>
        ))}
      </section>

      <footer className="bc-footer">© {new Date().getFullYear()} Brocode</footer>
    </div>
  );
}