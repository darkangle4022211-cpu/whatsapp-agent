import { useState } from 'react';
import { 
  Smartphone, 
  CheckCircle2, 
  Power, 
  RefreshCw, 
  MessageSquare,
  ArrowRight,
  ShieldAlert,
  QrCode,
  KeyRound,
  Copy,
  Check,
  ExternalLink,
  Phone,
  Sparkles
} from 'lucide-react';

export default function WhatsAppBridge({ 
  status, 
  qrCode, 
  pairingCode,
  onStart, 
  onLogoutBot,
  onNavigateToSimulator,
  onOpenLiveCall
}) {
  const [pairingMethod, setPairingMethod] = useState('phone'); // 'phone' | 'qr'
  const [phoneNumber, setPhoneNumber] = useState('');
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePhoneSubmit = (e) => {
    e.preventDefault();
    if (!phoneNumber || !phoneNumber.trim()) return;
    setIsSubmitting(true);
    onStart(phoneNumber.trim());
    setTimeout(() => setIsSubmitting(false), 2000);
  };

  const handleQrSubmit = () => {
    onStart(null);
  };

  const handleCopyCode = () => {
    const rawCode = (pairingCode || '').replace(/-/g, '');
    navigator.clipboard.writeText(rawCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className="clean-bridge-container animate-fade-in">
      {/* STATE 0: BLOCKED / SUSPENDED */}
      {status === 'blocked' && (
        <div className="glass-card clean-status-card suspended animate-fade-in">
          <div className="status-icon-circle danger">
            <ShieldAlert size={34} />
          </div>
          <h2 className="clean-card-title danger-text">Account Suspended</h2>
          <p className="clean-card-desc">
            Your WhatsApp agent has been temporarily suspended by the administrator. Message processing is paused.
          </p>
        </div>
      )}

      {/* STATE 1: DISCONNECTED (CHOOSE PAIRING METHOD) */}
      {status === 'disconnected' && !pairingCode && !qrCode && (
        <div className="glass-card clean-status-card animate-fade-in">
          {/* Top Method Switcher Tabs */}
          <div className="bridge-mode-switch">
            <button
              type="button"
              onClick={() => setPairingMethod('phone')}
              className={`mode-tab-btn ${pairingMethod === 'phone' ? 'active' : ''}`}
            >
              <Smartphone size={15} />
              <span>Mobile Phone Code (Same Device)</span>
            </button>
            <button
              type="button"
              onClick={() => setPairingMethod('qr')}
              className={`mode-tab-btn ${pairingMethod === 'qr' ? 'active' : ''}`}
            >
              <QrCode size={15} />
              <span>QR Code (Scan with Camera)</span>
            </button>
          </div>

          {/* METHOD A: PHONE NUMBER PAIRING CODE (ZERO CAMERA REQUIRED) */}
          {pairingMethod === 'phone' ? (
            <div className="bridge-form-section animate-fade-in">
              <div className="status-icon-circle cyan" style={{ margin: '14px auto 10px auto' }}>
                <KeyRound size={32} />
              </div>
              <h2 className="clean-card-title">Link with Phone Number</h2>
              <p className="clean-card-desc">
                Perfect if you are using RYOW.io on the same phone as your WhatsApp. No camera or second screen needed.
              </p>

              <form onSubmit={handlePhoneSubmit} className="bridge-phone-form">
                <div className="phone-input-wrapper">
                  <Phone size={16} className="phone-field-icon" />
                  <input
                    type="tel"
                    placeholder="Enter phone with country code (e.g. +1 555 123 4567)"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    required
                    className="bridge-phone-input mono"
                  />
                </div>

                <button 
                  type="submit" 
                  disabled={isSubmitting || !phoneNumber.trim()}
                  className="btn-glow-primary btn-large-cta"
                >
                  {isSubmitting ? (
                    <span>Requesting Code...</span>
                  ) : (
                    <>
                      <span>Get 8-Digit Pairing Code</span>
                      <ArrowRight size={17} />
                    </>
                  )}
                </button>
              </form>
            </div>
          ) : (
            /* METHOD B: QR CODE SCANNER (FOR DESKTOP / 2ND SCREEN) */
            <div className="bridge-form-section animate-fade-in">
              <div className="status-icon-circle cyan" style={{ margin: '14px auto 10px auto' }}>
                <QrCode size={32} />
              </div>
              <h2 className="clean-card-title">Scan QR Code</h2>
              <p className="clean-card-desc">
                If you are on a computer or tablet, generate a QR code and scan it with your phone's WhatsApp camera.
              </p>

              <button onClick={handleQrSubmit} className="btn-glow-primary btn-large-cta">
                <span>Generate QR Code</span>
                <ArrowRight size={17} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* STATE 2: DISPLAYING PAIRING CODE (SAME PHONE) */}
      {pairingCode && status !== 'connected' && (
        <div className="glass-card clean-status-card animate-fade-in">
          <div className="status-icon-circle emerald" style={{ margin: '0 auto 12px auto' }}>
            <KeyRound size={32} />
          </div>

          <h2 className="clean-card-title">Enter This Code on WhatsApp</h2>
          <p className="clean-card-desc" style={{ marginBottom: '14px' }}>
            Open WhatsApp on this phone and enter the 8-character pairing code below:
          </p>

          {/* Large Glowing Code Box */}
          <div className="glowing-code-display-box">
            <span className="pairing-code-digits mono">{pairingCode}</span>
          </div>

          {/* Action Row */}
          <div className="code-action-buttons-row">
            <button 
              type="button" 
              onClick={handleCopyCode} 
              className={`btn-copy-code ${copied ? 'copied' : ''}`}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              <span>{copied ? 'Code Copied!' : 'Copy Code'}</span>
            </button>

            <a 
              href="whatsapp://" 
              className="btn-open-whatsapp"
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink size={15} />
              <span>Open WhatsApp</span>
            </a>
          </div>

          {/* 3 Step Instruction Cards */}
          <div className="pairing-steps-box">
            <div className="pairing-step-item">
              <span className="step-num">1</span>
              <span>Open WhatsApp ➔ <strong>Settings ➔ Linked Devices</strong></span>
            </div>
            <div className="pairing-step-item">
              <span className="step-num">2</span>
              <span>Tap <strong>Link with phone number instead</strong></span>
            </div>
            <div className="pairing-step-item">
              <span className="step-num">3</span>
              <span>Enter or paste the code <strong>{pairingCode}</strong></span>
            </div>
          </div>

          <div className="pairing-status-pill" style={{ marginTop: '16px' }}>
            <RefreshCw size={13} className="animate-spin text-amber" />
            <span>Waiting for WhatsApp confirmation...</span>
          </div>
        </div>
      )}

      {/* STATE 3: DISPLAYING QR PAIRING SCANNER */}
      {status === 'qr' && qrCode && !pairingCode && (
        <div className="glass-card clean-status-card animate-fade-in">
          <h2 className="clean-card-title" style={{ marginBottom: '6px' }}>Scan QR Code</h2>
          <p className="clean-card-desc" style={{ marginBottom: '16px' }}>
            Open WhatsApp &gt; <strong>Settings &gt; Linked Devices &gt; Link a Device</strong>
          </p>

          {/* QR Container */}
          <div className="clean-qr-wrapper">
            <div className="clean-qr-inner">
              <img src={qrCode} alt="WhatsApp QR Code" className="qr-img-element" />
              <div className="qr-laser-line"></div>
            </div>
          </div>

          <div className="pairing-status-pill" style={{ margin: '14px 0' }}>
            <RefreshCw size={13} className="animate-spin text-amber" />
            <span>Waiting for phone camera scan...</span>
          </div>

          <button 
            type="button" 
            onClick={() => {
              setPairingMethod('phone');
              onLogoutBot();
            }}
            className="switch-to-phone-link"
          >
            Switch to Phone Number Pairing Code instead
          </button>
        </div>
      )}

      {/* STATE 4: LIVE CONNECTED */}
      {status === 'connected' && (
        <div className="glass-card clean-status-card connected-state animate-fade-in">
          <div className="status-icon-circle emerald pulse">
            <CheckCircle2 size={38} />
          </div>

          <h2 className="clean-card-title success-text">WhatsApp Bot is Active</h2>
          <p className="clean-card-desc">
            Your AI assistant is connected and actively answering incoming messages, processing voice notes, and scanning attached documents.
          </p>

          {/* Active Feature Badges */}
          <div className="active-bridge-features-row">
            <div className="feature-status-chip">
              <Sparkles size={12} className="text-cyan" />
              <span>Mistral OCR Document Scanner Active</span>
            </div>
          </div>

          <div className="clean-actions-row" style={{ marginTop: '16px' }}>
            {onNavigateToSimulator && (
              <button onClick={onNavigateToSimulator} className="btn-glow-primary">
                <MessageSquare size={16} />
                <span>Test in Chat Simulator</span>
              </button>
            )}

            <button onClick={onLogoutBot} className="btn-outline-danger">
              <Power size={15} />
              <span>Disconnect WhatsApp</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
