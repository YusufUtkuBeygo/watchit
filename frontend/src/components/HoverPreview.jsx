import { useState } from 'react';
import './HoverPreview.css';

//Kapağın üstüne çizilen sessiz video + ilerleme çubuğu. Video oynamaya başlayana kadar görünmez
//(siyah kare yanıp sönmesin); açılamazsa sessizce kapak kalır
export default function PreviewVideo({ src }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState(false);

  if (failed) return null;
  return (
    <span className={`hover-preview ${playing ? 'is-playing' : ''}`} aria-hidden="true">
      <video
        className="hover-preview-video"
        src={src}
        muted
        autoPlay
        playsInline
        loop
        preload="auto"
        disablePictureInPicture
        onPlaying={() => setPlaying(true)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (v.duration) setProgress(v.currentTime / v.duration);
        }}
        onError={() => setFailed(true)}
      />
      <span className="hover-preview-bar" style={{ transform: `scaleX(${progress})` }} />
    </span>
  );
}
