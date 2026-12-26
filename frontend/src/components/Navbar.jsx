import { 
  LogOut,
  User,
  Bot
} from 'lucide-react';

export default function Navbar({ 
  activeTabTitle, 
  status, 
  username,
  onLogout 
}) {
  return (
    <header className="ax-top-navbar clean-nav">
      {/* Title */}
      <div className="navbar-breadcrumbs">
        <h1 className="page-header-title">{activeTabTitle}</h1>
      </div>

      {/* Status & User */}
      <div className="navbar-actions">
        {/* Simple Connection Status Pill */}
        <div className={`status-pill status-${status}`}>
          <span className="status-dot"></span>
          <span>{status === 'connected' ? 'Bot Live' : status === 'qr' ? 'Pairing...' : status === 'blocked' ? 'Suspended' : 'Offline'}</span>
        </div>

        {/* User Account Tag */}
        <div className="user-profile-tag">
          <User size={14} className="text-cyan" />
          <span className="mono font-bold">{username}</span>
        </div>

        {/* Sign Out */}
        <button onClick={onLogout} className="btn-logout-icon" title="Sign Out">
          <LogOut size={15} />
        </button>
      </div>
    </header>
  );
}
