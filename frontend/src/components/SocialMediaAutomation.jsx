import { useState, useEffect } from 'react';
import { 
  Share2, 
  Key, 
  Sparkles, 
  CheckCircle2, 
  AlertCircle, 
  Save, 
  Loader2, 
  Copy, 
  ExternalLink,
  Zap,
  Globe,
  MessageCircle,
  Clock,
  ShieldCheck,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Radio,
  CalendarClock,
  Trash2,
  Bell
} from 'lucide-react';

export default function SocialMediaAutomation({
  geminiApiKey,
  setGeminiApiKey,
  geminiApiKey2,
  setGeminiApiKey2,
  zernioApiKey,
  setZernioApiKey,
  designatedSocialNumber,
  setDesignatedSocialNumber,
  apiKey,
  setApiKey,
  apiKey2,
  setApiKey2,
  apiKey3,
  socialPostingInstructions,
  setSocialPostingInstructions,
  imageInstructions,
  setImageInstructions,
  lastBrainPostTime,
  onSave,
  isSaving,
  instructions,
  voice
}) {
  const [showGemini1, setShowGemini1] = useState(false);
  const [showGemini2, setShowGemini2] = useState(false);
  const [showZernio, setShowZernio] = useState(false);

  const [isTriggeringCycle, setIsTriggeringCycle] = useState(false);
  const [triggerStatus, setTriggerStatus] = useState(null);

  // Scheduled Jobs & Cron State
  const [scheduledJobs, setScheduledJobs] = useState([]);
  const [isLoadingJobs, setIsLoadingJobs] = useState(false);

  const fetchJobs = async () => {
    try {
      setIsLoadingJobs(true);
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:3001/api/cron/jobs', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.jobs) {
        setScheduledJobs(data.jobs);
      }
    } catch (e) {
      console.warn("Failed to fetch scheduled jobs:", e);
    } finally {
      setIsLoadingJobs(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  const handleDeleteJob = async (jobId) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`http://localhost:3001/api/cron/jobs/${jobId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setScheduledJobs(prev => prev.filter(j => j.id !== jobId));
      }
    } catch (e) {
      console.warn("Delete job error:", e);
    }
  };

  const handleTriggerCycle = async () => {
    setIsTriggeringCycle(true);
    setTriggerStatus(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:3001/api/social/run-cycle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (res.ok) {
        setTriggerStatus({ type: 'success', message: 'Social automation cycle initiated in background!' });
      } else {
        throw new Error(data.error || 'Failed to trigger cycle');
      }
    } catch (err) {
      setTriggerStatus({ type: 'error', message: err.message || 'Trigger failed.' });
    } finally {
      setIsTriggeringCycle(false);
    }
  };

  const handlePaste = async (setter) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setter(text.trim());
    } catch (e) {
      console.warn("Clipboard read error:", e);
    }
  };

  const isKeyActive = (k) => Boolean(k && k.trim() && !k.includes('••••'));

  return (
    <div className="social-automation-container animate-fade-in">
      {/* Hero Banner */}
      <div className="cyber-hero-banner">
        <div className="hero-banner-content">
          <div className="hero-badge">
            <Share2 size={13} className="text-cyan" />
            <span>Autonomous Multi-Platform Social Brain</span>
          </div>
          <h1 className="hero-title">
            Social Media <span className="gradient-text">Automation</span>
          </h1>
          <p className="hero-subtitle">
            Auto-generate viral posts with <strong>Google Gemini Nano-Banana / Imagen AI</strong>, publish across Instagram, Facebook, X, & LinkedIn, and auto-reply to comments 24/7.
          </p>
        </div>

        <div className="hero-actions-box">
          <button 
            onClick={handleTriggerCycle} 
            disabled={isTriggeringCycle}
            className="btn-glow-emerald"
          >
            {isTriggeringCycle ? (
              <>
                <Loader2 size={16} className="spin-icon" />
                <span>Running Cycle...</span>
              </>
            ) : (
              <>
                <Zap size={16} />
                <span>Trigger Social Cycle Now</span>
              </>
            )}
          </button>
        </div>
      </div>

      {triggerStatus && (
        <div className={`status-banner ${triggerStatus.type} animate-fade-in`}>
          {triggerStatus.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{triggerStatus.message}</span>
        </div>
      )}

      {/* 2-Column Grid: Left (API Slots Control Center), Right (Automation Status & Platform Telemetry) */}
      <div className="social-grid-layout">
        
        {/* LEFT: MASTER API SLOTS CONTROL CENTER */}
        <div className="glass-card api-slots-master-card">
          <div className="clean-card-header">
            <div>
              <h2 className="clean-card-title">API Slots Control Center</h2>
              <p className="clean-card-desc">Configure your API credentials with automatic multi-slot failover protection.</p>
            </div>
            <div className="feature-status-chip">
              <ShieldCheck size={13} className="text-emerald" />
              <span>Multi-Slot Protected</span>
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); onSave(); }} className="api-slots-form">
            
            {/* 1. ZERNIO MULTI-PLATFORM API SLOT */}
            <div className="api-group-box">
              <div className="api-group-header">
                <div className="group-title-row">
                  <div className="group-icon-circle blue">
                    <Globe size={16} />
                  </div>
                  <div>
                    <h3 className="group-title">Zernio Social Media API</h3>
                    <span className="group-subtext">Instagram • Facebook • X/Twitter • LinkedIn • TikTok</span>
                  </div>
                </div>
                <a href="https://zernio.com/signup" target="_blank" rel="noreferrer" className="link-external">
                  <span>Get Key</span>
                  <ExternalLink size={11} />
                </a>
              </div>

              <div className="slot-input-row">
                <label className="slot-label">
                  <span>Zernio API Key</span>
                  <span className={`slot-status-pill ${zernioApiKey ? 'active' : 'empty'}`}>
                    {zernioApiKey ? '● Connected' : '○ Not set'}
                  </span>
                </label>
                <div className="slot-input-wrap">
                  <Key size={16} className="slot-icon" />
                  <input
                    type={showZernio ? 'text' : 'password'}
                    value={zernioApiKey}
                    onChange={(e) => setZernioApiKey(e.target.value)}
                    placeholder="Enter your Zernio API Key"
                    className="slot-input"
                  />
                  <button type="button" onClick={() => setShowZernio(!showZernio)} className="slot-btn-icon" title="Toggle visibility">
                    {showZernio ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                  <button type="button" onClick={() => handlePaste(setZernioApiKey)} className="slot-btn-icon" title="Paste from clipboard">
                    <Copy size={14} />
                  </button>
                </div>
              </div>

              {/* Designated Social Number Slot */}
              <div className="slot-input-row">
                <label className="slot-label">
                  <span>Authorized WhatsApp Number or ID</span>
                  <span className={`slot-status-pill ${designatedSocialNumber ? 'active' : 'empty'}`}>
                    {designatedSocialNumber ? '● Restricted' : '○ Anyone'}
                  </span>
                </label>
                <p style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)', margin: '-4px 0 6px 0', lineHeight: 1.3 }}>
                  Enter the full international number <strong style={{ color: 'rgba(255,255,255,0.65)' }}>without + or spaces</strong> (e.g. 923001234567 for Pakistan). Only this number can trigger social media posts.
                </p>
                <div className="slot-input-wrap">
                  <Key size={16} className="slot-icon" />
                  <input
                    type="text"
                    value={designatedSocialNumber || ''}
                    onChange={(e) => {
                      // Auto-strip non-numeric characters (except @) for cleaner JIDs
                      const cleaned = e.target.value.replace(/[^0-9@_]/g, '');
                      setDesignatedSocialNumber(cleaned);
                    }}
                    placeholder="e.g. 923001234567"
                    className="slot-input"
                    inputMode="numeric"
                    title="Enter full international number without + or spaces. Only this WhatsApp number will be authorized to trigger social media posts."
                  />
                  <button type="button" onClick={() => handlePaste(setDesignatedSocialNumber)} className="slot-btn-icon" title="Paste from clipboard">
                    <Copy size={14} />
                  </button>
                </div>
              </div>
            </div>

            {/* 3. AUTOMATION POSTING STRATEGY */}
            <div className="api-group-box">
              <div className="api-group-header">
                <div className="group-title-row">
                  <div className="group-icon-circle emerald">
                    <CheckCircle2 size={16} />
                  </div>
                  <div>
                    <h3 className="group-title">Automation Posting Strategy</h3>
                    <span className="group-subtext">Instruct the agent on what to write and focus on when posting</span>
                  </div>
                </div>
              </div>

              <div className="slot-input-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <label className="slot-label" style={{ marginBottom: '8px' }}>
                  <span>Text & Topic Instructions</span>
                </label>
                <textarea
                  value={socialPostingInstructions || ''}
                  onChange={(e) => setSocialPostingInstructions(e.target.value)}
                  placeholder="e.g. Always generate posts about our call center services and hiring, use engaging hooks, and end with clear calls-to-action."
                  className="studio-input"
                  style={{ width: '100%', minHeight: '85px', background: 'rgba(0,0,0,0.2)', border: '1px solid var(--ax-border)', borderRadius: '8px', padding: '12px', color: '#fff', fontSize: '0.9rem', resize: 'vertical' }}
                />
              </div>
            </div>

            {/* 4. AI IMAGE GENERATION STYLE & AESTHETIC GUIDELINES */}
            <div className="api-group-box">
              <div className="api-group-header">
                <div className="group-title-row">
                  <div className="group-icon-circle purple">
                    <ImageIcon size={16} />
                  </div>
                  <div>
                    <h3 className="group-title">AI Image Generation Style Guidelines</h3>
                    <span className="group-subtext">Instruct the AI on what kind of visual aesthetics, themes, and colors to generate</span>
                  </div>
                </div>
              </div>

              {/* Preset Style Chips */}
              <div style={{ marginBottom: '12px' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ax-text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Quick Visual Style Presets (Click to apply):
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { label: '🚀 Tech & Futuristic', style: 'Modern sleek high-tech corporate aesthetic with dark blue (#000839) to electric cyan (#00F5FF) neon gradients, holographic UI analytics, isometric 3D geometry, and crisp lighting.' },
                    { label: '✨ Clean & Minimalist', style: 'Minimalist, elegant, clean modern design with subtle shadows, ample white space, refined typography, and high-end aesthetic.' },
                    { label: '🔥 Bold & High-Energy', style: 'High-contrast, bold vibrant visual with punchy eye-catching color accents, strong dynamic composition, and impactful graphic layout.' },
                    { label: '📸 Realistic Photography', style: 'Professional editorial photography, natural warm lighting, shallow depth of field, authentic corporate setting with 4K clarity.' },
                    { label: '💎 Luxury & Premium', style: 'Sophisticated luxury aesthetic with deep dark tones, gold and obsidian glass accents, subtle glowing highlights, and premium finish.' }
                  ].map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setImageInstructions(preset.style)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '16px',
                        border: '1px solid rgba(168, 85, 247, 0.25)',
                        background: 'rgba(168, 85, 247, 0.08)',
                        color: '#D8B4FE',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(168, 85, 247, 0.2)';
                        e.currentTarget.style.borderColor = 'rgba(168, 85, 247, 0.5)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'rgba(168, 85, 247, 0.08)';
                        e.currentTarget.style.borderColor = 'rgba(168, 85, 247, 0.25)';
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="slot-input-row" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <label className="slot-label" style={{ marginBottom: '8px' }}>
                  <span>Image Style Instructions</span>
                </label>
                <textarea
                  value={imageInstructions || ''}
                  onChange={(e) => setImageInstructions(e.target.value)}
                  placeholder="e.g. Dark corporate blue and electric teal gradient backgrounds, futuristic holographic screens, 3D clean geometry, professional tech atmosphere. Avoid messy cartoons, blurry figures, or childish graphics."
                  className="studio-input"
                  style={{ width: '100%', minHeight: '95px', background: 'rgba(0,0,0,0.2)', border: '1px solid var(--ax-border)', borderRadius: '8px', padding: '12px', color: '#fff', fontSize: '0.9rem', resize: 'vertical' }}
                />
              </div>
            </div>

            {/* Save Buttons Row */}
            <div className="api-slots-save-row">
              <button 
                type="submit" 
                disabled={isSaving}
                className="btn-glow-primary save-all-slots-btn"
              >
                {isSaving ? (
                  <>
                    <Loader2 size={16} className="spin-icon" />
                    <span>Saving API Slots...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Save All API Key Slots</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* RIGHT: AUTOMATION STATUS & LIVE PLATFORMS */}
        <div className="social-status-column">
          
          {/* Engine Status Card */}
          <div className="glass-card social-engine-card">
            <h3 className="clean-card-title">Automation Engine Status</h3>
            <p className="clean-card-desc">Real-time status of your 24/7 background social media manager.</p>

            <div className="engine-metrics-list">
              <div className="engine-metric-item">
                <div className="metric-icon-box cyan">
                  <Clock size={16} />
                </div>
                <div className="metric-info">
                  <span className="metric-title">Auto-Posting Schedule</span>
                  <span className="metric-val">Every 24 Hours (Self-Optimizing)</span>
                </div>
              </div>

              <div className="engine-metric-item">
                <div className="metric-icon-box emerald">
                  <MessageCircle size={16} />
                </div>
                <div className="metric-info">
                  <span className="metric-title">Auto-Comment Replier</span>
                  <span className="metric-val">Active (Scans every 15 minutes)</span>
                </div>
              </div>

              <div className="engine-metric-item">
                <div className="metric-icon-box purple">
                  <Sparkles size={16} />
                </div>
                <div className="metric-info">
                  <span className="metric-title">Image Synthesis Engine</span>
                  <span className="metric-val">FLUX.1 High-Definition Engine</span>
                </div>
              </div>

              <div className="engine-metric-item">
                <div className="metric-icon-box blue">
                  <Globe size={16} />
                </div>
                <div className="metric-info">
                  <span className="metric-title">Last Automated Post</span>
                  <span className="metric-val mono">{lastBrainPostTime ? new Date(lastBrainPostTime).toLocaleString() : 'Pending First Cycle'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Autonomous Cron Jobs & Scheduled Tasks Card */}
          <div className="glass-card" style={{ marginTop: '0px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 className="clean-card-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CalendarClock size={18} className="text-cyan" />
                  <span>Scheduled Tasks & Cron Jobs</span>
                </h3>
                <p className="clean-card-desc">Active reminders, AI content tasks, and scheduled posts.</p>
              </div>
              <button 
                type="button" 
                onClick={fetchJobs} 
                className="slot-btn-icon" 
                title="Refresh jobs"
                style={{ width: '28px', height: '28px' }}
              >
                <Zap size={14} className={isLoadingJobs ? 'spin-icon' : ''} />
              </button>
            </div>

            {scheduledJobs.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', border: '1px dashed var(--ax-border)' }}>
                <Bell size={20} style={{ margin: '0 auto 8px', color: 'var(--text-muted)' }} />
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '4px' }}>No scheduled tasks active</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                  Tell your WhatsApp bot anytime: <em>"Remind me every day at 9 PM to..."</em>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                {scheduledJobs.map(job => (
                  <div key={job.id} style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    padding: '10px 12px', 
                    background: 'rgba(255,255,255,0.03)', 
                    border: '1px solid var(--ax-border)', 
                    borderRadius: '8px' 
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 'bold', color: 'var(--color-primary)', background: 'rgba(0, 245, 255, 0.1)', padding: '1px 6px', borderRadius: '4px' }}>
                          #{job.id}
                        </span>
                        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {job.description}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', gap: '10px' }}>
                        <span>⏰ {job.schedule_type === 'cron' ? `Cron (${job.cron_expression})` : 'One-Time'}</span>
                        <span>⏳ Next: <strong style={{ color: 'var(--color-cyan)' }}>{job.nextRunFormatted || 'Pending'}</strong></span>
                      </div>
                    </div>
                    <button 
                      type="button" 
                      onClick={() => handleDeleteJob(job.id)}
                      className="slot-btn-icon"
                      title="Cancel Task"
                      style={{ color: '#ff4d4f', width: '28px', height: '28px', marginLeft: '8px' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Connected Social Platforms */}
          <div className="glass-card connected-platforms-card">
            <h3 className="clean-card-title">Target Social Channels</h3>
            <p className="clean-card-desc">Posts are automatically formatted and published across all linked accounts.</p>

            <div className="platforms-badge-grid">
              <div className="platform-pill instagram">
                <Radio size={15} />
                <span>Instagram</span>
              </div>
              <div className="platform-pill facebook">
                <Globe size={15} />
                <span>Facebook</span>
              </div>
              <div className="platform-pill twitter">
                <Share2 size={15} />
                <span>X (Twitter)</span>
              </div>
              <div className="platform-pill linkedin">
                <MessageCircle size={15} />
                <span>LinkedIn</span>
              </div>
            </div>
          </div>

          {/* Quick Guide */}
          <div className="glass-card how-it-works-card">
            <h4 className="how-title">How Social Brain Works</h4>
            <ol className="how-steps-list">
              <li><strong>Analyzes History:</strong> Studies your previous 20 posts to see what got the most likes & comments.</li>
              <li><strong>Generates High-Performing Content:</strong> Writes viral copy adhering to your brand voice.</li>
              <li><strong>Generates AI Graphics:</strong> Uses Gemini Nano-Banana / Imagen to create 1024×1024 artwork.</li>
              <li><strong>Auto-Publishes & Engages:</strong> Posts to your social profiles and replies to incoming comments every 15 minutes.</li>
            </ol>
          </div>

        </div>

      </div>
    </div>
  );
}
