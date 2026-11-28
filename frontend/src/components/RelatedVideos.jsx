import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getVideos } from '../services/videoService';
import { formatDuration, formatViews, timeAgo } from '../utils/format';
import Thumbnail from './Thumbnail';
import VideoMenu from './VideoMenu';
import PreviewVideo from './HoverPreview';
import useHoverPreview from '../hooks/useHoverPreview';
import { Skeleton } from './Skeleton';
import './RelatedVideos.css';

const MAX_RELATED = 12;

//Önce aynı kanal, sonra aynı kategori; tekrarlar ve açık olan video atılır, en fazla 12
function mergeRelated(currentId, ...lists) {
  const seen = new Set([currentId]);
  const result = [];
  for (const list of lists) {
    for (const video of list) {
      if (seen.has(video.id)) continue;
      seen.add(video.id);
      result.push(video);
      if (result.length === MAX_RELATED) return result;
    }
  }
  return result;
}

//İzleme sayfasındaki "Sıradaki videolar": geniş ekranda sağ sütun, dar ekranda sayfanın altı.
//Backend'de "benzer videolar" ucu yok; mevcut uçlardan (kanal ve kategori) frontend'de toplanır
export default function RelatedVideos({ video }) {
  const { id, channelId, categoryId } = video;
  const [state, setState] = useState({ forId: null, videos: [] });

  useEffect(() => {
    let ignore = false;
    async function load() {
      //Kanal ve kategori aynı anda istenir; biri patlarsa diğeriyle devam edilir
      const [byChannel, byCategory] = await Promise.allSettled([
        channelId ? getVideos({ channelId, size: MAX_RELATED + 1 }) : Promise.resolve({ items: [] }),
        categoryId ? getVideos({ categoryId, size: MAX_RELATED + 1 }) : Promise.resolve({ items: [] }),
      ]);
      //Her listenin yalnız ilk sayfası yeter (en fazla 12 gösterilir; +1 açık olan videonun kendisi için)
      const pick = (r) => (r.status === 'fulfilled' ? r.value.items : []);
      let related = mergeRelated(id, pick(byChannel), pick(byCategory));
      //Hiçbiri yoksa genel listeye düş
      if (related.length === 0) {
        try {
          related = mergeRelated(id, (await getVideos({ size: MAX_RELATED + 1 })).items);
        } catch {
          related = [];
        }
      }
      if (!ignore) setState({ forId: id, videos: related });
    }
    load();
    return () => { ignore = true; };
  }, [id, channelId, categoryId]);

  const isLoading = state.forId !== id;
  if (!isLoading && state.videos.length === 0) return null;

  return (
    <aside className="related" aria-labelledby="related-title" aria-busy={isLoading}>
      <h2 id="related-title" className="related-title">Sıradaki videolar</h2>
      {isLoading ? (
        <ul className="related-list" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="related-item">
              <Skeleton className="related-thumb" />
              <div className="related-info">
                <Skeleton className="sk-line sk-w-90" />
                <Skeleton className="sk-line sk-line-sm sk-w-50" />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="related-list">
          {state.videos.map((v) => (
            <li key={v.id}>
              <RelatedItem video={v} />
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

//Listedeki tek satır: kapak (üstüne gelince önizleme) + bilgiler tek link; ⋮ menüsü linkin dışında, sağ üstte
function RelatedItem({ video: v }) {
  const { previewHandlers, previewActive } = useHoverPreview(v);
  return (
    <div className="related-row">
      <Link to={`/watch/${v.id}`} className="related-item">
        <span className="related-thumb" {...previewHandlers}>
          <Thumbnail
            src={v.thumbnailUrl}
            title={v.title}
            badge={v.durationInSeconds > 0 ? formatDuration(v.durationInSeconds) : null}
          >
            {previewActive && <PreviewVideo src={v.videoUrl} />}
          </Thumbnail>
        </span>
        <span className="related-info">
          <span className="related-video-title">{v.title}</span>
          <span className="related-meta">{v.channelName || 'Bilinmeyen kanal'}</span>
          <span className="related-meta">
            {formatViews(v.viewCount)}
            {v.createdAt && ` • ${timeAgo(v.createdAt)}`}
          </span>
        </span>
      </Link>
      <VideoMenu video={v} />
    </div>
  );
}
