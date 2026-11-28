import { useEffect, useRef, useState } from 'react';
import { Sparkles, CircleAlert, FileText, LogIn, ArrowUp, Film, Globe, Layers, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { askVideo, getTranscript, requestTranscript } from '../services/transcriptService';
import { LinesSkeleton } from './Skeleton';
import EmptyState from './EmptyState';
import './AskVideoPanel.css';

//Transkript hazırlanırken durum bu sıklıkla yeniden okunur
const POLL_MS = 5000;
const MAX_QUESTION = 500;
const SUGGESTIONS = ['Bu video ne anlatıyor?', 'Başında ne oluyor?', 'Sonunda ne oluyor?'];
//Konuşmasız video: sorular görüntü açıklamalarından cevaplanır
const VISUAL_SUGGESTIONS = ['Bu videoda neler oluyor?', 'Başında ne görünüyor?', 'Sonunda ne oluyor?'];

//"04:59" -> 299 saniye
function toSeconds(clock) {
  const [m, s] = clock.split(':').map(Number);
  return m * 60 + s;
}

//299 -> "04:59"
function toClock(seconds) {
  const total = Math.floor(seconds);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

//Cevaptaki "04:59" gibi zamanları tıklanabilir düğmeye çevirir (tıklayınca video oraya atlar)
function AnswerText({ text, onSeek }) {
  const parts = text.split(/(\b\d{1,2}:\d{2}\b)/g);
  return (
    <p className="ask-answer-text">
      {parts.map((part, i) =>
        /^\d{1,2}:\d{2}$/.test(part) ? (
          <button key={i} type="button" className="ask-time" onClick={() => onSeek(toSeconds(part))}
            aria-label={`Videoda ${part} anına git`}>
            {part}
          </button>
        ) : (
          <span key={i}>{part}</span>
        ))}
    </p>
  );
}

//Hareket azaltma açıksa (işletim sistemi ayarı) cevap yazılarak değil, bir anda görünür
function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

//Cevap kelime kelime belirir (sohbet hissi). Bittiğinde onDone çağrılır; dakika etiketleri ve kaynaklar ondan sonra gelir.
//Kelimeler boşluklardan bölünür: "04:59" gibi zamanlar bütün kalır, yarım yazılmış dakika görünmez
function TypingAnswer({ text, animate, onSeek, onDone }) {
  const words = text.split(/(\s+)/);
  const [shown, setShown] = useState(animate ? 0 : words.length);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; });

  useEffect(() => {
    if (shown >= words.length) {
      onDoneRef.current?.();
      return undefined;
    }
    //Uzun cevap uzun beklemesin: toplam süre ~1,5 sn civarında kalsın diye adım başına birkaç kelime
    const step = Math.max(1, Math.ceil(words.length / 90));
    const timer = setTimeout(() => setShown((n) => Math.min(words.length, n + step)), 18);
    return () => clearTimeout(timer);
  }, [shown, words.length]);

  const done = shown >= words.length;
  return (
    <div className={done ? '' : 'ask-typing'}>
      <AnswerText text={words.slice(0, shown).join('')} onSeek={onSeek} />
    </div>
  );
}

//Cevap beklenirken: "Düşünüyor" + zıplayan noktalar. Bekleme uzadıkça yazı, backend'in o an yaptığını söyler
function ThinkingBubble() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = seconds >= 10
    ? 'Biraz uzun sürdü, başka bir modele soruluyor'
    : seconds >= 3 ? 'Videonun içeriğine bakıyor' : 'Düşünüyor';
  return (
    <li className="ask-msg ask-msg-bot ask-enter">
      <span className="ask-avatar" aria-hidden="true"><Sparkles size={16} /></span>
      <div className="ask-bubble ask-bubble-bot ask-thinking" role="status">
        <span>{label}</span>
        <span className="ask-dots" aria-hidden="true"><i /><i /><i /></span>
      </div>
    </li>
  );
}

