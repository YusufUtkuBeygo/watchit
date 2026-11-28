import { useCallback, useEffect, useRef, useState } from 'react';
import useMediaQuery from './useMediaQuery';
import { isHoverPreviewEnabled } from '../utils/preferences';

//Fare kapakta bu kadar kalırsa önizleme başlar (hızlı geçişte boşuna video indirilmesin)
const START_DELAY_MS = 600;

//Kapağın üstüne gelince videonun sessiz önizlemesi (YouTube'daki gibi).
//Yalnız fareli cihazda (dokunmatikte "üstüne gelme" yok), "hareketi azalt" kapalıysa ve Ayarlar'da kapatılmadıysa.
//Döner: kapsayıcıya verilecek olaylar + önizleme açık mı
export default function useHoverPreview(video) {
  const hasMouse = useMediaQuery('(hover: hover) and (pointer: fine)');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [active, setActive] = useState(false);
  const timerRef = useRef(null);
  const canPreview = Boolean(video?.videoUrl) && hasMouse && !reducedMotion;

  const onMouseEnter = useCallback(() => {
    //Tercih her seferinde okunur: Ayarlar'da değiştirilince sayfa yenilemeden geçerli olsun
    if (!canPreview || !isHoverPreviewEnabled()) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setActive(true), START_DELAY_MS);
  }, [canPreview]);

  const onMouseLeave = useCallback(() => {
    clearTimeout(timerRef.current);
    setActive(false);
  }, []);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return { previewHandlers: { onMouseEnter, onMouseLeave }, previewActive: active };
}
