package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.entity.Video;
import com.yutkubeygo.watchit.entity.VideoTranscript;
import com.yutkubeygo.watchit.entity.VisualSegment;
import com.yutkubeygo.watchit.enums.TranscriptStatus;
import com.yutkubeygo.watchit.repository.VideoTranscriptRepository;
import com.yutkubeygo.watchit.repository.VisualSegmentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

//Görsel transkript (V31): sahne kareleri -> Gemini açıklamaları -> visual_segments + vektörler.
//Konuşma transkripti hazır olunca başlar (TranscriptWorker). Başarısız olursa yalnız görsel kısım FAILED olur,
//soru-cevap konuşmayla eskisi gibi çalışır.
@Component
public class VisualTranscriptWorker {

    private static final Logger log = LoggerFactory.getLogger(VisualTranscriptWorker.class);
    private static final int MAX_ERROR_LENGTH = 500;

    private final VideoTranscriptRepository transcriptRepository;
    private final VisualSegmentRepository segmentRepository;
    private final SceneFrameClient sceneClient;
    private final VisualDescriber describer;
    private final TranscriptIndexer indexer;
    private final TranscriptSummarizer summarizer;
    private final TransactionTemplate transactionTemplate;

    //Bir videodan en fazla bu kadar kare anlatılır (10 dk film ~40 kare = 4 istek)
    @Value("${visual.max-frames:40}")
    private int maxFrames = 40;
    //Gemini isteklerinin arası: ücretsiz katmanda dakikada 15 istek; soru-cevaba da yer kalsın
    @Value("${visual.pause-ms:5000}")
    private long pauseMs = 5000;

    public VisualTranscriptWorker(VideoTranscriptRepository transcriptRepository, VisualSegmentRepository segmentRepository,
                                  SceneFrameClient sceneClient, VisualDescriber describer, TranscriptIndexer indexer,
                                  TranscriptSummarizer summarizer, TransactionTemplate transactionTemplate)
    {
        this.transcriptRepository = transcriptRepository;
        this.segmentRepository = segmentRepository;
        this.sceneClient = sceneClient;
        this.describer = describer;
        this.indexer = indexer;
        this.summarizer = summarizer;
        this.transactionTemplate = transactionTemplate;
    }

    @Async("visualExecutor")
    public void processAsync(Long videoId)
    {
        process(videoId);
    }

    //PENDING -> PROCESSING -> READY ya da FAILED
    public void process(Long videoId)
    {
        VideoTranscript transcript = transcriptRepository.findByVideoId(videoId).orElse(null);
        //Video silindiyse, konuşma transkripti hazır değilse ya da iş başka yerden alındıysa yapılacak bir şey yok
        if(transcript == null || transcript.getStatus() != TranscriptStatus.READY
                || transcript.getVisualStatus() != TranscriptStatus.PENDING)
            return;
        Video video = transcript.getVideo();
        transcriptRepository.setVisualStatus(videoId, TranscriptStatus.PROCESSING, null);
        log.info("Görsel transkript başladı: video {}", videoId);

        try
        {
            SceneFrameClient.Scenes scenes = sceneClient.fetch(video.getVideoUrl(), maxFrames);
            List<SceneFrameClient.Frame> frames = scenes.frames();
            double duration = scenes.duration() > 0 ? scenes.duration()
                    : (video.getDurationInSeconds() != null ? video.getDurationInSeconds() : 0);

            List<VisualSegment> segments = describeAll(video, frames, duration);
            if(segments.isEmpty())
                throw new IllegalStateException("Gemini karelerin hiçbirini açıklamadı");

            //Eski açıklamaları silmek ve yenilerini yazmak tek transaction: yarım iş kalmaz
            List<VisualSegment> saved = transactionTemplate.execute(status -> {
                segmentRepository.deleteByVideoId(videoId);
                return segmentRepository.saveAll(segments);
            });
            int chunks = indexer.indexVisual(videoId, saved);

            //Konuşması olmayan videonun özeti yoksa görüntüden yazılır ("Bu video ne anlatıyor?")
            if(transcript.getSummary() == null)
                writeSummary(video, saved);

            transcriptRepository.setVisualStatus(videoId, TranscriptStatus.READY, null);
            log.info("Görsel transkript hazır: video {}, {} kare açıklandı, {} parça", videoId, saved.size(), chunks);
        }
        catch(Exception e)
        {
            String message = "Görüntüler açıklanamadı: " + e.getMessage();
            log.warn("Görsel transkript başarısız: video {}: {}", videoId, message);
            transcriptRepository.setVisualStatus(videoId, TranscriptStatus.FAILED,
                    message.length() <= MAX_ERROR_LENGTH ? message : message.substring(0, MAX_ERROR_LENGTH - 1) + "…");
        }
    }

