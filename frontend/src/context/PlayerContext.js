import { createContext, useContext } from 'react';

//Oynatıcı sayfalardan bağımsız yaşar (PlayerProvider): izleme sayfasındaki yerine ya da sağ alttaki küçük kutuya taşınır
export const PlayerContext = createContext(null);

export function usePlayerHost() {
  return useContext(PlayerContext);
}
