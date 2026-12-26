import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import logoImg from './assets/logo.png';
import { 
  Bot, 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  Sparkles, 
  ArrowRight, 
  ShieldCheck, 
  AlertCircle,
  Zap,
  Cpu,
  Layers
} from 'lucide-react';

const API_URL = 'http://localhost:3001/api';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed. Please verify credentials.');

      localStorage.setItem('token', data.token);
      localStorage.setItem('role', data.role);
      localStorage.setItem('username', username);

      if (data.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickFill = (u, p) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div className="login-cinema-wrapper">
      {/* Dynamic Ambient Background Meshes */}
      <div className="cinema-mesh mesh-1"></div>
      <div className="cinema-mesh mesh-2"></div>
      <div className="cinema-mesh mesh-3"></div>

      <div className="login-cinema-container">
        {/* Left / Hero Feature Branding */}
        <div className="login-hero-showcase">
          <div className="hero-brand-badge">
            <Sparkles size={13} className="text-cyan" />
            <span>ENTERPRISE AI ORCHESTRATION</span>
          </div>

          <div className="hero-brand-title">
            <div className="brand-logo-box large">
              <img src={logoImg} alt="RYOW Logo" className="brand-logo-img" />
            </div>
            <h1>RYOW<span className="text-cyan">.io</span></h1>
          </div>

          <p className="hero-description">
            Next-generation autonomous WhatsApp AI agent platform powered by Baileys protocol and Mistral Neural reasoning.
          </p>

          <div className="hero-feature-pills">
            <div className="feature-pill">
              <Zap size={15} className="text-cyan" />
              <span>Sub-second inference streaming</span>
            </div>
            <div className="feature-pill">
              <Cpu size={15} className="text-indigo" />
              <span>Multi-turn contextual memory</span>
            </div>
            <div className="feature-pill">
              <Layers size={15} className="text-emerald" />
              <span>Isolated multi-tenant sandboxes</span>
            </div>
          </div>
        </div>

        {/* Right / Auth Form Glass Card */}
        <div className="glass-card login-auth-card animate-slide-up">
          <div className="auth-card-header">
            <h2 className="auth-card-title">Console Sign In</h2>
            <p className="auth-card-subtitle">Authenticate your session to access tenant workspace</p>
          </div>

          {error && (
            <div className="auth-error-banner animate-fade-in">
              <AlertCircle size={17} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="auth-form-body">
            <div className="form-group">
              <label className="form-field-label">Username or Tenant ID</label>
              <div className="key-input-wrapper">
                <User size={16} className="key-lock-icon" />
                <input 
                  type="text" 
                  placeholder="e.g. admin or client1"
                  value={username} 
                  onChange={e => setUsername(e.target.value)} 
                  required 
                  className="key-input"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-field-label">Password</label>
              <div className="key-input-wrapper">
                <Lock size={16} className="key-lock-icon" />
                <input 
                  type={showPassword ? 'text' : 'password'} 
                  placeholder="Enter your security password"
                  value={password} 
                  onChange={e => setPassword(e.target.value)} 
                  required 
                  className="key-input"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="key-toggle-btn"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button 
              type="submit" 
              className="btn-glow-primary auth-submit-btn" 
              disabled={isLoading}
            >
              {isLoading ? (
                <span>Authenticating Node...</span>
              ) : (
                <>
                  <span>Access Platform</span>
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </form>

          {/* Quick Credential Quick-Fill Helpers */}
          <div className="quick-creds-box">
            <span className="quick-creds-label">Quick Sign-In:</span>
            <div className="quick-creds-pills">
              <button 
                type="button"
                onClick={() => handleQuickFill('admin', 'password')}
                className="creds-pill"
              >
                Root Admin
              </button>
              <button 
                type="button"
                onClick={() => handleQuickFill('client1', 'client123')}
                className="creds-pill"
              >
                Tenant Client
              </button>
            </div>
          </div>

          <div className="auth-card-footer">
            <ShieldCheck size={14} className="text-cyan" />
            <span>Encrypted MultiFile Handshake Security</span>
          </div>
        </div>
      </div>
    </div>
  );
}
