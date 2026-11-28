import { useEffect, useRef, useState } from 'react';
import { TOAST_EVENT } from '../utils/toast';
import './ToastHost.css';

const SHOW_MS = 4000;

//Kısa bildirimi ekranın sol altında gösterir (showToast). Yenisi gelince eskisinin yerini alır.
//role=status: ekran okuyucu mesajı okur ama kullanıcının o anki işini kesmez
export default function ToastHost() {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const handle = (e) => {
      clearTimeout(timerRef.current);
      //Aynı mesaj art arda gelse de yeniden duyurulsun diye her birine yeni anahtar
      setToast({ ...e.detail, key: Date.now() });
      timerRef.current = setTimeout(() => setToast(null), SHOW_MS);
    };
    window.addEventListener(TOAST_EVENT, handle);
    return () => {
      window.removeEventListener(TOAST_EVENT, handle);
      clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className="toast-region" role="status" aria-live="polite">
      {toast && (
        <div className="toast" key={toast.key}>
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => { toast.action.onClick(); setToast(null); }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
