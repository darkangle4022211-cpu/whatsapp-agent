import { useState, useRef, useEffect } from 'react';
import { 
  Cpu, 
  Key, 
  Sparkles, 
  CheckCircle2, 
  MessageSquare, 
  Sliders, 
  Code2, 
  Lock, 
  Plus, 
  ShieldCheck, 
  Flame,
  Wrench,
  Zap,
  Mic,
  Volume2,
  Square,
  Play,
  Loader2,
  AlertCircle
} from 'lucide-react';

const PERSONA_PRESETS = [
  {
    id: 'support',
    name: 'Customer Support',
    icon: MessageSquare,
    badge: 'Support',
    prompt: `You are an elite, highly professional AI customer support specialist for our business. 
Your goal is to assist clients with courtesy, patience, and clear actionable solutions.
- Always be polite, concise, and helpful.
- If you don't know specific internal account data, politely request the client to leave their name and ticket details so a human specialist can follow up.`
  },
  {
    id: 'sales',
    name: 'Sales & Inquiries',
    icon: Flame,
    badge: 'Sales',
    prompt: `You are an energetic AI Sales & Lead Qualification representative.
Your objective is to understand customer requirements, highlight our product benefits, handle objections smoothly, and guide prospects to schedule a discovery call or purchase.
- Keep responses engaging, persuasive, and structured for WhatsApp reading.`
  },
  {
    id: 'tech',
    name: 'Technical Support',
    icon: Wrench,
    badge: 'Tech',
    prompt: `You are a technical support specialist. Provide precise, structured, step-by-step troubleshooting guidance for technical inquiries.
- Ask diagnostic questions if information is missing.
- Keep steps clear, numbered, and easily executable on mobile.`
  },
  {
    id: 'concise',
    name: 'Fast Concierge',
    icon: Zap,
    badge: 'Concise',
    prompt: `You are an ultra-fast WhatsApp business assistant. Always provide direct, polite, and ultra-concise responses (maximum 2-3 sentences) suitable for quick mobile reading.`
  }
];

const VOICE_OPTIONS = [
  {
    slug: 'gb_jane_neutral',
    name: 'Jane',
    gender: 'female',
    accent: 'British',
    tone: 'Natural & Fast Response',
    badge: 'Female (UK) • Fast'
  },
  {
    slug: 'gb_jane_confident',
    name: 'Jane (Pro)',
    gender: 'female',
    accent: 'British',
    tone: 'Confident & Crisp',
    badge: 'Female (UK)'
  },
  {
    slug: 'gb_jane_frustrated',
    name: 'Jane (Energetic)',
    gender: 'female',
    accent: 'British',
    tone: 'Fast, Urgent & Direct',
    badge: 'Female (UK) • Fast'
  },
  {
    slug: 'gb_jane_sarcasm',
    name: 'Jane (Dynamic)',
    gender: 'female',
    accent: 'British',
    tone: 'Expressive & Lively',
    badge: 'Female (UK)'
  },
  {
    slug: 'gb_jane_sad',
    name: 'Jane (Gentle)',
    gender: 'female',
    accent: 'British',
    tone: 'Soft & Empathetic',
    badge: 'Female (UK)'
  },
  {
    slug: 'en_paul_excited',
    name: 'Paul (Energetic)',
    gender: 'male',
    accent: 'American',
    tone: 'Fast, Dynamic & Upbeat',
    badge: 'Male (US) • Fast'
  },
  {
    slug: 'en_paul_neutral',
    name: 'Paul',
    gender: 'male',
    accent: 'American',
    tone: 'Natural & Smooth',
    badge: 'Male (US)'
  },
  {
    slug: 'en_paul_happy',
    name: 'Paul (Cheerful)',
    gender: 'male',
    accent: 'American',
    tone: 'Friendly & Welcoming',
    badge: 'Male (US)'
  },
  {
    slug: 'en_paul_confident',
    name: 'Paul (Pro)',
    gender: 'male',
    accent: 'American',
    tone: 'Executive & Clear',
    badge: 'Male (US)'
  },
  {
    slug: 'gb_oliver_cheerful',
    name: 'Oliver (Friendly)',
    gender: 'male',
    accent: 'British',
    tone: 'Warm & Fast',
    badge: 'Male (UK) • Fast'
  },
  {
    slug: 'gb_oliver_neutral',
    name: 'Oliver',
    gender: 'male',
    accent: 'British',
    tone: 'Refined & Professional',
    badge: 'Male (UK)'
  }
];

