import api from './api';

//Ana sayfa önerisine geri bildirim (giriş ister). Gizlenenler yalnız "Senin için" listesinden çıkar;
//arama, kanal sayfası ve video linki eskisi gibi çalışır
export async function hideVideo(videoId) {
  await api.post('/recommendations/hidden-videos', { id: videoId });
}

export async function unhideVideo(videoId) {
  await api.delete('/recommendations/hidden-videos', { params: { videoId } });
}

export async function hideChannel(channelId) {
  await api.post('/recommendations/hidden-channels', { id: channelId });
}

export async function unhideChannel(channelId) {
  await api.delete('/recommendations/hidden-channels', { params: { channelId } });
}
