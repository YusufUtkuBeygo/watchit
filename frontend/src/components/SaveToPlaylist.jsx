import { useEffect, useRef, useState } from 'react';
import { ListPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PlaylistPicker from './PlaylistPicker';
import './SaveToPlaylist.css';

//İzleme sayfasındaki "Kaydet" düğmesi: açılan kutuda listelerim (PlaylistPicker)
export default function SaveToPlaylist({ videoId }) {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const boxRef = useRef(null);

  //Dışarı tıklayınca ya da Esc ile kapanır
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setIsOpen(false);
    };
    const handleKey = (e) => { if (e.key === 'Escape') setIsOpen(false); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const handleOpen = () => {
    if (!user) {
      setMessage('Kaydetmek için giriş yap.');
      return;
    }
    setMessage('');
    setIsOpen((open) => !open);
  };

  return (
    <div className="save-playlist" ref={boxRef}>
      <button className="btn" onClick={handleOpen} aria-expanded={isOpen}>
        <ListPlus size={18} /> Kaydet
      </button>
      {message && !isOpen && <span className="save-message">{message}</span>}

      {isOpen && (
        <div className="save-box" role="dialog" aria-label="Oynatma listesine kaydet">
          <h3>Şuraya kaydet:</h3>
          <PlaylistPicker videoId={videoId} userId={user.id} />
        </div>
      )}
    </div>
  );
}
