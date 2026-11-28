import { useEffect, useRef, useState } from 'react';
import VideoCard from './VideoCard';
import { hideVideo, unhideVideo, hideChannel, unhideChannel } from '../services/recommendationService';
import { showToast } from '../utils/toast';
import './VideoGrid.css';
import { getVideos } from '../services/videoService';
import usePagedList from '../hooks/usePagedList';
import LoadMore from './LoadMore';
import { VideoGridSkeleton } from './Skeleton';
import { Link } from 'react-router-dom';
import { Clapperboard } from 'lucide-react';
import EmptyState from './EmptyState';

//Ana sayfadaki video ızgarası; kategori seçiliyse yalnız o kategorinin videoları
function VideoGrid({ selectedCategory }) {
  //Sayfa sayfa (24'er); kategori değişince liste baştan yüklenir.
  //sort=foryou: "Senin için" (abone olduğun kanallar, ilgilendiğin kategoriler, popülerlik ve yenilik; izlediklerin geride)
  const list = usePagedList(
    (page) => getVideos({ categoryId: selectedCategory || undefined, sort: 'foryou', page }),
    `grid-${selectedCategory ?? 'all'}`,
  );
  const { items: videos, status } = list;
  //Bu oturumda gizlenenler: { video: Set(videoId), channel: Map(channelId -> tıklanan videonun id'si) }.
  //Tıklanan kartın yerinde "Geri al" kutusu durur; aynı kanalın öteki kartları listeden çıkar
  const [hidden, setHidden] = useState({ videos: new Set(), channels: new Map() });

  //"Geri al"dan sonra kutu kalkar: odak boşta kalmasın, geri gelen kartın ⋮ düğmesine geçsin
  const [restoredId, setRestoredId] = useState(null);
  useEffect(() => {
    if (restoredId === null) return;
    document.querySelector(`.video-card[data-video-id="${restoredId}"] .video-menu-btn`)?.focus();
  }, [restoredId]);

  const notInterested = async (video) => {
    try {
      await hideVideo(video.id);
      setRestoredId(null);
      setHidden((h) => ({ ...h, videos: new Set(h.videos).add(video.id) }));
    } catch {
      showToast('Olmadı, tekrar dene.');
    }
  };

  const undoNotInterested = async (video) => {
    try {
      await unhideVideo(video.id);
      setHidden((h) => {
        const next = new Set(h.videos);
        next.delete(video.id);
        return { ...h, videos: next };
      });
      setRestoredId(video.id);
    } catch {
      showToast('Geri alınamadı, tekrar dene.');
    }
  };

  const hideChannelOf = async (video) => {
    try {
      await hideChannel(video.channelId);
      setRestoredId(null);
      setHidden((h) => ({ ...h, channels: new Map(h.channels).set(video.channelId, video.id) }));
    } catch {
      showToast('Olmadı, tekrar dene.');
    }
  };

  const undoHideChannel = async (video) => {
    try {
      await unhideChannel(video.channelId);
      setHidden((h) => {
        const next = new Map(h.channels);
        next.delete(video.channelId);
        return { ...h, channels: next };
      });
      setRestoredId(video.id);
    } catch {
      showToast('Geri alınamadı, tekrar dene.');
    }
  };

  if (status === 'loading') return <VideoGridSkeleton />;
  if (status === 'error') return <p className="grid-message">Videolar yüklenemedi. Biraz sonra tekrar dene.</p>;
  if (videos.length === 0) {
    return selectedCategory ? (
      <EmptyState
        icon={Clapperboard}
        title="Bu kategoride henüz video yok"
        text="Başka bir kategoriye göz at ya da tüm videolara dön."
        action={<Link to="/" className="btn">Tüm videolar</Link>}
      />
    ) : (
      <EmptyState
        icon={Clapperboard}
        title="Henüz video yok"
        text="İlk videoyu sen yükle: üst menüdeki “Oluştur” düğmesiyle başlayabilirsin."
      />
    );
  }

  return (
    <>
      <div className="video-grid">
        {videos.map((video) => {
          const channelHiddenBy = hidden.channels.get(video.channelId);
          if (channelHiddenBy === video.id) {
            return (
              <HiddenNotice
                key={video.id}
                text="Bu kanalı artık önermeyeceğiz."
                onUndo={() => undoHideChannel(video)}
              />
            );
          }
          if (channelHiddenBy !== undefined) return null;
          if (hidden.videos.has(video.id)) {
            return (
              <HiddenNotice
                key={video.id}
                text="Video kaldırıldı. Ana sayfanda artık görünmeyecek."
                onUndo={() => undoNotInterested(video)}
              />
            );
          }
          return (
            <VideoCard
              key={video.id}
              video={video}
              onNotInterested={() => notInterested(video)}
              onHideChannel={() => hideChannelOf(video)}
            />
          );
        })}
      </div>
      <LoadMore list={list} />
    </>
  );
}

//Gizlenen kartın yerinde duran kutu: kısa açıklama + "Geri al" (kart boyutunda: ızgara kaymasın)
//Kart kalkınca odak boşta kalmasın: "Geri al"a geçer
function HiddenNotice({ text, onUndo }) {
  const undoRef = useRef(null);
  useEffect(() => { undoRef.current?.focus(); }, []);
  return (
    <div className="video-hidden-notice" role="status">
      <p>{text}</p>
      <button type="button" className="btn" onClick={onUndo} ref={undoRef}>Geri al</button>
    </div>
  );
}

export default VideoGrid;
