import { useState, useEffect } from 'react';
import { 
  Activity, 
  ShieldCheck, 
  Terminal, 
  Cpu, 
  Wifi, 
  Clock, 
  HardDrive,
  Mic,
  Database,
  CheckCircle2,
  Layers
} from 'lucide-react';

export default function AnalyticsTelemetry({ username, instructions = '', apiKey }) {
  const [uptimeSeconds, setUptimeSeconds] = useState(1420);

  useEffect(() => {
    const timer = setInterval(() => setUptimeSeconds(prev => prev + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatUptime = (secs) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${h}h ${m}m ${s}s`;
  };

  const logs = [
    { time: '00:48:12', level: 'AUTH', text: 'Private session sandbox initialized for account: ' + username },
    { time: '00:48:14', level: 'DATABASE', text: 'Isolated SQLite database connected with WAL mode' },
    { time: '00:48:16', level: 'SOCKET', text: 'WhatsApp WebSocket authenticated & auto-reconnect enabled' },
    { time: '00:48:20', level: 'AI CORE', text: 'Mistral multi-key failover pipeline active' },
    { time: '00:48:22', level: 'VOICE', text: 'Voxtral speech-to-text listener ready for audio notes' }
  ];

  return (
    <div className="telemetry-view-container animate-fade-in">
      {/* Banner Header with Properly Aligned Runtime Badge */}
      <div className="cyber-hero-banner compact telemetry-banner">
        <div className="hero-banner-content">
          <div className="hero-badge">
            <Activity size={13} className="text-cyan" />
            <span>Telemetry & Status</span>
          </div>
          <h1 className="hero-title">
            System & Session <span className="gradient-text">Telemetry</span>
          </h1>
          <p className="hero-subtitle">
            Live overview of your WhatsApp connection, memory retention, and speech capabilities.
          </p>
        </div>

        <div className="banner-uptime-box">
          <span className="uptime-label">NODE RUNTIME</span>
          <div className="uptime-pill">
            <Clock size={13} className="text-emerald" />
            <span className="mono font-bold text-white">{formatUptime(uptimeSeconds)}</span>
          </div>
        </div>
      </div>

      {/* 4-Column Balanced KPI Row */}
      <div className="telemetry-kpi-grid-4">
        <div className="glass-card kpi-card-clean">
          <div className="kpi-icon-box cyan">
            <Wifi size={18} />
          </div>
          <div>
            <div className="kpi-label">Socket Connection</div>
            <div className="kpi-val mono">Baileys WSS</div>
            <div className="kpi-sub text-emerald">&bull; Encrypted & Active</div>
          </div>
        </div>

        <div className="glass-card kpi-card-clean">
          <div className="kpi-icon-box emerald">
            <Cpu size={18} />
          </div>
          <div>
            <div className="kpi-label">Reasoning Engine</div>
            <div className="kpi-val mono">Mistral AI</div>
            <div className="kpi-sub text-cyan">&bull; 3-Key Failover Ready</div>
          </div>
        </div>

        <div className="glass-card kpi-card-clean">
          <div className="kpi-icon-box indigo">
            <Mic size={18} />
          </div>
          <div>
            <div className="kpi-label">Voice Recognition</div>
            <div className="kpi-val mono">Voxtral Mini</div>
            <div className="kpi-sub text-emerald">&bull; Audio Transcriptions</div>
          </div>
        </div>

        <div className="glass-card kpi-card-clean">
          <div className="kpi-icon-box violet">
            <Database size={18} />
          </div>
          <div>
            <div className="kpi-label">Private Database</div>
            <div className="kpi-val mono">SQLite WAL</div>
            <div className="kpi-sub text-cyan">&bull; 60-Day Retention</div>
          </div>
        </div>
      </div>

      {/* 2-Column Main Content */}
      <div className="telemetry-details-grid">
        {/* Left Column: Account & Agent Specifications */}
        <div className="glass-card spec-clean-card">
          <div className="card-title-wrap" style={{ marginBottom: '14px' }}>
            <ShieldCheck size={18} className="text-cyan" />
            <h3 className="card-title" style={{ fontSize: '0.96rem' }}>Agent System Specifications</h3>
          </div>

          <div className="spec-clean-list">
            <div className="spec-clean-row">
              <span className="spec-clean-key">Tenant Account</span>
              <span className="spec-clean-val mono">{username}</span>
            </div>
            <div className="spec-clean-row">
              <span className="spec-clean-key">AI Reasoning Model</span>
              <span className="spec-clean-val mono text-cyan">mistral-small-latest</span>
            </div>
            <div className="spec-clean-row">
              <span className="spec-clean-key">Speech Transcription Model</span>
              <span className="spec-clean-val mono text-emerald">voxtral-mini-latest</span>
            </div>
            <div className="spec-clean-row">
              <span className="spec-clean-key">Failover Redundancy</span>
              <span className="spec-clean-val text-emerald">3 API Key Slots</span>
            </div>
            <div className="spec-clean-row">
              <span className="spec-clean-key">Conversation Memory</span>
              <span className="spec-clean-val mono">Last 16 Messages / Contact</span>
            </div>
            <div className="spec-clean-row">
              <span className="spec-clean-key">Database Storage</span>
              <span className="spec-clean-val mono">Isolated Tenant DB</span>
            </div>
            <div className="spec-clean-row">
              <span className="spec-clean-key">Rolling Auto-Pruning</span>
              <span className="spec-clean-val text-cyan">60 Days (Background)</span>
            </div>
          </div>
        </div>

        {/* Right Column: Live Event Stream Terminal */}
        <div className="glass-card terminal-clean-card">
          <div className="card-title-wrap" style={{ marginBottom: '14px' }}>
            <Terminal size={18} className="text-cyan" />
            <h3 className="card-title" style={{ fontSize: '0.96rem' }}>Runtime Activity Stream</h3>
          </div>

          <div className="terminal-clean-window mono">
            {logs.map((item, idx) => (
              <div key={idx} className="terminal-clean-line">
                <span className="term-time">{item.time}</span>
                <span className={`term-tag tag-${item.level.toLowerCase().replace(/\s+/g, '')}`}>
                  [{item.level}]
                </span>
                <span className="term-text">{item.text}</span>
              </div>
            ))}
            <div className="terminal-clean-line blinking-cursor">
              <span className="term-time">--:--:--</span>
              <span className="term-tag tag-ready">[LIVE]</span>
              <span className="term-text text-cyan">Socket active &bull; Listening for incoming messages...</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
