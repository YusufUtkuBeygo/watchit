import { useEffect, useRef, useState } from 'react';
import { TOAST_EVENT } from '../utils/toast';
import './ToastHost.css';

const SHOW_MS = 4000;
//Düğmeli bildirim ("Geri al") daha uzun durur: okuyup basmaya yetsin
const SHOW_WITH_ACTION_MS = 8000;

//Kısa bildirimi ekranın sol altında gösterir (showToast). Yenisi gelince eskisinin yerini alır.
//role=status: ekran okuyucu mesajı okur ama kullanıcının o anki işini kesmez
export default function ToastHost() {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const hideAfter = (ms) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setToast(null), ms);
  };
  //Fare üstündeyken ya da düğme odaktayken kaybolmaz
  const hold = () => clearTimeout(timerRef.current);
  const release = () => hideAfter(SHOW_MS);

  useEffect(() => {
    const handle = (e) => {
      //Aynı mesaj art arda gelse de yeniden duyurulsun diye her birine yeni anahtar
      setToast({ ...e.detail, key: Date.now() });
      hideAfter(e.detail.action ? SHOW_WITH_ACTION_MS : SHOW_MS);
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
        <div className="toast" key={toast.key} onMouseEnter={hold} onMouseLeave={release} onFocus={hold} onBlur={release}>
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
