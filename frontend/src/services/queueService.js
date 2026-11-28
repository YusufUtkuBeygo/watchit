//"Sıraya ekle": sırayla izlenecek videolar. YouTube'daki gibi geçici ve cihaza özel: sunucuda değil
//sessionStorage'da (sekme kapanınca biter). İzleme sayfası sırayı yan tarafta gösterir, video bitince sıradakine geçer.
const STORAGE_KEY = 'watchit_queue';
export const QUEUE_CHANGED = 'watchit:queue-changed';
const MAX_QUEUE = 200;

function read() {
  try {
    const list = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    //Gizli pencere ya da dolu depolama: sıra tutulamaz
  }
  window.dispatchEvent(new Event(QUEUE_CHANGED));
}

export function getQueue() {
  return read();
}

//Kartta gereken bilgilerle sona eklenir; zaten sıradaysa yeri değişmez. Döner: eklendi mi
export function addToQueue(video) {
  const list = read();
  if (list.some((item) => item.id === video.id)) return false;
  const entry = {
    id: video.id,
    title: video.title,
    thumbnailUrl: video.thumbnailUrl,
    channelName: video.channelName,
    durationInSeconds: video.durationInSeconds,
  };
  write([...list, entry].slice(-MAX_QUEUE));
  return true;
}

export function removeFromQueue(videoId) {
  write(read().filter((item) => item.id !== videoId));
}

export function clearQueue() {
  write([]);
}

//"Sırayı temizle"yi geri almak için
export function restoreQueue(list) {
  write(list);
}

//Şu an açık videodan sonraki; açık video sırada değilse sıranın ilki (yoksa null)
export function nextInQueue(currentId) {
  const list = read();
  const index = list.findIndex((item) => item.id === currentId);
  return list[index + 1] || null;
}
