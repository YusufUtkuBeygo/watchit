import { useEffect, useLayoutEffect, useRef } from 'react';
import { usePlayerHost } from '../context/PlayerContext';

//İzleme sayfasında oynatıcının yeri. Oynatıcının kendisi PlayerProvider'da yaşar; bu bileşen görününce buraya taşınır,
//kalkınca (başka sayfa) küçük kutuya geçer ya da kapanır.
//playerKey değişince (başka video, dönüşmüş dosya, "Tekrar dene") oynatıcı baştan kurulur.
//Öteki özellikler oynatıcıya olduğu gibi verilir
export default function PlayerSlot({ video, playerKey, onError, exposeRef, marks, theater, onToggleTheater, onEnded }) {
  const { attach, detach, setSlotProps } = usePlayerHost();
  const boxRef = useRef(null);
  const videoRef = useRef(video);
  useLayoutEffect(() => { videoRef.current = video; });

  useLayoutEffect(() => {
    attach(boxRef.current, videoRef.current, playerKey);
    return detach;
  }, [attach, detach, playerKey]);

  useEffect(() => {
    setSlotProps({ onError, exposeRef, marks, theater, onToggleTheater, onEnded });
  }, [setSlotProps, playerKey, onError, exposeRef, marks, theater, onToggleTheater, onEnded]);

  return <div ref={boxRef} className="player-slot" />;
}