    //Kareler gruplar hâlinde anlatılır. Her açıklama kendi karesinden bir sonraki kareye kadar olan aralığı kapsar
    //(son kare videonun sonuna kadar). Açıklanmayan kare atlanır, aralığı bir öncekine kalmaz (yanlış zaman vermesin)
    private List<VisualSegment> describeAll(Video video, List<SceneFrameClient.Frame> frames, double duration)
            throws InterruptedException
    {
        List<VisualSegment> result = new ArrayList<>();
        String previous = null;
        for(int from = 0; from < frames.size(); from += VisualDescriber.BATCH_SIZE)
        {
            if(from > 0)
                Thread.sleep(pauseMs);
            List<SceneFrameClient.Frame> batch = frames.subList(from, Math.min(from + VisualDescriber.BATCH_SIZE, frames.size()));
            Map<Integer, String> texts = describeWithRetry(video.getTitle(), batch, previous);
            for(int i = 0; i < batch.size(); i++)
            {
                String text = texts.get(i);
                if(text == null)
                    continue;
                int index = from + i;
                double start = frames.get(index).time();
                double end = index + 1 < frames.size() ? frames.get(index + 1).time() : Math.max(duration, start + 1);
                VisualSegment segment = new VisualSegment();
                segment.setVideo(video);
                segment.setStartSeconds(start);
                segment.setEndSeconds(end);
                segment.setText(text);
                result.add(segment);
                previous = text;
            }
        }
        return result;
    }

    //Gemini bazen grubun cevabını bozuk ya da eksik döndürüyor (28 Kasım denemesinde 38 videonun birinde 12 kare kayboldu).
    //Yarısından azı açıklandıysa grup ikiye bölünüp bir kez daha sorulur; küçük grupta cevap daha kısa, bozulma daha seyrek
    private Map<Integer, String> describeWithRetry(String title, List<SceneFrameClient.Frame> batch, String previous)
            throws InterruptedException
    {
        Map<Integer, String> texts = describer.describe(title, batch, previous);
        if(texts.size() * 2 >= batch.size() || batch.size() < 2)
            return texts;
        log.info("Kare grubunun {} karesinden yalnız {} açıklandı, ikiye bölünüp yeniden soruluyor", batch.size(), texts.size());
        Map<Integer, String> merged = new java.util.HashMap<>(texts);
        int half = batch.size() / 2;
        for(int from : new int[]{0, half})
        {
            Thread.sleep(pauseMs);
            List<SceneFrameClient.Frame> part = batch.subList(from, from == 0 ? half : batch.size());
            describer.describe(title, part, previous).forEach((i, text) -> merged.putIfAbsent(from + i, text));
        }
        return merged;
    }

    //Özet isteğe bağlı: yazılamazsa görsel transkript yine hazır sayılır
    private void writeSummary(Video video, List<VisualSegment> segments)
    {
        try
        {
            String summary = summarizer.summarizeVisual(video.getTitle(), segments);
            if(summary != null)
                transcriptRepository.setSummaryIfMissing(video.getId(), summary);
        }
        catch(Exception e)
        {
            log.warn("Görüntüden özet yazılamadı: video {}: {}", video.getId(), e.getMessage());
        }
    }
}
