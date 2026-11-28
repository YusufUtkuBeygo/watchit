import { Link } from 'react-router-dom';
import { formatDuration, formatViews, timeAgo } from '../utils/format';
import Avatar from './Avatar';
import Thumbnail from './Thumbnail';
import VideoMenu from './VideoMenu';
import PreviewVideo from './HoverPreview';
import useHoverPreview from '../hooks/useHoverPreview';
import './VideoCard.css';

//Video kartı: kapak + süre, kanal avatarı, başlık, kanal adı, görüntülenme + tarih, sağda ⋮ menüsü.
//Fare kapağın üstünde biraz durunca video sessiz oynar (önizleme).
//Kart tek bir link değil: içinde kanal linki ve menü düğmesi de var, link içinde link/düğme olamaz.
//onNotInterested / onHideChannel: ana sayfa önerisinde menüye "İlgilenmiyorum" ve "Kanalı önerme" ekler
function VideoCard({ video, onNotInterested, onHideChannel }) {
  const { previewHandlers, previewActive } = useHoverPreview(video);

  //Video verisi gelmezse boş dön (patlamayı önler)
  if (!video) return null;

  const watchUrl = `/watch/${video.id}`;
  const channelUrl = `/channel/${video.channelId}`;

  return (
    <article className="video-card" data-video-id={video.id}>
      <Link to={watchUrl} className="thumbnail-container" aria-label={video.title} {...previewHandlers}>
        <Thumbnail
          src={video.thumbnailUrl}
          title={video.title}
          badge={video.durationInSeconds > 0 ? formatDuration(video.durationInSeconds) : null}
        >
          {previewActive && <PreviewVideo src={video.videoUrl} />}
        </Thumbnail>
      </Link>

      <div className="video-info">
        <Link to={channelUrl} className="vc-avatar-link" aria-label={video.channelName || 'Kanal'}>
          <Avatar className="vc-avatar" src={video.channelProfilePictureUrl} name={video.channelName} />
        </Link>

        <div className="video-details">
          <Link to={watchUrl} className="video-title" title={video.title}>
            {video.title}
          </Link>
          <Link to={channelUrl} className="vc-channel">
            {video.channelName || 'Bilinmeyen kanal'}
          </Link>
          <span className="video-metadata">
            {formatViews(video.viewCount)}
            {video.createdAt && ` • ${timeAgo(video.createdAt)}`}
          </span>
        </div>

        <VideoMenu video={video} onNotInterested={onNotInterested} onHideChannel={onHideChannel} />
      </div>
    </article>
  );
}

export default VideoCard;
