package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.enums.TranscriptStatus;
import com.yutkubeygo.watchit.repository.VideoTranscriptRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

//Görsel transkripti başlatır: konuşma transkripti hazır olunca (TranscriptWorker) ve açılışta eksik olanlar için.
//visual.enabled=false: hiç üretilmez (soru-cevaptan kapatmak için qa.visual-max-chunks=0)
@Service
public class VisualTranscriptService {

    private final VideoTranscriptRepository transcriptRepository;
    private final VisualTranscriptWorker worker;
    private final boolean enabled;
    private final boolean runOnStartup;

    public VisualTranscriptService(VideoTranscriptRepository transcriptRepository, VisualTranscriptWorker worker,
                                   @Value("${visual.enabled:true}") boolean enabled,
                                   @Value("${visual.run-on-startup:true}") boolean runOnStartup)
    {
        this.transcriptRepository = transcriptRepository;
        this.worker = worker;
        this.enabled = enabled;
        this.runOnStartup = runOnStartup;
    }

    //Sıraya koyar (PENDING) ve arka planda başlatır
    public void start(Long videoId)
    {
        if(!enabled)
            return;
        if(transcriptRepository.setVisualStatus(videoId, TranscriptStatus.PENDING, null) > 0)
            worker.processAsync(videoId);
    }

    //Özellik sonradan eklendi: görsel transkripti olmayan (ya da yarım kalmış, başarısız olmuş) hazır videolar sıraya girer.
    //Testlerde kapalı (build.gradle): testler gerçek yerel veritabanına bağlanıyor, Gemini'ye istek atmasınlar
    @EventListener(ApplicationReadyEvent.class)
    public void fillMissing()
    {
        if(!enabled || !runOnStartup)
            return;
        for(Long videoId : transcriptRepository.findVideoIdsWithoutVisual())
            start(videoId);
    }
}
