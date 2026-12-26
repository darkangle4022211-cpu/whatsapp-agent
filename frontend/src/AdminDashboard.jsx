import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import logoImg from './assets/logo.png';
import { 
  Bot, 
  Users, 
  UserPlus, 
  Key, 
  Trash2, 
  ShieldCheck, 
  Lock, 
  LogOut, 
  Search, 
  CheckCircle2,
  AlertCircle,
  Eye, 
  EyeOff, 
  ShieldAlert,
  ChevronRight,
  HardDrive,
  Ban
} from 'lucide-react';
import Toast from './components/Toast';

const API_URL = 'http://localhost:3001/api';

export default function AdminDashboard() {
  const [clients, setClients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'blocked'
  
  // Create Client Form State
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [newApiKey2, setNewApiKey2] = useState('');
  const [newApiKey3, setNewApiKey3] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Admin Password Form State
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const [toast, setToast] = useState(null);
  const navigate = useNavigate();

  const token = localStorage.getItem('token');

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchClients = () => {
    fetch(`${API_URL}/admin/users`, { headers: { 'Authorization': `Bearer ${token}` }})
      .then(res => {
        if (!res.ok) throw new Error('Auth failed');
        return res.json();
      })
      .then(setClients)
      .catch(() => navigate('/login'));
  };

  useEffect(() => {
    if (localStorage.getItem('role') !== 'admin') {
      navigate('/login');
    } else {
      fetchClients();
    }
  }, [token, navigate]);

  const handleCreateClient = async (e) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const res = await fetch(`${API_URL}/admin/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ 
          username: newUsername, 
          password: newPassword, 
          apiKey: newApiKey,
          apiKey2: newApiKey2,
          apiKey3: newApiKey3
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create client');

      setNewUsername('');
      setNewPassword('');
      setNewApiKey('');
      setNewApiKey2('');
      setNewApiKey3('');
      fetchClients();
      showToast(`Tenant account "${newUsername}" provisioned!`, 'success');
    } catch (err) {
      showToast("Error: " + err.message, 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleBlock = async (id, currentBlocked, username) => {
    const actionText = currentBlocked ? 'unblock and restore' : 'block and suspend';
    if (confirm(`Are you sure you want to ${actionText} agent "${username}"?`)) {
      try {
        const res = await fetch(`${API_URL}/admin/users/${id}/block`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ isBlocked: !currentBlocked })
        });
        if (res.ok) {
          fetchClients();
          showToast(`Agent "${username}" ${currentBlocked ? 'restored' : 'suspended'} successfully!`, currentBlocked ? 'success' : 'info');
        } else {
          showToast("Failed to update block state.", 'error');
        }
      } catch (err) {
        showToast("Error: " + err.message, 'error');
      }
    }
  };

  const handleDeleteClient = async (id, name) => {
    if (confirm(`Are you sure you want to completely delete client "${name}" and their session data?`)) {
      try {
        const res = await fetch(`${API_URL}/admin/users/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          fetchClients();
          showToast(`Deleted tenant account "${name}".`, 'info');
        } else {
          showToast("Failed to delete client.", 'error');
        }
      } catch (err) {
        showToast("Error deleting client: " + err.message, 'error');
      }
    }
  };

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    setIsUpdatingPassword(true);
    try {
      const res = await fetch(`${API_URL}/admin/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ newPassword: adminPassword })
      });
      if (res.ok) {
        setAdminPassword('');
        showToast('Master Admin password rotated successfully!', 'success');
      } else {
        showToast('Failed to update password.', 'error');
      }
    } catch (err) {
      showToast('Error updating password: ' + err.message, 'error');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  const filteredClients = clients.filter(c => {
    const matchesSearch = c.username.toLowerCase().includes(searchQuery.toLowerCase());
    if (statusFilter === 'active') return matchesSearch && !c.is_blocked;
    if (statusFilter === 'blocked') return matchesSearch && c.is_blocked;
    return matchesSearch;
  });

  const activeCount = clients.filter(c => !c.is_blocked).length;
  const blockedCount = clients.filter(c => c.is_blocked).length;
  const activeKeyCount = clients.filter(c => c.api_key).length;

  return (
    <div className="ax-standalone-shell">
      {/* Top Navbar */}
      <header className="ax-top-navbar">
        <div className="navbar-breadcrumbs">
          <div className="brand-logo-box" style={{ marginRight: '10px' }}>
            <img src={logoImg} alt="RYOW Logo" className="brand-logo-img" />
          </div>
          <span className="brand-main" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            RYOW<span className="text-cyan">.io</span>
          </span>
          <ChevronRight size={14} className="crumb-separator" />
          <span className="crumb-active">Enterprise Mission Control</span>
        </div>

        <div className="navbar-actions">
          <div className="system-pulse-pill" style={{ borderColor: 'rgba(99, 102, 241, 0.3)', background: 'rgba(99, 102, 241, 0.08)', color: '#818CF8' }}>
            <ShieldCheck size={14} />
            <span>ROOT ACCESS ACTIVE</span>
          </div>

          <button onClick={handleLogout} className="btn-quick-unlink">
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Admin Content */}
      <main className="dashboard-container animate-fade-in">
        {/* KPI Metrics Strip */}
        <div className="telemetry-kpi-grid">
          <div className="glass-card kpi-card">
            <div className="kpi-icon-box cyan">
              <Users size={22} />
            </div>
            <div>
              <div className="kpi-label">Tenants Managed</div>
              <div className="kpi-val mono">{clients.length}</div>
              <div className="kpi-sub" style={{ color: 'var(--ax-text-dim)' }}>
                <span className="text-emerald font-bold">{activeCount} Active</span> &bull; <span className="text-rose font-bold">{blockedCount} Suspended</span>
              </div>
            </div>
          </div>

          <div className="glass-card kpi-card">
            <div className="kpi-icon-box emerald">
              <Key size={22} />
            </div>
            <div>
              <div className="kpi-label">Mistral Keys Active</div>
              <div className="kpi-val mono">{activeKeyCount} / {clients.length}</div>
              <div className="kpi-sub text-cyan">&bull; Neural Inference Ready</div>
            </div>
          </div>

          <div className="glass-card kpi-card">
            <div className="kpi-icon-box indigo">
              <HardDrive size={22} />
            </div>
            <div>
              <div className="kpi-label">Session Memory DB</div>
              <div className="kpi-val mono">SQLite Durable</div>
              <div className="kpi-sub text-emerald">&bull; Multi-Turn Message Logs</div>
            </div>
          </div>
        </div>

        {/* 2-Column Workspace Grid */}
        <div className="admin-grid-layout">
          {/* Left Column: Client Provisioning & Master Security */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Create Client Panel */}
            <div className="glass-card" style={{ padding: '28px' }}>
              <div className="card-title-wrap" style={{ marginBottom: '16px' }}>
                <UserPlus size={20} className="text-cyan" />
                <h3 className="card-title">Provision New Tenant</h3>
              </div>
              <p className="card-desc">
                Instantiate an isolated WhatsApp AI agent workspace with personalized authentication and instructions.
              </p>

              <form onSubmit={handleCreateClient} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label className="form-field-label">Tenant Account Name</label>
                  <input 
                    type="text" 
                    placeholder="e.g. acme_corp or client_01"
                    value={newUsername} 
                    onChange={e => setNewUsername(e.target.value)} 
                    required 
                    className="studio-input"
                  />
                </div>

                <div>
                  <label className="form-field-label">Tenant Password</label>
                  <div className="key-input-wrapper">
                    <Lock size={15} className="key-lock-icon" />
                    <input 
                      type={showNewPassword ? 'text' : 'password'} 
                      placeholder="Temporary password"
                      value={newPassword} 
                      onChange={e => setNewPassword(e.target.value)} 
                      required 
                      className="key-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="key-toggle-btn"
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="form-field-label">Slot 1: Primary Mistral API Key (Optional)</label>
                  <div className="key-input-wrapper">
                    <Key size={15} className="key-lock-icon" />
                    <input 
                      type="password" 
                      placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx"
                      value={newApiKey} 
                      onChange={e => setNewApiKey(e.target.value)} 
                      className="key-input mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="form-field-label">Slot 2: Fallback API Key 1 (Optional)</label>
                  <div className="key-input-wrapper">
                    <Key size={15} className="key-lock-icon" />
                    <input 
                      type="password" 
                      placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx (optional fallback)"
                      value={newApiKey2} 
                      onChange={e => setNewApiKey2(e.target.value)} 
                      className="key-input mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="form-field-label">Slot 3: Fallback API Key 2 (Optional)</label>
                  <div className="key-input-wrapper">
                    <Key size={15} className="key-lock-icon" />
                    <input 
                      type="password" 
                      placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxx (optional secondary fallback)"
                      value={newApiKey3} 
                      onChange={e => setNewApiKey3(e.target.value)} 
                      className="key-input mono"
                    />
                  </div>
                </div>

                <button 
                  type="submit" 
                  className="btn-glow-primary" 
                  disabled={isCreating}
                  style={{ marginTop: '8px', width: '100%' }}
                >
                  {isCreating ? (
                    <span>Provisioning Tenant...</span>
                  ) : (
                    <>
                      <UserPlus size={17} />
                      <span>Create Tenant Account</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Master Security Panel */}
            <div className="glass-card" style={{ padding: '28px' }}>
              <div className="card-title-wrap" style={{ marginBottom: '16px' }}>
                <Lock size={19} className="text-amber" />
                <h3 className="card-title">Root Credential Rotation</h3>
              </div>

              <form onSubmit={handleChangeAdminPassword} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label className="form-field-label">New Root Password</label>
                  <div className="key-input-wrapper">
                    <Lock size={15} className="key-lock-icon" />
                    <input 
                      type={showAdminPassword ? 'text' : 'password'} 
                      placeholder="Enter new master password"
                      value={adminPassword} 
                      onChange={e => setAdminPassword(e.target.value)} 
                      required 
                      className="key-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword(!showAdminPassword)}
                      className="key-toggle-btn"
                    >
                      {showAdminPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button 
                  type="submit" 
                  className="btn-glow-secondary" 
                  disabled={isUpdatingPassword}
                  style={{ width: '100%' }}
                >
                  <ShieldAlert size={16} className="text-amber" />
                  <span>Rotate Root Password</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right Column: Tenant Directory & Access Control */}
          <div className="glass-card" style={{ padding: '28px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <div className="card-title-wrap">
                <Users size={20} className="text-cyan" />
                <h3 className="card-title">Tenant Access Directory</h3>
              </div>
              <div className="char-count-pill mono">
                {filteredClients.length} of {clients.length}
              </div>
            </div>

            {/* Filter Tabs & Search */}
            <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: '180px' }}>
                <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ax-text-dim)' }} />
                <input 
                  type="text" 
                  placeholder="Search tenants..."
                  value={searchQuery} 
                  onChange={e => setSearchQuery(e.target.value)} 
                  className="studio-input"
                  style={{ paddingLeft: '40px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '6px', background: 'var(--ax-surface-2)', padding: '4px', borderRadius: '8px', border: '1px solid var(--ax-border)' }}>
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`btn-filter-tab ${statusFilter === 'all' ? 'active' : ''}`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('active')}
                  className={`btn-filter-tab ${statusFilter === 'active' ? 'active' : ''}`}
                >
                  Active ({activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStatusFilter('blocked')}
                  className={`btn-filter-tab ${statusFilter === 'blocked' ? 'active' : ''}`}
                >
                  Suspended ({blockedCount})
                </button>
              </div>
            </div>

            {/* Client List */}
            {filteredClients.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--ax-text-dim)' }}>
                <Users size={36} style={{ margin: '0 auto 12px', opacity: 0.35 }} />
                <p>No tenant accounts matching query.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredClients.map(client => (
                  <div 
                    key={client.id}
                    className={`client-tenant-row ${client.is_blocked ? 'row-blocked' : ''}`}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span>{client.username}</span>
                        <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--ax-text-dim)', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '4px' }}>
                          ID #{client.id}
                        </span>
                        {client.is_blocked ? (
                          <span className="status-pill status-disconnected" style={{ fontSize: '0.65rem', padding: '1px 7px' }}>
                            SUSPENDED
                          </span>
                        ) : (
                          <span className="status-pill status-connected" style={{ fontSize: '0.65rem', padding: '1px 7px' }}>
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div>
                        {(() => {
                          const activeSlots = [client.api_key, client.api_key_2, client.api_key_3].filter(k => k && k.trim()).length;
                          if (activeSlots === 3) {
                            return (
                              <span className="key-pill active" style={{ color: '#34D399', background: 'rgba(16, 185, 129, 0.12)' }}>
                                <CheckCircle2 size={12} />
                                <span>3/3 Keys Active (Multi-Failover)</span>
                              </span>
                            );
                          } else if (activeSlots === 2) {
                            return (
                              <span className="key-pill active" style={{ color: '#00D4FF', background: 'rgba(0, 212, 255, 0.12)' }}>
                                <CheckCircle2 size={12} />
                                <span>2/3 Keys Active (Failover Ready)</span>
                              </span>
                            );
                          } else if (activeSlots === 1) {
                            return (
                              <span className="key-pill active">
                                <CheckCircle2 size={12} />
                                <span>1/3 Key Set (Primary Only)</span>
                              </span>
                            );
                          } else {
                            return (
                              <span className="key-pill missing">
                                <AlertCircle size={12} />
                                <span>No API Key Configured</span>
                              </span>
                            );
                          }
                        })()}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {/* Block / Unblock Action Button */}
                      <button 
                        onClick={() => handleToggleBlock(client.id, client.is_blocked, client.username)}
                        className={client.is_blocked ? "btn-unblock-agent" : "btn-block-agent"}
                        title={client.is_blocked ? "Unblock and restore agent instance" : "Suspend and block agent instance"}
                      >
                        {client.is_blocked ? (
                          <>
                            <ShieldCheck size={14} className="text-emerald" />
                            <span>Unblock</span>
                          </>
                        ) : (
                          <>
                            <Ban size={14} className="text-rose" />
                            <span>Block</span>
                          </>
                        )}
                      </button>

                      {/* Delete Tenant Button */}
                      <button 
                        onClick={() => handleDeleteClient(client.id, client.username)}
                        className="btn-delete-tenant"
                        title="Delete tenant account and wipe session memory"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Floating Toast Notification */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
