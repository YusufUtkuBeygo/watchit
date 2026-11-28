//Bu tarayıcıda tutulan küçük tercihler (Ayarlar sayfası değiştirir)
export const HOVER_PREVIEW_KEY = 'watchit_hover_preview';

//Kapağın üstüne gelince önizleme: varsayılan açık
export function isHoverPreviewEnabled() {
  try {
    return localStorage.getItem(HOVER_PREVIEW_KEY) !== '0';
  } catch {
    return true;
  }
}
