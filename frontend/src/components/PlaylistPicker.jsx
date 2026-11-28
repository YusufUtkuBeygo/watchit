import { useEffect, useState } from 'react';
import { Plus, Lock } from 'lucide-react';
import {
  getMyPlaylists, getVisiblePlaylistVideos, addVideoToPlaylist, removePlaylistEntry, createPlaylist,
} from '../services/playlistService';
import { TOO_MANY_REQUESTS, isTooManyRequests } from '../utils/errors';
import './SaveToPlaylist.css';

//Listelerim tik kutularıyla: tiklenen listeye video eklenir, tik kaldırılınca çıkarılır; alttan yeni liste açılır.
//İki yerde kullanılır: izleme sayfasındaki "Kaydet" kutusu (SaveToPlaylist) ve video kartı menüsündeki pencere (VideoMenu).
//Giriş yapmış kullanıcıyla çizilir (userId)
export default function PlaylistPicker({ videoId, userId }) {
  const [playlists, setPlaylists] = useState([]);
  //Liste id'si -> bu videonun o listedeki kaydı (yoksa yok)
  const [entryByPlaylist, setEntryByPlaylist] = useState({});
  //Liste id'si -> o listedeki video sayısı (yeni video sona eklensin diye)
  const [countByPlaylist, setCountByPlaylist] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  //Listeler ve videonun hangilerinde olduğu okunur
  useEffect(() => {
    let ignore = false;
    Promise.all([getMyPlaylists(userId), getVisiblePlaylistVideos()])
      .then(([mine, entries]) => {
        if (ignore) return;
        const myIds = new Set(mine.map((p) => p.id));
        const entryMap = {};
        const countMap = {};
        entries.filter((e) => myIds.has(e.playlistId)).forEach((e) => {
          countMap[e.playlistId] = (countMap[e.playlistId] || 0) + 1;
          if (e.videoId === videoId) entryMap[e.playlistId] = e;
        });
        setPlaylists(mine);
        setEntryByPlaylist(entryMap);
        setCountByPlaylist(countMap);
        setLoaded(true);
      })
      .catch(() => { if (!ignore) setMessage('Listeler yüklenemedi.'); });
    return () => { ignore = true; };
  }, [userId, videoId]);

  const toggle = async (playlistId) => {
    setBusyId(playlistId);
    setMessage('');
    try {
      const entry = entryByPlaylist[playlistId];
      if (entry) {
        await removePlaylistEntry(entry.id);
        setEntryByPlaylist((m) => {
          const next = { ...m };
          delete next[playlistId];
          return next;
        });
        setCountByPlaylist((c) => ({ ...c, [playlistId]: Math.max(0, (c[playlistId] || 1) - 1) }));
      } else {
        const created = await addVideoToPlaylist(playlistId, videoId, countByPlaylist[playlistId] || 0);
        setEntryByPlaylist((m) => ({ ...m, [playlistId]: created }));
        setCountByPlaylist((c) => ({ ...c, [playlistId]: (c[playlistId] || 0) + 1 }));
      }
    } catch (error) {
      console.error('Liste güncellenemedi:', error);
      setMessage(isTooManyRequests(error) ? TOO_MANY_REQUESTS : 'Liste güncellenemedi.');
    } finally {
      setBusyId(null);
    }
  };

  //Yeni gizli liste açar ve videoyu hemen ona ekler
  const handleCreate = async (e) => {
    e.preventDefault();
    const title = newTitle.trim();
    //Yavaş internette çift basınca iki liste açılmasın
    if (!title || isCreating) return;
    setIsCreating(true);
    setMessage('');
    try {
      const playlist = await createPlaylist({ title, description: '', isPublic: false });
      const created = await addVideoToPlaylist(playlist.id, videoId, 0);
      setPlaylists((list) => [playlist, ...list]);
      setEntryByPlaylist((m) => ({ ...m, [playlist.id]: created }));
      setCountByPlaylist((c) => ({ ...c, [playlist.id]: 1 }));
      setNewTitle('');
    } catch (error) {
      console.error('Liste oluşturulamadı:', error);
      setMessage(isTooManyRequests(error) ? TOO_MANY_REQUESTS : 'Liste oluşturulamadı.');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="save-picker">
      {loaded && playlists.length === 0 && <p className="save-empty">Henüz listen yok, aşağıdan oluştur.</p>}
      <ul>
        {playlists.map((p) => (
          <li key={p.id}>
            <label className="field-row save-item">
              <input
                type="checkbox"
                checked={Boolean(entryByPlaylist[p.id])}
                disabled={busyId === p.id}
                onChange={() => toggle(p.id)}
              />
              <span className="save-title">{p.title}</span>
              {!p.isPublic && <Lock size={14} aria-label="Gizli" />}
            </label>
          </li>
        ))}
      </ul>
      {message && <p className="form-error" role="alert">{message}</p>}
      <form className="save-new" onSubmit={handleCreate}>
        <input
          className="input"
          name="newPlaylist"
          placeholder="Yeni liste adı…"
          aria-label="Yeni liste adı"
          autoComplete="off"
          maxLength={255}
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
        />
        <button type="submit" className="icon-btn" aria-label="Liste oluştur" disabled={!newTitle.trim() || isCreating}>
          <Plus size={20} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
