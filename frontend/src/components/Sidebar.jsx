import { 
  Bot, 
  Smartphone, 
  Sparkles, 
  MessageSquare, 
  Share2,
  LogOut, 
  ChevronLeft, 
  ChevronRight,
  ShieldCheck,
  CalendarClock
} from 'lucide-react';
import logoImg from '../assets/logo.png';

export default function Sidebar({ 
  activeTab, 
  setActiveTab, 
  collapsed, 
  setCollapsed, 
  status, 
  username, 
  onLogout 
}) {
  const navItems = [
    {
      id: 'bridge',
      label: 'WhatsApp Connection',
      icon: Smartphone,
      badge: status === 'connected' ? 'LIVE' : status === 'qr' ? 'PAIR' : null
    },
    {
      id: 'prompts',
      label: 'AI Instructions',
      icon: Sparkles,
      badge: null
    },
    {
      id: 'cron',
      label: 'Cron Jobs',
      icon: CalendarClock,
      badge: null
    },
    {
      id: 'social',
      label: 'Social Automation',
      icon: Share2,
      badge: 'PRO'
    },
    {
      id: 'simulator',
      label: 'Test Chat',
      icon: MessageSquare,
      badge: null
    }
  ];

  return (
    <aside className={`ax-sidebar ${collapsed ? 'collapsed' : ''}`}>
      {/* Brand Header */}
      <div className="sidebar-brand-wrapper">
        <div className="sidebar-brand">
          <div className="brand-logo-box">
            <img src={logoImg} alt="RYOW Logo" className="brand-logo-img" />
          </div>
          {!collapsed && (
            <div className="brand-text">
              <span className="brand-main">RYOW<span className="text-cyan">.io</span></span>
            </div>
          )}
        </div>

        <button 
          onClick={() => setCollapsed(!collapsed)} 
          className="collapse-toggle-btn"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>

      {/* Navigation List */}
      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`nav-item-btn ${isActive ? 'active' : ''}`}
              title={collapsed ? item.label : undefined}
            >
              <div className="nav-item-icon">
                <Icon size={18} />
              </div>
              {!collapsed && (
                <div className="nav-item-info">
                  <span className="nav-item-label">{item.label}</span>
                  {item.badge && (
                    <span className={`nav-item-badge badge-${item.badge.toLowerCase()}`}>
                      {item.badge}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom User Area */}
      <div className="sidebar-footer">
        <div className="sidebar-user-card">
          <div className="user-avatar-hex">
            <span className="mono font-bold text-cyan" style={{ fontSize: '0.85rem' }}>
              {(username || 'C').charAt(0).toUpperCase()}
            </span>
          </div>

          {!collapsed && (
            <div className="user-info">
              <span className="user-name">{username}</span>
              <span className="user-role">Client Account</span>
            </div>
          )}

          <button 
            onClick={onLogout}
            className="user-logout-btn"
            title="Sign Out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
}
