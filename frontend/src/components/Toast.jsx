import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toast, onClose }) {
  if (!toast) return null;

  const { type = 'success', message } = toast;

  return (
    <div className={`ax-toast ax-toast-${type} animate-slide-up`}>
      <div className="toast-icon-wrapper">
        {type === 'success' && <CheckCircle2 size={18} className="text-cyan" />}
        {type === 'error' && <AlertCircle size={18} className="text-rose" />}
        {type === 'info' && <Info size={18} className="text-indigo" />}
      </div>
      <div className="toast-content">
        <span className="toast-message">{message}</span>
      </div>
      <button onClick={onClose} className="toast-close-btn" aria-label="Close notification">
        <X size={14} />
      </button>
    </div>
  );
}