const VARIABLE_TAGS = [
  { label: '{{customer_name}}', desc: 'Customer Name' },
  { label: '{{business_hours}}', desc: 'Business Hours' },
  { label: '{{support_email}}', desc: 'Support Email' },
  { label: '{{booking_url}}', desc: 'Booking Link' }
];

export default function PromptStudio({ 
  instructions, 
  setInstructions, 
  voice, 
  setVoice, 
  apiKey, 
  setApiKey, 
  apiKey2, 
  setApiKey2, 
  apiKey3, 
  setApiKey3,
  zernioApiKey,
  setZernioApiKey,
  onSave, 
  isSaving 
}) {
  const [activePresetId, setActivePresetId] = useState(null);
  const [genderFilter, setGenderFilter] = useState('all');
  
  // Interactive Voice Preview State
  const [playingVoiceSlug, setPlayingVoiceSlug] = useState(null);
  const [loadingVoiceSlug, setLoadingVoiceSlug] = useState(null);
  const [audioError, setAudioError] = useState(null);
  const audioInstanceRef = useRef(null);

  // Stop playback on unmount
  useEffect(() => {
    return () => {
      if (audioInstanceRef.current) {
        audioInstanceRef.current.pause();
        audioInstanceRef.current.currentTime = 0;
      }
    };
  }, []);

  const applyPreset = (preset) => {
    setInstructions(preset.prompt);
    setActivePresetId(preset.id);
  };

  const insertVariable = (tag) => {
    setInstructions(prev => prev ? `${prev} ${tag}` : tag);
  };

  // Prevent copying or cutting sensitive keys
  const preventKeyCopy = (e) => {
    e.preventDefault();
  };

  // Handle Interactive Audio Testing
  const togglePlaySample = async (e, targetSlug) => {
    e.stopPropagation();
    setAudioError(null);

    // If already playing this sample, toggle stop
    if (playingVoiceSlug === targetSlug) {
      if (audioInstanceRef.current) {
        audioInstanceRef.current.pause();
        audioInstanceRef.current.currentTime = 0;
      }
      setPlayingVoiceSlug(null);
      return;
    }

    // Stop any existing playing audio
    if (audioInstanceRef.current) {
      audioInstanceRef.current.pause();
      audioInstanceRef.current.currentTime = 0;
    }

    setLoadingVoiceSlug(targetSlug);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch('http://localhost:3001/api/voice/preview', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ voice: targetSlug })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate voice sample.');

      if (!data.audioData) throw new Error('No audio returned from server.');

      const audioSrc = `data:audio/mp3;base64,${data.audioData}`;
      const audio = new Audio(audioSrc);
      audioInstanceRef.current = audio;

      audio.onplay = () => {
        setPlayingVoiceSlug(targetSlug);
        setLoadingVoiceSlug(null);
      };

      audio.onended = () => {
        setPlayingVoiceSlug(null);
      };

      audio.onerror = () => {
        setPlayingVoiceSlug(null);
        setLoadingVoiceSlug(null);
        setAudioError('Failed to play audio sample.');
      };

      await audio.play();
    } catch (err) {
      setLoadingVoiceSlug(null);
      setPlayingVoiceSlug(null);
      setAudioError(err.message || 'Voice test error.');
    }
  };

  const charCount = (instructions || '').length;
  const estTokens = Math.ceil(charCount / 4);
  const activeKeysCount = [apiKey, apiKey2, apiKey3].filter(k => k && k.trim()).length;

  const currentVoice = VOICE_OPTIONS.find(v => v.slug === voice) || VOICE_OPTIONS[3];
  const filteredVoices = genderFilter === 'all' 
    ? VOICE_OPTIONS 
    : VOICE_OPTIONS.filter(v => v.gender === genderFilter);

  return (
    <div className="prompt-studio-container animate-fade-in">
      <form onSubmit={onSave} className="studio-unified-grid">
        {/* Left Column: Directives Canvas & Voice Persona Selector */}
        <div className="studio-canvas-col">
          <div className="glass-card prompt-editor-card">
            {/* Header & Persona Selector */}
            <div className="editor-card-header">
              <div className="header-title-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Code2 size={18} className="text-cyan" />
                  <h2 style={{ fontSize: '1rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                    System Instructions & Behavior
                  </h2>
                </div>
                <div className="meta-stats-row">
                  <span className="meta-stat-pill mono">{charCount} chars</span>
                  <span className="meta-stat-pill mono text-cyan">{estTokens} tokens</span>
                </div>
              </div>

              {/* Sleek Segmented Persona Bar */}
              <div className="persona-segmented-bar">
                <span className="persona-bar-label">
                  <Sparkles size={13} className="text-cyan" />
                  <span>Blueprints:</span>
                </span>
                <div className="persona-buttons-group">
                  {PERSONA_PRESETS.map((preset) => {
                    const Icon = preset.icon;
                    const isSelected = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`persona-seg-btn ${isSelected ? 'active' : ''}`}
                      >
                        <Icon size={13} />
                        <span>{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Context Variables Row */}
              <div className="variables-chip-bar">
                <span className="vars-bar-label">Insert Dynamic Tags:</span>
                <div className="vars-chip-list">
                  {VARIABLE_TAGS.map((tag) => (
                    <button
                      key={tag.label}
                      type="button"
                      onClick={() => insertVariable(tag.label)}
                      className="var-tag-btn"
                    >
                      <Plus size={11} />
                      <span>{tag.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Main Textarea Canvas */}
            <div className="editor-textarea-wrap">
              <textarea
                value={instructions || ''}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Write system instructions, company policies, product FAQs, and response tone guidelines here..."
                rows={12}
                className="clean-prompt-textarea"
                required
              />
            </div>
          </div>

          {/* AI Voice Persona Selection Card */}
          <div className="glass-card voice-selector-card">
            <div className="voice-selector-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Volume2 size={18} className="text-cyan" />
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                  AI Voice Persona
                </h3>
              </div>
              
              {/* Gender Filter Toggle */}
              <div className="voice-filter-tabs">
                <button
                  type="button"
                  onClick={() => setGenderFilter('all')}
                  className={`voice-filter-btn ${genderFilter === 'all' ? 'active' : ''}`}
                >
                  All Voices
                </button>
                <button
                  type="button"
                  onClick={() => setGenderFilter('female')}
                  className={`voice-filter-btn ${genderFilter === 'female' ? 'active' : ''}`}
                >
                  Female
                </button>
                <button
                  type="button"
                  onClick={() => setGenderFilter('male')}
                  className={`voice-filter-btn ${genderFilter === 'male' ? 'active' : ''}`}
                >
                  Male
                </button>
              </div>
            </div>

            <p style={{ fontSize: '0.78rem', color: 'var(--ax-text-dim)', margin: '4px 0 12px 0' }}>
              Select a voice for WhatsApp voice replies. Click <strong>Listen Sample</strong> to test each voice in real time.
            </p>

            {audioError && (
              <div className="voice-audio-error-banner animate-fade-in">
                <AlertCircle size={14} />
                <span>{audioError}</span>
              </div>
            )}

            {/* Voice Cards Grid */}
            <div className="voice-cards-grid">
              {filteredVoices.map((v) => {
                const isSelected = (voice || 'en_paul_neutral') === v.slug;
                const isPlaying = playingVoiceSlug === v.slug;
                const isLoading = loadingVoiceSlug === v.slug;

                return (
                  <div
                    key={v.slug}
                    onClick={() => setVoice(v.slug)}
                    className={`voice-option-card ${isSelected ? 'selected' : ''}`}
                  >
                    <div className="voice-option-top">
                      <div className="voice-option-identity">
                        <span className="voice-name">{v.name}</span>
                        <span className={`voice-gender-pill ${v.gender}`}>
                          {v.badge}
                        </span>
                      </div>
                      <div className={`voice-radio-circle ${isSelected ? 'checked' : ''}`}>
                        {isSelected && <div className="voice-radio-inner" />}
                      </div>
                    </div>
                    
                    <div className="voice-option-bottom">
                      <span className="voice-tone-text">{v.tone}</span>

                      {/* Interactive Audio Test / Preview Button */}
                      <button
                        type="button"
                        onClick={(e) => togglePlaySample(e, v.slug)}
                        disabled={isLoading}
                        className={`voice-sample-btn ${isPlaying ? 'playing' : ''} ${isLoading ? 'loading' : ''}`}
                        title={isPlaying ? 'Stop playback' : `Listen to sample of ${v.name}`}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 size={11} className="spin-icon" />
                            <span>Loading...</span>
                          </>
                        ) : isPlaying ? (
                          <>
                            <Square size={10} style={{ fill: 'currentColor' }} />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Play size={10} style={{ fill: 'currentColor' }} />
                            <span>Listen Sample</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Key Vault & Deploy Action */}
        <div className="studio-settings-col">
          {/* Main Save / Deploy Action */}
          <button
            type="submit"
            disabled={isSaving}
            className="btn-glow-primary studio-deploy-btn"
          >
            {isSaving ? (
              <span>Deploying Changes...</span>
            ) : (
              <>
                <CheckCircle2 size={17} />
                <span>Deploy Configuration</span>
              </>
            )}
          </button>

          {/* Active Voice Summary Widget */}
          <div className="glass-card active-voice-summary-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Mic size={16} className="text-cyan" />
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF' }}>Active Voice</span>
              </div>
              <span className="voice-active-badge">
                {currentVoice.gender === 'female' ? '👩 Female' : '👨 Male'}
              </span>
            </div>
            
            <div style={{ marginTop: '8px', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
              <span style={{ fontSize: '1rem', fontWeight: 800, color: '#FFFFFF' }}>{currentVoice.name}</span>
              <span style={{ fontSize: '0.74rem', color: 'var(--ax-text-dim)' }}>({currentVoice.accent})</span>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
              <p style={{ fontSize: '0.72rem', color: 'var(--ax-text-muted)', margin: 0 }}>
                {currentVoice.tone}
              </p>
              
              <button
                type="button"
                onClick={(e) => togglePlaySample(e, currentVoice.slug)}
                className={`active-test-sample-btn ${playingVoiceSlug === currentVoice.slug ? 'playing' : ''}`}
              >
                {loadingVoiceSlug === currentVoice.slug ? (
                  <Loader2 size={11} className="spin-icon" />
                ) : playingVoiceSlug === currentVoice.slug ? (
                  <>
                    <Square size={10} style={{ fill: 'currentColor' }} />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play size={10} style={{ fill: 'currentColor' }} />
                    <span>Test Voice</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* 3-Slot Secure API Key Vault (Protected & Non-Viewable) */}
          <div className="glass-card key-vault-card-clean">
            <div className="vault-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Key size={16} className="text-cyan" />
                <h3 style={{ fontSize: '0.92rem', fontWeight: 700, margin: 0, color: '#FFFFFF' }}>
                  Mistral API Key Slots
                </h3>
              </div>
              <span className={`vault-status-badge ${activeKeysCount > 0 ? 'emerald' : 'cyan'}`}>
                {activeKeysCount > 0 ? `${activeKeysCount}/3 Configured` : '0/3 Configured'}
              </span>
            </div>

            <p style={{ fontSize: '0.76rem', color: 'var(--ax-text-dim)', margin: '8px 0 14px 0', lineHeight: 1.45 }}>
              Keys are encrypted at rest. For security, active keys are permanently masked and cannot be viewed or copied.
            </p>

            <div className="vault-inputs-stack">
              {/* Slot 1 */}
              <div className="vault-slot-item">
                <div className="slot-label-row">
                  <span className="slot-title primary">Slot 1 &bull; Primary Key</span>
                  <span className="slot-tag active">{apiKey ? 'Protected' : 'Required'}</span>
                </div>
                <div className="key-input-wrapper">
                  <Lock size={13} className="key-lock-icon" />
                  <input
                    type="password"
                    placeholder={apiKey ? "•••••••••••••••••••••••• (Encrypted)" : "Enter new API key..."}
                    value={apiKey || ''}
                    onChange={(e) => setApiKey(e.target.value)}
                    onCopy={preventKeyCopy}
                    onCut={preventKeyCopy}
                    onContextMenu={preventKeyCopy}
                    autoComplete="new-password"
                    spellCheck="false"
                    className="key-input mono secure-key-field"
                    required={!apiKey}
                  />
                </div>
              </div>

              {/* Slot 2 */}
              <div className="vault-slot-item">
                <div className="slot-label-row">
                  <span className="slot-title">Slot 2 &bull; Fallback Key 1</span>
                  <span className="slot-tag">{apiKey2 ? 'Protected' : 'Optional'}</span>
                </div>
                <div className="key-input-wrapper">
                  <Lock size={13} className="key-lock-icon" />
                  <input
                    type="password"
                    placeholder={apiKey2 ? "•••••••••••••••••••••••• (Encrypted)" : "Optional fallback key..."}
                    value={apiKey2 || ''}
                    onChange={(e) => setApiKey2(e.target.value)}
                    onCopy={preventKeyCopy}
                    onCut={preventKeyCopy}
                    onContextMenu={preventKeyCopy}
                    autoComplete="new-password"
                    spellCheck="false"
                    className="key-input mono secure-key-field"
                  />
                </div>
              </div>

              {/* Slot 3 */}
              <div className="vault-slot-item">
                <div className="slot-label-row">
                  <span className="slot-title">Slot 3 &bull; Fallback Key 2</span>
                  <span className="slot-tag">{apiKey3 ? 'Protected' : 'Optional'}</span>
                </div>
                <div className="key-input-wrapper">
                  <Lock size={13} className="key-lock-icon" />
                  <input
                    type="password"
                    placeholder={apiKey3 ? "•••••••••••••••••••••••• (Encrypted)" : "Optional fallback key..."}
                    value={apiKey3 || ''}
                    onChange={(e) => setApiKey3(e.target.value)}
                    onCopy={preventKeyCopy}
                    onCut={preventKeyCopy}
                    onContextMenu={preventKeyCopy}
                    autoComplete="new-password"
                    spellCheck="false"
                    className="key-input mono secure-key-field"
                  />
                </div>
              </div>

              {/* Zernio Key */}
              <div className="vault-slot-item">
                <div className="slot-label-row">
                  <span className="slot-title">Social Media &bull; Zernio API Key</span>
                  <span className="slot-tag">{zernioApiKey ? 'Protected' : 'Optional'}</span>
                </div>
                <div className="key-input-wrapper">
                  <Lock size={13} className="key-lock-icon" />
                  <input
                    type="password"
                    placeholder={zernioApiKey ? "•••••••••••••••••••••••• (Encrypted)" : "Enter Zernio API Key..."}
                    value={zernioApiKey || ''}
                    onChange={(e) => setZernioApiKey(e.target.value)}
                    onCopy={preventKeyCopy}
                    onCut={preventKeyCopy}
                    onContextMenu={preventKeyCopy}
                    autoComplete="new-password"
                    spellCheck="false"
                    className="key-input mono secure-key-field"
                  />
                </div>
              </div>
            </div>

            <div className="vault-footer-links">
              <div className="failover-notice">
                <ShieldCheck size={13} className="text-emerald" />
                <span>Zero-Exposure Key Protection</span>
              </div>
            </div>
          </div>

          {/* Compact Specs Card */}
          <div className="glass-card runtime-specs-clean">
            <h4 style={{ fontSize: '0.82rem', fontWeight: 700, margin: '0 0 10px 0', color: 'var(--ax-text-muted)' }}>
              Runtime Architecture
            </h4>
            <div className="specs-list-compact">
              <div className="spec-item-compact">
                <span>Reasoning Model</span>
                <span className="mono text-cyan">mistral-small</span>
              </div>
              <div className="spec-item-compact">
                <span>Voice STT & TTS</span>
                <span className="mono text-emerald">voxtral-mini</span>
              </div>
              <div className="spec-item-compact">
                <span>Retention Memory</span>
                <span className="mono">60 Days</span>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
