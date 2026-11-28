import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { getQueue, removeFromQueue, clearQueue, restoreQueue, QUEUE_CHANGED } from '../services/queueService';
import { showToast } from '../utils/toast';
import { formatDuration } from '../utils/format';
import Thumbnail from './Thumbnail';
import './QueuePanel.css';

//İzleme sayfasının yan sütununda "Sıra": ⋮ menüsünden "Sıraya ekle" denen videolar.
//Açık video işaretli; video bitince sıradakine geçilir (WatchPage). Sıra boşsa hiç görünmez
export default function QueuePanel({ currentId }) {
  const [queue, setQueue] = useState(getQueue);

  //Başka bir yerden (ör. yandaki listenin ⋮ menüsü) eklenip çıkarılınca güncellensin
  useEffect(() => {
    const update = () => setQueue(getQueue());
    window.addEventListener(QUEUE_CHANGED, update);
    return () => window.removeEventListener(QUEUE_CHANGED, update);
  }, []);

  if (queue.length === 0) return null;
  const position = queue.findIndex((item) => item.id === currentId);

  //Bütün sırayı siler; yanlışlıkla basılırsa geri alınabilir
  const handleClear = () => {
    const old = getQueue();
    clearQueue();
    showToast('Sıra temizlendi', { label: 'Geri al', onClick: () => restoreQueue(old) });
  };

  return (
    <section className="queue-panel" aria-labelledby="queue-title">
      <div className="queue-header">
        <div>
          <h2 id="queue-title" className="queue-title">Sıra</h2>
          <span className="queue-count">
            {position >= 0 ? `${position + 1} / ${queue.length}` : `${queue.length} video`}
          </span>
        </div>
        <button type="button" className="btn btn-ghost queue-clear" onClick={handleClear}>Sırayı temizle</button>
      </div>
      <ol className="queue-list">
        {queue.map((item, index) => {
          const isCurrent = item.id === currentId;
          return (
            <li key={item.id} className={`queue-item ${isCurrent ? 'is-current' : ''}`}>
              <Link to={`/watch/${item.id}`} className="queue-link" aria-current={isCurrent ? 'true' : undefined}>
                <span className="queue-index" aria-hidden="true">{isCurrent ? '▶' : index + 1}</span>
                <span className="queue-thumb">
                  <Thumbnail
                    src={item.thumbnailUrl}
                    title={item.title}
                    badge={item.durationInSeconds > 0 ? formatDuration(item.durationInSeconds) : null}
                  />
                </span>
                <span className="queue-info">
                  <span className="queue-video-title">{item.title}</span>
                  <span className="queue-channel">{item.channelName || 'Bilinmeyen kanal'}</span>
                </span>
              </Link>
              <button
                type="button"
                className="icon-btn queue-remove"
                onClick={() => removeFromQueue(item.id)}
                aria-label={`Sıradan çıkar: ${item.title}`}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
