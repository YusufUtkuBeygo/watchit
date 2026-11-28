import { useEffect, useRef, useState } from 'react';
import { Menu, Search, Plus, LogOut, CircleUser, UserSquare2, Settings, History, ListVideo, Clapperboard, ThumbsUp, Clock, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import UploadModal from './UploadModal';
import LoginModal from './LoginModal';
import NotificationBell from './NotificationBell';
import { OPEN_LOGIN_EVENT } from '../utils/loginPrompt';
import ThemeToggle from './ThemeToggle';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { getMyChannel } from '../services/channelService';
import { MAX_SEARCH_LENGTH } from '../services/videoService';
import { initialOf } from '../utils/format';
import { nameColor } from '../utils/nameColor';
import './Navbar.css';
import './Skeleton.css';

//Üst çubuk: menü düğmesi + logo, arama, "Oluştur", bildirimler ve kullanıcı menüsü
//onMenuClick: sol menüyü açar/kapatır (App tutar)
const Navbar = ({ onMenuClick, isMenuOpen }) => {
  const { user, authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);

  //Başka bir yerden (ör. video kartının menüsü) giriş penceresi istenirse burada açılır (utils/loginPrompt)
  useEffect(() => {
    const open = () => setIsLoginOpen(true);
    window.addEventListener(OPEN_LOGIN_EVENT, open);
    return () => window.removeEventListener(OPEN_LOGIN_EVENT, open);
  }, []);

  //Arama kutusu; arama sayfasındaysak adresteki kelimeyle başlar
  const [query, setQuery] = useState(searchParams.get('q') || '');

  const handleSearch = (e) => {
    e.preventDefault();
    const text = query.trim();
    if (text) navigate(`/search?q=${encodeURIComponent(text)}`);
  };

  //Video yüklemek giriş ister: giriş yoksa önce giriş penceresi açılır
  const handleCreateClick = () => {
    if (user) {
      setIsModalOpen(true);
    } else {
      setIsLoginOpen(true);
    }
  };

  return (
    <>
    <header className="navbar">
      <div className="navbar-left">
        <button
          className="icon-btn menu-btn"
          onClick={onMenuClick}
          aria-label="Ana menü"
          aria-expanded={isMenuOpen}
          aria-controls="ana-menu"
        >
          <Menu size={24} />
        </button>
        <Link to="/" className="logo-container" aria-label="Watchit ana sayfa">
          <Logo />
        </Link>
      </div>

      <form className="navbar-center" role="search" onSubmit={handleSearch}>
        <div className="search-box">
          <div className="search-input-container">
            <input
              type="search"
              maxLength={MAX_SEARCH_LENGTH}
              name="q"
              placeholder="Ara…"
              aria-label="Video ara"
              autoComplete="off"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="submit" className="search-btn" aria-label="Ara">
            <Search size={20} />
          </button>
        </div>
      </form>

      <div className="navbar-right">
        <ThemeToggle />
        <button className="create-btn" onClick={handleCreateClick}>
          <Plus size={20} />
          <span className="create-text">Oluştur</span>
        </button>
        {authLoading ? (
          //Giriş durumu henüz belli değil: profil dairesi yerinde boş bir daire
          <span className="user-avatar-placeholder skeleton" aria-hidden="true" />
        ) : user ? (
          <>
            <NotificationBell />
            <UserMenu user={user} onSignOut={() => { signOut(); navigate('/'); }} />
          </>
        ) : (
          <>
          <NotificationBell guest onLogin={() => setIsLoginOpen(true)} />
          <button className="login-btn" onClick={() => setIsLoginOpen(true)}>
            <CircleUser size={20} />
            <span>Giriş yap</span>
          </button>
          </>
        )}
      </div>
    </header>
    {/* Yalnız açıkken çizilir: her açılışta kanal kontrolü baştan yapılır, eski form kalmaz */}
    {isModalOpen && <UploadModal onClose={() => setIsModalOpen(false)} />}
    <LoginModal isOpen={isLoginOpen} onClose={() => setIsLoginOpen(false)} />
    </>
  );
};

//Sağ üstteki baş harf dairesi; tıklayınca kanal, geçmiş, hesap ve çıkış bağlantıları açılır
function UserMenu({ user, onSignOut }) {
  const [isOpen, setIsOpen] = useState(false);
  const [myChannelId, setMyChannelId] = useState(null);
  const menuRef = useRef(null);

  //Menü açılınca kullanıcının kanalı var mı bakılır ("Kanalım" bağlantısı için)
  useEffect(() => {
    if (!isOpen) return;
    let ignore = false;
    getMyChannel()
      .then((channel) => { if (!ignore) setMyChannelId(channel ? channel.id : null); })
      .catch(() => {});
    return () => { ignore = true; };
  }, [isOpen]);

  //Menünün dışına tıklayınca ya da Esc'ye basınca kapanır
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setIsOpen(false);
    };
    const handleKey = (e) => { if (e.key === 'Escape') setIsOpen(false); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const close = () => setIsOpen(false);

  return (
    <div className="user-menu" ref={menuRef}>
      <button
        className="user-avatar-btn"
        style={nameColor(user.username)}
        onClick={() => setIsOpen((open) => !open)}
        aria-label="Hesap menüsü"
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        {initialOf(user.username)}
      </button>

      {isOpen && (
        <div className="dropdown" role="menu">
          <div className="dropdown-header">
            <strong>{user.username}</strong>
            <span>{user.email}</span>
          </div>
          {myChannelId && (
            <Link to={`/channel/${myChannelId}`} className="dropdown-item" role="menuitem" onClick={close}>
              <UserSquare2 size={20} /> Kanalım
            </Link>
          )}
          <Link to="/studio" className="dropdown-item" role="menuitem" onClick={close}>
            <Clapperboard size={20} /> Stüdyo
          </Link>
          <Link to="/history" className="dropdown-item" role="menuitem" onClick={close}>
            <History size={20} /> Geçmiş
          </Link>
          <Link to="/playlists" className="dropdown-item" role="menuitem" onClick={close}>
            <ListVideo size={20} /> Oynatma listeleri
          </Link>
          <Link to="/later" className="dropdown-item" role="menuitem" onClick={close}>
            <Clock size={20} /> Daha sonra izle
          </Link>
          <Link to="/liked" className="dropdown-item" role="menuitem" onClick={close}>
            <ThumbsUp size={20} /> Beğendiğim videolar
          </Link>
          <Link to="/account" className="dropdown-item" role="menuitem" onClick={close}>
            <Settings size={20} /> Hesap ayarları
          </Link>
          {user.role === 'ADMIN' && (
            <Link to="/admin" className="dropdown-item" role="menuitem" onClick={close}>
              <ShieldCheck size={20} /> Yönetim paneli
            </Link>
          )}
          <button className="dropdown-item" role="menuitem" onClick={() => { close(); onSignOut(); }}>
            <LogOut size={20} /> Çıkış yap
          </button>
        </div>
      )}
    </div>
  );
}

export default Navbar;
