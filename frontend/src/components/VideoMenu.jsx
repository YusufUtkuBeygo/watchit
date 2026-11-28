import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MoreVertical, ListEnd, Clock, Bookmark, Download, Share2, Ban, CircleMinus, Flag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { addToQueue, getQueue } from '../services/queueService';
import { addToWatchLater, removeFromWatchLater } from '../services/watchLaterService';
import { downloadVideo } from '../services/downloadService';
import { showToast } from '../utils/toast';
import { requestLogin } from '../utils/loginPrompt';
import { isTooManyRequests, TOO_MANY_REQUESTS } from '../utils/errors';
import Modal from './Modal';
import PlaylistPicker from './PlaylistPicker';
import ReportModal from './ReportModal';
import './VideoMenu.css';

//Video kartındaki ⋮ menüsü (YouTube'daki gibi): sıraya ekle, daha sonra izle, listeye kaydet, indir, paylaş,
//ilgilenmiyorum, kanalı önerme, bildir.
//onNotInterested / onHideChannel yalnız ana sayfa önerisinde verilir (başka listede bu iki satır görünmez).
//Giriş isteyen satırlar girişsiz kullanıcıda giriş penceresini açar.
export default function VideoMenu({ video, onNotInterested, onHideChannel }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  //Ekranın altına yakınsa menü yukarı açılır
  const [openUp, setOpenUp] = useState(false);
  const [dialog, setDialog] = useState(null);   //'playlist' | 'report' | null
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const close = (returnFocus = true) => {
    setIsOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  //Açılınca odak ilk satıra; dışarı tıklama, Esc ve Tab menüyü kapatır; oklar satırlar arasında gezdirir
  useEffect(() => {
    if (!isOpen) return;
    const items = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]') || [])];
    items()[0]?.focus();
    const handleClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setIsOpen(false);
    };
    const handleKey = (e) => {
      const list = items();
      const index = list.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'Tab') {
        setIsOpen(false);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        list[(index + step + list.length) % list.length]?.focus();
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        (e.key === 'Home' ? list[0] : list[list.length - 1])?.focus();
      }
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const toggle = (e) => {
    //Kartın linkine tıklanmış sayılmasın
    e.preventDefault();
    e.stopPropagation();
    if (!isOpen) {
      const rect = buttonRef.current.getBoundingClientRect();
      setOpenUp(window.innerHeight - rect.bottom < 380 && rect.top > 380);
    }
    setIsOpen((open) => !open);
  };

  //Satıra basınca menü kapanır, iş yapılır. login: girişsizse önce giriş penceresi açılır
  const select = ({ action, login }) => {
    //Odak ⋮ düğmesine döner (klavyeyle gezen kaybolmasın); açılan pencere kapanınca da oraya döner
    close();
    if (login && !user) {
      requestLogin();
      return;
    }
    action();
  };

  const handleQueue = () => {
    const added = addToQueue(video);
    const first = getQueue()[0];
    showToast(added ? 'Sıraya eklendi' : 'Bu video zaten sırada', {
      label: 'Sırayı oynat',
      onClick: () => navigate(`/watch/${first.id}`),
    });
  };

  const handleWatchLater = async () => {
    try {
      await addToWatchLater(video.id);
      showToast('Daha sonra izle listesine kaydedildi', {
        label: 'Geri al',
        onClick: () => removeFromWatchLater(video.id).catch(() => showToast('Geri alınamadı')),
      });
    } catch (error) {
      showToast(isTooManyRequests(error) ? TOO_MANY_REQUESTS : 'Kaydedilemedi, tekrar dene.');
    }
  };

  const handleDownload = async () => {
    showToast('İndiriliyor…');
    try {
      await downloadVideo(video);
      showToast('İndirildi', { label: 'İndirilenler', onClick: () => navigate('/downloads') });
    } catch (error) {
      console.error('Video indirilemedi:', error);
      showToast('İndirilemedi, tekrar dene.');
    }
  };

  //Telefonda sistemin paylaşım penceresi, bilgisayarda bağlantı panoya kopyalanır
  const handleShare = async () => {
    const url = `${window.location.origin}/watch/${video.id}`;
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: video.title, url });
      } catch {
        //Kullanıcı paylaşım penceresini kapattı
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Bağlantı kopyalandı');
    } catch {
      //Pano izni yoksa (eski tarayıcı, http adresi) eski yol: gizli kutuya yazıp kopyala
      showToast(copyWithTextarea(url) ? 'Bağlantı kopyalandı' : `Kopyalanamadı. Bağlantı: ${url}`);
    }
  };

  const items = [
    { key: 'queue', icon: ListEnd, label: 'Sıraya ekle', action: handleQueue },
    { key: 'later', icon: Clock, label: "Daha sonra izle'ye kaydet", action: handleWatchLater, login: true },
    { key: 'playlist', icon: Bookmark, label: 'Oynatma listesine kaydet', action: () => setDialog('playlist'), login: true },
    video.videoUrl && { key: 'download', icon: Download, label: 'İndir', action: handleDownload },
    { key: 'share', icon: Share2, label: 'Paylaş', action: handleShare },
    onNotInterested && { key: 'not-interested', icon: Ban, label: 'İlgilenmiyorum', action: onNotInterested, login: true, divider: true },
    onHideChannel && { key: 'hide-channel', icon: CircleMinus, label: 'Kanalı önerme', action: onHideChannel, login: true },
    { key: 'report', icon: Flag, label: 'Bildir', action: () => setDialog('report'), login: true, divider: !onNotInterested },
  ].filter(Boolean);

  return (
    <div className="video-menu" ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`icon-btn video-menu-btn ${isOpen ? 'is-open' : ''}`}
        onClick={toggle}
        aria-label={`İşlemler: ${video.title}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <MoreVertical size={20} aria-hidden="true" />
      </button>

      {isOpen && (
        <ul className={`video-menu-list ${openUp ? 'open-up' : ''}`} role="menu" aria-label="Video işlemleri" ref={menuRef}>
          {items.map((item) => (
            <li key={item.key} role="none" className={item.divider ? 'has-divider' : undefined}>
              <button type="button" role="menuitem" className="video-menu-item" tabIndex={-1} onClick={() => select(item)}>
                <item.icon size={20} aria-hidden="true" />
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {dialog === 'playlist' && user && (
        <Modal title="Oynatma listesine kaydet" onClose={() => setDialog(null)}>
          <PlaylistPicker videoId={video.id} userId={user.id} />
        </Modal>
      )}
      {dialog === 'report' && (
        <ReportModal targetType="VIDEO" targetId={video.id} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

//Pano API'si kullanılamazsa: metni görünmez bir kutuya yazıp seçer ve tarayıcının kopyala komutunu çalıştırır
function copyWithTextarea(text) {
  const box = document.createElement('textarea');
  box.value = text;
  box.setAttribute('readonly', '');
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  box.remove();
  return ok;
}
