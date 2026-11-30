import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Maximize2, X } from 'lucide-react';
import { PlayerContext } from './PlayerContext';
import { nextInQueue } from '../services/queueService';
import { getVideoById } from '../services/videoService';
import { showToast } from '../utils/toast';
import './PlayerProvider.css';

//Oynatıcı (Video.js) ayrı parça olarak yalnız bir video açılınca indirilir; ana sayfa hafif kalır
const VideoPlayer = lazy(() => import('../components/VideoPlayer'));

//Kendi sesiyle oynayan sayfalar: küçük oynatıcı burada kapanır (iki ses üst üste binmesin)
const isOwnSoundPage = (path) => path === '/shorts' || path.startsWith('/clip/');

//Oynatıcının durduğu kutuyu başka yere taşır. Aynı anda taşındığı için tarayıcı videoyu durdurmaz;
//yine de durduran tarayıcı olursa oynatmaya devam edilir
function moveHost(host, target) {
  if (!target || host.parentNode === target) return;
  const media = host.querySelector('video');
  const wasPlaying = Boolean(media) && !media.paused && !media.ended;
  target.appendChild(host);
  if (!wasPlaying) return;
  setTimeout(() => {
    if (media.isConnected && media.paused && !media.ended) media.play().catch(() => {});
  }, 0);
}

//Tek oynatıcı: React onu hep aynı "host" öğesinin içine çizer, host ise izleme sayfasındaki yerle (PlayerSlot)
//sağ alttaki küçük kutu arasında taşınır. Böylece sayfa değişirken video yeniden kurulmaz, kesilmez.
export default function PlayerProvider({ children }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [host] = useState(() => {
    const el = document.createElement('div');
    el.className = 'player-host';
    return el;
  });
  const miniBoxRef = useRef(null);
  const expandRef = useRef(null);
  //{ video, key, mini }: oynatılan video; mini = sağ alttaki kutuda
  const [current, setCurrent] = useState(null);
  //İzleme sayfasının oynatıcıya verdikleri (sinema modu, kaynak işaretleri, hata/bitti); küçük kutudayken null
  const [slotProps, setSlotProps] = useState(null);
  //İzleme sayfasından "küçült" ile mi çıkılıyor (yoksa oynatıcı kapanır)
  const keepRef = useRef(false);

  const isMini = Boolean(current?.mini);
  if (isMini && isOwnSoundPage(pathname)) setCurrent(null);

  //İzleme sayfasındaki yer hazır. Küçük kutuda zaten aynı video oynuyorsa kaldığı yerden sürer
  const attach = useCallback((el, video, key) => {
    moveHost(host, el);
    keepRef.current = false;
    setCurrent((old) => (old?.mini && old.video.id === video.id ? { ...old, mini: false } : { video, key, mini: false }));
  }, [host]);

  //İzleme sayfasındaki yer kalkıyor: küçültüldüyse kutuya geç, değilse kapat
  const detach = useCallback(() => {
    const keep = keepRef.current;
    keepRef.current = false;
    moveHost(host, miniBoxRef.current);
    setSlotProps(null);
    setCurrent((old) => (keep && old ? { ...old, mini: true } : null));
  }, [host]);

  const minimize = useCallback(() => {
    keepRef.current = true;
    //Tam ekranda küçültülürse sayfa tam ekranda kalmasın
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    navigate('/');
  }, [navigate]);

  const close = useCallback(() => setCurrent(null), []);

  const videoId = current?.video.id;
  const expand = useCallback(() => {
    if (videoId) navigate(`/watch/${videoId}`);
  }, [navigate, videoId]);

  //Küçülünce odak boşta kalmasın: "Büyüt" düğmesine geçer
  useEffect(() => {
    if (isMini) expandRef.current?.focus({ preventScroll: true });
  }, [isMini]);

  //Küçük kutuda video bitince sıradaki (varsa) aynı kutuda açılır
  const playNextInMini = useCallback(async () => {
    const next = nextInQueue(videoId);
    if (!next) return;
    try {
      const video = await getVideoById(next.id);
      //Bu arada kapatıldıysa ya da büyütüldüyse dokunma
      setCurrent((old) => (old?.mini && old.video.id === videoId
        ? { video, key: `${video.id}-${video.videoUrl}-mini`, mini: true }
        : old));
    } catch {
      showToast('Sıradaki video açılamadı.');
    }
  }, [videoId]);

  const failInMini = useCallback(() => {
    setCurrent((old) => (old?.mini ? null : old));
    showToast('Video oynatılamadı.');
  }, []);

  const value = useMemo(() => ({ attach, detach, setSlotProps, minimize }), [attach, detach, minimize]);

  return (
    <PlayerContext.Provider value={value}>
      <div className={`player-app ${isMini ? 'has-mini-player' : ''}`}>{children}</div>

      {current && createPortal(
        <Suspense fallback={null}>
          <VideoPlayer
            key={current.key}
            video={current.video}
            mini={current.mini}
            onToggleMini={current.mini ? expand : minimize}
            {...(current.mini ? { onEnded: playNextInMini, onError: failInMini } : slotProps)}
          />
        </Suspense>,
        host,
      )}

      {/* Kutu hep sayfada durur (host buraya her an taşınabilsin), yalnız küçük oynatıcı açıkken görünür */}
      <section className="mini-player" aria-label="Küçük oynatıcı" hidden={!isMini}>
        <div className="mini-player-video" ref={miniBoxRef} />
        {isMini && (
          <div className="mini-player-bar">
            <Link to={`/watch/${current.video.id}`} className="mini-player-info">
              <span className="mini-player-title">{current.video.title}</span>
              <span className="mini-player-channel">{current.video.channelName || 'Bilinmeyen kanal'}</span>
            </Link>
            <button type="button" className="icon-btn" onClick={expand} ref={expandRef} aria-label="Büyüt (i)" title="Büyüt (i)">
              <Maximize2 size={18} aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" onClick={close} aria-label="Küçük oynatıcıyı kapat" title="Kapat">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>
    </PlayerContext.Provider>
  );
}