function errorText(status) {
  if (status === 401) return 'Oturumun süresi dolmuş, tekrar giriş yap.';
  if (status === 409) return 'Bu videonun transkripti henüz hazır değil.';
  if (status === 429) return 'Çok fazla soru sordun (dakikada 5, günde 50). Biraz bekleyip tekrar dene.';
  if (status === 503 || status == null) return 'Şu an cevap verilemiyor. Biraz sonra tekrar dene.';
  return 'Soru gönderilemedi. Biraz sonra tekrar dene.';
}

//Cevabın kaynağı (backend basis): videodan mı, genel bilgiden mi
const BASIS = {
  VIDEO: { icon: Film, text: 'Videodan' },
  MIXED: { icon: Layers, text: 'Video + genel bilgi' },
  GENERAL: { icon: Globe, text: 'Genel bilgi' },
  //Backend'in değil ekranın etiketi: videodan gelen cevabın bütün kaynakları görüntü açıklamasıysa
  VISUAL: { icon: Eye, text: 'Görüntüden' },
};

//Cevabın etiketi: videoya dayanan cevabın kaynaklarının hepsi sahne açıklamasıysa "Görüntüden"
function basisOf(item) {
  const sources = item.sources || [];
  if (item.basis === 'VIDEO' && sources.length > 0 && sources.every((s) => s.kind === 'VISUAL')) return 'VISUAL';
  return item.basis;
}

