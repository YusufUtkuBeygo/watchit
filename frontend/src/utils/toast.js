//Ekranın altında birkaç saniye görünen kısa bildirim ("Sıraya eklendi", "Bağlantı kopyalandı").
//Herhangi bir yerden çağrılır, ToastHost (App.jsx) gösterir. action: { label, onClick } (ör. "Geri al")
export const TOAST_EVENT = 'watchit:toast';

export function showToast(message, action) {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { message, action } }));
}
