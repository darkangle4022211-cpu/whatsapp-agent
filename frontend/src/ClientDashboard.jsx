import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Navbar from './components/Navbar';
import WhatsAppBridge from './components/WhatsAppBridge';
import PromptStudio from './components/PromptStudio';
import LiveSimulator from './components/LiveSimulator';
import AnalyticsTelemetry from './components/AnalyticsTelemetry';
import SocialMediaAutomation from './components/SocialMediaAutomation';
import CronJobsManager from './components/CronJobsManager';
import Toast from './components/Toast';

const API_URL = 'http://localhost:3001/api';

const TAB_TITLES = {
  bridge: 'WhatsApp Connection',
  prompts: 'AI Instructions',
  cron: 'Cron Jobs & Scheduled Tasks',
  social: 'Social Media Automation',
  simulator: 'Test Chat Simulator'
};

export default function ClientDashboard() {
  const [activeTab, setActiveTab] = useState('bridge');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [status, setStatus] = useState('disconnected');
  const [qrCode, setQrCode] = useState(null);
  const [pairingCode, setPairingCode] = useState(null);
  
  const [instructions, setInstructions] = useState('');
  const [voice, setVoice] = useState('en_paul_neutral');
  const [apiKey, setApiKey] = useState('');
  const [apiKey2, setApiKey2] = useState('');
  const [apiKey3, setApiKey3] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [geminiApiKey2, setGeminiApiKey2] = useState('');
  const [zernioApiKey, setZernioApiKey] = useState('');
  const [designatedSocialNumber, setDesignatedSocialNumber] = useState('');
  const [socialPostingInstructions, setSocialPostingInstructions] = useState('');
  const [imageInstructions, setImageInstructions] = useState('');
  const [lastBrainPostTime, setLastBrainPostTime] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const navigate = useNavigate();

  const token = localStorage.getItem('token');
  const username = localStorage.getItem('username') || 'Client';

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (!token || localStorage.getItem('role') !== 'client') {
      navigate('/login');
      return;
    }

    // Fetch initial user configuration
    fetch(`${API_URL}/config`, { headers: { 'Authorization': `Bearer ${token}` } })
      .then(res => {
        if (!res.ok) throw new Error('Auth session expired');
        return res.json();
      })
      .then(data => {
        setInstructions(data.instructions || '');
        setVoice(data.voice || 'en_paul_neutral');
        setApiKey(data.apiKey || '');
        setApiKey2(data.apiKey2 || '');
        setApiKey3(data.apiKey3 || '');
        setGeminiApiKey(data.geminiApiKey || '');
        setGeminiApiKey2(data.geminiApiKey2 || '');
        setZernioApiKey(data.zernioApiKey || '');
        setDesignatedSocialNumber(data.designatedSocialNumber || '');
        setSocialPostingInstructions(data.socialPostingInstructions || '');
        setImageInstructions(data.imageInstructions || '');
        setLastBrainPostTime(data.lastBrainPostTime || null);
      })
      .catch(() => navigate('/login'));

    // Real-time polling of WhatsApp socket status & QR payload (visibility-aware)
    let intervalId = null;

    const pollStatus = () => {
      fetch(`${API_URL}/status`, { headers: { 'Authorization': `Bearer ${token}` } })
        .then(res => {
          if (!res.ok) throw new Error('Status polling failed');
          return res.json();
        })
        .then(data => {
          setStatus(data.status || 'disconnected');
          setQrCode(data.qrCode || null);
          setPairingCode(data.pairingCode || null);
        })
        .catch(() => {});
    };

    const startPolling = () => {
      if (!intervalId) {
        pollStatus(); // Immediate poll on resume
        intervalId = setInterval(pollStatus, 2000);
      }
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        startPolling();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startPolling();

    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [token, navigate]);

  const handleSaveConfig = async (e) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch(`${API_URL}/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ 
          instructions, 
          apiKey, 
          apiKey2, 
          apiKey3, 
          voice, 
          zernioApiKey,
          geminiApiKey,
          geminiApiKey2,
          designatedSocialNumber,
          socialPostingInstructions,
          imageInstructions
        })
      });
      if (res.ok) {
        showToast("All API Key Slots & Settings saved successfully!", "success");
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast("Failed to save: " + (errData.error || "Unknown error"), "error");
      }
    } catch (err) {
      showToast("Error updating config: " + err.message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStart = async (phoneNumber = null) => {
    try {
      await fetch(`${API_URL}/start`, { 
        method: 'POST', 
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ phoneNumber })
      });
      if (phoneNumber) {
        showToast("Requesting WhatsApp pairing code...", "info");
      } else {
        showToast("Generating WhatsApp pairing QR code...", "info");
      }
    } catch (err) {
      showToast("Failed to initialize session: " + err.message, "error");
    }
  };

  const handleLogoutBot = async () => {
    if (confirm('Are you sure you want to disconnect your WhatsApp account?')) {
      try {
        await fetch(`${API_URL}/logout`, { method: 'POST', headers: { 'Authorization': `Bearer ${token}` } });
        showToast("WhatsApp disconnected.", "info");
      } catch (err) {
        showToast("Failed to disconnect: " + err.message, "error");
      }
    }
  };

  const handleAppLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  return (
    <div className="ax-app-shell">
      {/* Collapsible Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        status={status}
        username={username}
        onLogout={handleAppLogout}
      />

      {/* Main Workspace Frame */}
      <div className={`ax-workspace-layout ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
        {/* Top Navbar */}
        <Navbar
          activeTabTitle={TAB_TITLES[activeTab] || 'Workspace'}
          status={status}
          username={username}
          onLogout={handleAppLogout}
        />

        {/* Dynamic Main Workspace Content */}
        <main className="ax-main-content">
          {activeTab === 'bridge' && (
            <WhatsAppBridge
              status={status}
              qrCode={qrCode}
              pairingCode={pairingCode}
              onStart={handleStart}
              onLogoutBot={handleLogoutBot}
              onNavigateToSimulator={() => setActiveTab('simulator')}
            />
          )}

          {activeTab === 'prompts' && (
            <PromptStudio
              instructions={instructions}
              setInstructions={setInstructions}
              voice={voice}
              setVoice={setVoice}
              apiKey={apiKey}
              setApiKey={setApiKey}
              apiKey2={apiKey2}
              setApiKey2={setApiKey2}
              apiKey3={apiKey3}
              setApiKey3={setApiKey3}
              zernioApiKey={zernioApiKey}
              setZernioApiKey={setZernioApiKey}
              onSave={handleSaveConfig}
              isSaving={isSaving}
            />
          )}

          {activeTab === 'cron' && (
            <CronJobsManager
              showToast={showToast}
            />
          )}

          {activeTab === 'social' && (
            <SocialMediaAutomation
              geminiApiKey={geminiApiKey}
              setGeminiApiKey={setGeminiApiKey}
              geminiApiKey2={geminiApiKey2}
              setGeminiApiKey2={setGeminiApiKey2}
              zernioApiKey={zernioApiKey}
              setZernioApiKey={setZernioApiKey}
              designatedSocialNumber={designatedSocialNumber}
              setDesignatedSocialNumber={setDesignatedSocialNumber}
              apiKey={apiKey}
              setApiKey={setApiKey}
              apiKey2={apiKey2}
              setApiKey2={setApiKey2}
              apiKey3={apiKey3}
              setApiKey3={setApiKey3}
              socialPostingInstructions={socialPostingInstructions}
              setSocialPostingInstructions={setSocialPostingInstructions}
              imageInstructions={imageInstructions}
              setImageInstructions={setImageInstructions}
              lastBrainPostTime={lastBrainPostTime}
              onSave={handleSaveConfig}
              isSaving={isSaving}
              instructions={instructions}
              voice={voice}
            />
          )}

          {activeTab === 'simulator' && (
            <LiveSimulator
              instructions={instructions}
              apiKey={apiKey}
            />
          )}
        </main>
      </div>

      {/* Floating Notifications */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