//Tek soru-cevap: sağda soru, solda düşünüyor baloncuğu ya da (yazılarak gelen) cevap
function MessagePair({ item, onSeek, onTyped }) {
  return (
    <>
      <li className="ask-msg ask-msg-user ask-enter">
        <div className="ask-bubble ask-bubble-user"><p>{item.question}</p></div>
      </li>
      {item.pending ? (
        <ThinkingBubble />
      ) : (
        <li className="ask-msg ask-msg-bot ask-enter">
          <span className="ask-avatar" aria-hidden="true"><Sparkles size={16} /></span>
          <div className={`ask-bubble ask-bubble-bot ${item.error ? 'is-error' : ''}`}>
            {item.error ? (
              <p role="alert">{item.error}</p>
            ) : (
              <TypingAnswer text={item.answer} animate={!item.typed} onSeek={onSeek} onDone={item.typed ? undefined : onTyped} />
            )}
            {item.typed && BASIS[basisOf(item)] && (
              <span className={`ask-basis ask-fade ask-basis-${basisOf(item).toLowerCase()}`}>
                {(() => { const Icon = BASIS[basisOf(item)].icon; return <Icon size={13} aria-hidden="true" />; })()}
                {BASIS[basisOf(item)].text}
              </span>
            )}
            {item.typed && item.sources?.length > 0 && (
              <div className="ask-sources ask-fade">
                <span className="ask-sources-label">Videoda:</span>
                {/* Backend benzerlik sırasıyla verir; ekranda zaman sırası daha okunur */}
                {/* Görüntü açıklamasından gelen dakika göz simgesiyle: "orada şu görünüyor" */}
                {[...item.sources].sort((a, b) => a.start - b.start).map((s) => (
                  <button key={`${s.kind}-${s.start}`} type="button" className="ask-time" onClick={() => onSeek(s.start)}
                    title={s.kind === 'VISUAL' ? `Görüntü: ${s.text}` : s.text}
                    aria-label={`${s.kind === 'VISUAL' ? 'Görüntüde' : 'Videoda'} ${toClock(s.start)} anına git`}>
                    {s.kind === 'VISUAL' && <Eye size={12} aria-hidden="true" />}
                    {toClock(s.start)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </li>
      )}
    </>
  );
}

//İzleme sayfasındaki "Videoya sor" paneli: transkript durumu, soru kutusu ve cevaplar.
//Cevaplar videodaki konuşma ve görüntülerden üretilir; dakikaya tıklayınca video oraya atlar (onSeek).
//videoProcessing: video hâlâ dönüştürülüyor; transkript dönüştürmeden sonra kendiliğinden başlar
//onSourcesChange: son cevabın kaynak aralıkları değişince çağrılır (oynatıcının zaman çubuğunda sarı işaret olurlar)
export default function AskVideoPanel({ videoId, isOwner, onSeek, videoProcessing = false, onSourcesChange }) {
  const { user } = useAuth();
  const [transcript, setTranscript] = useState(null);   //null: yükleniyor
  const [loadError, setLoadError] = useState(false);
  const [question, setQuestion] = useState('');
  const [inputError, setInputError] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState('');
  const [isRequesting, setIsRequesting] = useState(false);
  //Bu oturumdaki soru-cevaplar (kaydedilmez, sayfadan çıkınca kaybolur)
  const [history, setHistory] = useState([]);
  const inputRef = useRef(null);
  //Sohbet kutusu: yeni mesaj ya da yazılan cevap gelince kutunun içinde en alta kayar (sayfa kaymaz)
  const threadRef = useRef(null);

  //Dönüştürme az önce bittiyse transkript birkaç saniye içinde sıraya girer: o arada "transkript yok" demeyip
  //birkaç kez daha yokluyoruz (prop değişince state'i ayarlamak: React'in önerdiği kalıp, effect'e gerek yok)
  const [prevProcessing, setPrevProcessing] = useState(videoProcessing);
  const [graceLeft, setGraceLeft] = useState(0);
  if (prevProcessing !== videoProcessing) {
    setPrevProcessing(videoProcessing);
    if (prevProcessing && !videoProcessing) setGraceLeft(6);
  }

  //Son cevabın kaynakları sayfaya bildirilir (oynatıcının zaman çubuğundaki işaretler)
  const onSourcesChangeRef = useRef(onSourcesChange);
  useEffect(() => { onSourcesChangeRef.current = onSourcesChange; });
  useEffect(() => {
    const last = [...history].reverse().find((item) => item.sources?.length > 0);
    onSourcesChangeRef.current?.(last ? last.sources : []);
  }, [history]);

  useEffect(() => {
    const box = threadRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  });

  const status = transcript?.status;
  const isWorking = status === 'PENDING' || status === 'PROCESSING';
  const speechCount = transcript?.segments ? transcript.segments.length : 0;
  //Görsel transkript (sahne açıklamaları): konuşmasız videoda (sessiz film, yalnız müzik) soru-cevap bununla çalışır
  const visualCount = transcript?.visualCount || 0;
  const visualWorking = transcript?.visualStatus === 'PENDING' || transcript?.visualStatus === 'PROCESSING';
  const silent = status === 'READY' && speechCount === 0;

  //Transkript durumunu oku; hazırlanıyorsa birkaç saniyede bir yeniden oku
  useEffect(() => {
    let ignore = false;
    let timer = null;
    let grace = graceLeft;

    const load = async () => {
      try {
        const data = await getTranscript(videoId);
        if (ignore) return;
        setTranscript(data);
        setLoadError(false);
        //Konuşmasız videoda sahneler incelenirken de beklenir: bitince soru kutusu açılır
        const silentVisualWorking = data.status === 'READY' && !(data.segments?.length > 0)
          && (data.visualStatus === 'PENDING' || data.visualStatus === 'PROCESSING');
        let waiting = data.status === 'PENDING' || data.status === 'PROCESSING' || silentVisualWorking
          || (data.status === 'NOT_STARTED' && videoProcessing);
        if (!waiting && data.status === 'NOT_STARTED' && grace > 0) {
          grace -= 1;
          waiting = true;
        } else if (grace > 0 || graceLeft > 0) {
          setGraceLeft(0);
        }
        if (waiting) timer = setTimeout(load, POLL_MS);
      } catch (error) {
        if (!ignore) setLoadError(true);
        console.error('Transkript durumu okunamadı:', error);
      }
    };

    load();
    return () => { ignore = true; clearTimeout(timer); };
  }, [videoId, isRequesting, videoProcessing, graceLeft]);

  const handleRequest = async () => {
    setIsRequesting(true);
    try {
      const data = await requestTranscript(videoId);
      setTranscript(data);
    } catch (error) {
      console.error('Transkript başlatılamadı:', error);
    } finally {
      //isRequesting değişince durum yeniden okunur ve takip başlar
      setIsRequesting(false);
    }
  };

  //Soru hemen akışa eklenir (sohbet gibi), cevap gelince aynı mesaja yazılır; hata da asistan baloncuğunda görünür
  const ask = async (text) => {
    const clean = text.trim();
    if (!clean) {
      setInputError('Bir soru yaz.');
      inputRef.current?.focus();
      return;
    }
    if (isAsking) return;
    setInputError('');
    setAskError('');
    setIsAsking(true);
    const id = Date.now();
    setHistory((old) => [...old, { id, question: clean, pending: true }]);
    setQuestion('');
    try {
      const result = await askVideo(videoId, clean);
      setHistory((old) => old.map((m) => (m.id === id ? { ...m, ...result, pending: false, typed: prefersReducedMotion() } : m)));
    } catch (error) {
      setHistory((old) => old.map((m) => (m.id === id ? { ...m, pending: false, error: errorText(error.response?.status), typed: true } : m)));
    } finally {
      setIsAsking(false);
    }
  };

  const markTyped = (id) => setHistory((old) => old.map((m) => (m.id === id ? { ...m, typed: true } : m)));

  const handleSubmit = (e) => {
    e.preventDefault();
    ask(question);
  };

  let body;
  if (loadError) {
    body = <p className="ask-hint">Durum okunamadı. Sayfayı yenileyip tekrar dene.</p>;
  } else if (transcript == null) {
    body = <LinesSkeleton label="Soru-cevap durumu yükleniyor…" />;
  } else if (isWorking) {
    body = (
      <p className="ask-hint" role="status">
        <span className="ask-spinner" aria-hidden="true" />
        Video yazıya çevriliyor… Birkaç dakika sürebilir, hazır olunca soru sorabilirsin.
      </p>
    );
  } else if (status === 'NOT_STARTED' && (videoProcessing || graceLeft > 0)) {
    body = (
      <p className="ask-hint" role="status">
        <span className="ask-spinner" aria-hidden="true" />
        Video hazırlanıyor. Bitince yazıya çevrilecek, sonra soru sorabilirsin.
      </p>
    );
  } else if (status !== 'READY') {
    const failed = status === 'FAILED';
    body = (
      <EmptyState
        compact
        icon={failed ? CircleAlert : FileText}
        title={failed ? 'Soru-cevap açılamadı' : 'Soru-cevap kapalı'}
        text={failed
          ? (isOwner ? transcript.errorMessage || 'Transkript çıkarılamadı. Yeniden denemeyi dene.' : 'Bu videoya şu an soru sorulamıyor. Daha sonra tekrar bak.')
          : (isOwner ? 'Bu videonun transkripti yok. Çıkarırsan izleyiciler videoya soru sorabilir.' : 'Video sahibi transkript çıkarınca bu videoya soru sorabileceksin.')}
        action={isOwner && (
          <button type="button" className="btn" onClick={handleRequest} disabled={isRequesting}>
            {isRequesting ? 'Başlatılıyor…' : failed ? 'Yeniden dene' : 'Transkript çıkar'}
          </button>
        )}
      />
    );
  } else if (silent && visualWorking) {
    body = (
      <p className="ask-hint" role="status">
        <span className="ask-spinner" aria-hidden="true" />
        Bu videoda konuşma yok; sahneler inceleniyor. Bitince görüntülere bakarak sorularını cevaplayabilirim.
      </p>
    );
  } else if (silent && visualCount === 0) {
    body = (
      <EmptyState
        compact
        icon={FileText}
        title="Bu videoda konuşma yok"
        text="Bu video sessiz ya da yalnız müzik içeriyor, sahneleri de incelenemedi. Daha sonra tekrar bak."
      />
    );
  } else if (!user) {
    body = (
      <EmptyState
        compact
        icon={LogIn}
        title="Soru sormak için giriş yap"
        text="Giriş yapınca videodaki konuşma ve görüntülere dayanarak sorularını cevaplar, ilgili dakikayı gösterir."
      />
    );
  } else {
    body = (
      <>
        {/* Sohbet akışı. role="log": ekran okuyucu yeni mesajları sırayla okur; cevap yazılırken aria-busy,
            böylece yarım cümle değil bitmiş cevap okunur */}
        <ol className="ask-thread" ref={threadRef} role="log" aria-label="Videoya sor sohbeti"
          aria-busy={history.some((m) => m.pending || (!m.typed && !m.error))}>
          <li className="ask-msg ask-msg-bot">
            <span className="ask-avatar" aria-hidden="true"><Sparkles size={16} /></span>
            <div className="ask-bubble ask-bubble-bot">
              <p>
                {silent
                  ? 'Merhaba! Bu videoda konuşma yok; sorularını sahnelere bakarak cevaplarım. Cevaptaki dakikalara tıklarsan video oraya atlar.'
                  : 'Merhaba! Bu videoyla ilgili sorularını videodaki konuşmalara ve görüntülere dayanarak cevaplarım; cevaptaki dakikalara tıklarsan video oraya atlar. Konuyla ilgili genel sorularını da sorabilirsin.'}
              </p>
            </div>
          </li>
          {history.map((item) => (
            <MessagePair key={item.id} item={item} onSeek={onSeek} onTyped={() => markTyped(item.id)} />
          ))}
        </ol>

        {askError && <p className="form-error" role="alert">{askError}</p>}
        {/* Birkaç cümlelik transkript çoğunlukla şarkı sözüdür: soru sorulabilir ama cevap bulunamayabilir */}
        {speechCount > 0 && speechCount < 8 && visualCount === 0 && history.length === 0 && (
          <p className="ask-hint">Bu videoda çok az konuşma var (çoğu müzik); birçok soruya cevap bulunamayabilir.</p>
        )}

        {history.length === 0 && (
          <div className="ask-suggestions">
            {(silent ? VISUAL_SUGGESTIONS : SUGGESTIONS).map((s) => (
              <button key={s} type="button" className="ask-chip" onClick={() => ask(s)} disabled={isAsking}>{s}</button>
            ))}
          </div>
        )}

        <form className="ask-form" onSubmit={handleSubmit}>
          <label htmlFor="ask-input" className="sr-only">Videoya sorun</label>
          <input id="ask-input" ref={inputRef} className="ask-input" name="question" autoComplete="off"
            placeholder="Videoya bir soru sor…" maxLength={MAX_QUESTION}
            value={question} onChange={(e) => { setQuestion(e.target.value); setInputError(''); }}
            aria-invalid={Boolean(inputError)} aria-describedby={inputError ? 'ask-input-error' : undefined} />
          <button type="submit" className="ask-send" disabled={isAsking} aria-label={isAsking ? 'Cevap bekleniyor' : 'Sor'}>
            <ArrowUp size={18} aria-hidden="true" />
            Sor
          </button>
        </form>
        {inputError && <p id="ask-input-error" className="form-error">{inputError}</p>}
        <p className="ask-note">Cevaplar yapay zekâ ile videodaki konuşma ve görüntülerden üretilir, hatalı olabilir.</p>
      </>
    );
  }

  return (
    <section className="ask-panel" aria-labelledby="ask-title">
      <h2 id="ask-title" className="ask-title"><Sparkles size={18} aria-hidden="true" /> Videoya sor</h2>
      {body}
    </section>
  );
}
