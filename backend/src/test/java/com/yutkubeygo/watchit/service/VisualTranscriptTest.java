package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.dto.QuestionResponseDto;
import com.yutkubeygo.watchit.entity.Video;
import com.yutkubeygo.watchit.entity.VideoTranscript;
import com.yutkubeygo.watchit.entity.VisualSegment;
import com.yutkubeygo.watchit.enums.TranscriptStatus;
import com.yutkubeygo.watchit.repository.VideoTranscriptRepository;
import com.yutkubeygo.watchit.repository.VisualSegmentRepository;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

//Görsel transkript (V31): medya servisinin zip'i, Gemini cevabının ayrıştırılması, işçinin akışı ve soru-cevap mesajı.
//Gemini ve medya servisi sahte: test ağa çıkmaz
class VisualTranscriptTest {

    private static SceneFrameClient.Frame frame(double time)
    {
        return new SceneFrameClient.Frame(time, new byte[]{1, 2, 3});
    }

    @Test
    void sceneZipIsReadWithTimes() throws Exception
    {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try(ZipOutputStream zip = new ZipOutputStream(bytes))
        {
            for(String name : new String[]{"000.jpg", "001.jpg", "../kotu.jpg"})
            {
                zip.putNextEntry(new ZipEntry(name));
                zip.write(new byte[]{9});
            }
            zip.putNextEntry(new ZipEntry("times.json"));
            zip.write("{\"duration\": 30.5, \"times\": [0.0, 12.4]}".getBytes(StandardCharsets.UTF_8));
        }
        SceneFrameClient.Scenes scenes = new SceneFrameClient("http://localhost:1")
                .read(new ByteArrayInputStream(bytes.toByteArray()));

        assertThat(scenes.duration()).isEqualTo(30.5);
        //Beklenmeyen ad (../kotu.jpg) alınmaz
        assertThat(scenes.frames()).extracting(SceneFrameClient.Frame::time).containsExactly(0.0, 12.4);
    }

    @Test
    void describerAnswerIsParsedSafely()
    {
        VisualDescriber describer = new VisualDescriber(mock(ChatModel.class), "");
        assertThat(describer.parse("```json\n[{\"i\":0,\"text\":\"Bir sokak.\"},{\"i\":1,\"text\":\" \"},{\"i\":5,\"text\":\"fazla\"}]\n```", 2))
                .containsExactly(Map.entry(0, "Bir sokak."));
        assertThat(describer.parse("bozuk cevap", 2)).isEmpty();
        assertThat(describer.parse(null, 2)).isEmpty();
        //Çok uzun açıklama kısaltılır
        assertThat(describer.parse("[{\"i\":0,\"text\":\"" + "a".repeat(900) + "\"}]", 1).get(0)).hasSize(VisualDescriber.MAX_TEXT);
    }

    //--- İşçi ---

    private final VideoTranscriptRepository transcriptRepository = mock(VideoTranscriptRepository.class);
    private final VisualSegmentRepository segmentRepository = mock(VisualSegmentRepository.class);
    private final SceneFrameClient sceneClient = mock(SceneFrameClient.class);
    private final VisualDescriber describer = mock(VisualDescriber.class);
    private final TranscriptIndexer indexer = mock(TranscriptIndexer.class);
    private final TranscriptSummarizer summarizer = mock(TranscriptSummarizer.class);

    private VisualTranscriptWorker worker(VideoTranscript transcript)
    {
        when(transcriptRepository.findByVideoId(7L)).thenReturn(Optional.of(transcript));
        when(segmentRepository.saveAll(anyList())).thenAnswer(i -> i.getArgument(0));
        VisualTranscriptWorker worker = new VisualTranscriptWorker(transcriptRepository, segmentRepository, sceneClient, describer,
                indexer, summarizer, new TransactionTemplate(mock(PlatformTransactionManager.class)));
        ReflectionTestUtils.setField(worker, "pauseMs", 0L);
        return worker;
    }

    private static VideoTranscript transcript(String summary)
    {
        Video video = new Video();
        video.setId(7L);
        video.setTitle("Sessiz film");
        video.setVideoUrl("http://localhost:9000/watchit-images/film.mp4");
        video.setDurationInSeconds(100);
        VideoTranscript t = new VideoTranscript();
        t.setVideo(video);
        t.setStatus(TranscriptStatus.READY);
        t.setVisualStatus(TranscriptStatus.PENDING);
        t.setSummary(summary);
        return t;
    }

    @Test
    @SuppressWarnings("unchecked")
    void framesAreDescribedInBatchesAndCoverUntilNextFrame()
    {
        //14 kare: 12 + 2, iki istek. Her kare bir sonrakine kadar, son kare videonun sonuna kadar
        List<SceneFrameClient.Frame> frames = new ArrayList<>();
        for(int i = 0; i < 14; i++)
            frames.add(frame(i * 5.0));
        when(sceneClient.fetch(anyString(), anyInt())).thenReturn(new SceneFrameClient.Scenes(100, frames));
        when(describer.describe(anyString(), anyList(), any())).thenAnswer(inv -> {
            List<SceneFrameClient.Frame> batch = inv.getArgument(1);
            Map<Integer, String> texts = new java.util.HashMap<>();
            for(int i = 0; i < batch.size(); i++)
                texts.put(i, "sahne " + batch.get(i).time());
            texts.remove(1);    //bir kare açıklanmamış olsun
            return texts;
        });

        worker(transcript(null)).process(7L);

        verify(describer, times(2)).describe(anyString(), anyList(), any());
        ArgumentCaptor<List<VisualSegment>> saved = ArgumentCaptor.forClass(List.class);
        verify(segmentRepository).saveAll(saved.capture());
        List<VisualSegment> segments = saved.getValue();
        assertThat(segments).hasSize(12);   //14 kare, iki grupta da 1. kare açıklanmadı
        assertThat(segments.getFirst().getStartSeconds()).isEqualTo(0.0);
        assertThat(segments.getFirst().getEndSeconds()).isEqualTo(5.0);
        //Son kare (65. sn) açıklanmadı: son sahne 60-65 olur, 65-100 boş kalır (yanlış zaman verilmesin)
        assertThat(segments.getLast().getStartSeconds()).isEqualTo(60.0);
        assertThat(segments.getLast().getEndSeconds()).isEqualTo(65.0);
        verify(indexer).indexVisual(eq(7L), anyList());
        //Özeti yoktu: görüntüden yazılır; durum en son READY
        verify(summarizer).summarizeVisual(eq("Sessiz film"), anyList());
        verify(transcriptRepository).setVisualStatus(7L, TranscriptStatus.READY, null);
    }

    @Test
    @SuppressWarnings("unchecked")
    void existingSpeechSummaryIsKept()
    {
        when(sceneClient.fetch(anyString(), anyInt())).thenReturn(new SceneFrameClient.Scenes(10, List.of(frame(0))));
        when(describer.describe(anyString(), anyList(), any())).thenReturn(Map.of(0, "bir oda"));

        worker(transcript("konuşmadan yazılmış özet")).process(7L);

        //Tek kare: videonun sonuna kadar
        ArgumentCaptor<List<VisualSegment>> saved = ArgumentCaptor.forClass(List.class);
        verify(segmentRepository).saveAll(saved.capture());
        assertThat(saved.getValue().getFirst().getEndSeconds()).isEqualTo(10.0);
        verify(summarizer, never()).summarizeVisual(anyString(), anyList());
        verify(transcriptRepository).setVisualStatus(7L, TranscriptStatus.READY, null);
    }

    @Test
    @SuppressWarnings("unchecked")
    void halfEmptyBatchIsRetriedInTwoParts()
    {
        //İlk cevap 12 karenin yalnız 2'sini açıklıyor: grup 6 + 6 yeniden sorulur, eksikler tamamlanır
        List<SceneFrameClient.Frame> frames = new ArrayList<>();
        for(int i = 0; i < 12; i++)
            frames.add(frame(i * 10.0));
        when(sceneClient.fetch(anyString(), anyInt())).thenReturn(new SceneFrameClient.Scenes(120, frames));
        when(describer.describe(anyString(), anyList(), any())).thenAnswer(inv -> {
            List<SceneFrameClient.Frame> batch = inv.getArgument(1);
            Map<Integer, String> texts = new java.util.HashMap<>();
            if(batch.size() == 12)
            {
                texts.put(0, "ilk");
                texts.put(1, "ikinci");
            }
            else
                for(int i = 0; i < batch.size(); i++)
                    texts.put(i, "yeniden " + batch.get(i).time());
            return texts;
        });

        worker(transcript("özet")).process(7L);

        verify(describer, times(3)).describe(anyString(), anyList(), any());
        ArgumentCaptor<List<VisualSegment>> saved = ArgumentCaptor.forClass(List.class);
        verify(segmentRepository).saveAll(saved.capture());
        assertThat(saved.getValue()).hasSize(12);
        //İlk cevapta gelenler korunur, eksikler yeniden sorulandan
        assertThat(saved.getValue().getFirst().getText()).isEqualTo("ilk");
        assertThat(saved.getValue().getLast().getText()).isEqualTo("yeniden 110.0");
    }

    @Test
    void failureMarksOnlyVisualAsFailed()
    {
        when(sceneClient.fetch(anyString(), anyInt())).thenThrow(new IllegalStateException("medya servisi kapalı"));

        worker(transcript(null)).process(7L);

        verify(transcriptRepository).setVisualStatus(eq(7L), eq(TranscriptStatus.FAILED), contains("medya servisi kapalı"));
        verify(indexer, never()).indexVisual(anyLong(), anyList());
        verify(segmentRepository, never()).deleteByVideoId(anyLong());
    }

    @Test
    void notPendingIsSkipped()
    {
        VideoTranscript t = transcript(null);
        t.setVisualStatus(TranscriptStatus.READY);

        worker(t).process(7L);

        verifyNoInteractions(sceneClient, describer);
    }

    //--- Soru-cevap mesajı ---

    @Test
    void questionMessageSeparatesSpeechAndVisual()
    {
        String message = QuestionService.buildUserMessage("Film", null, List.of(
                new QuestionResponseDto.Source(30, 60, "görüntü: şapkalı adam", 0.7, QuestionResponseDto.VISUAL),
                new QuestionResponseDto.Source(0, 30, "merhaba dedi", 0.8)), "Ne oluyor?");

        assertThat(message).contains("Transkript parçaları:\n[00:00 - 00:30] merhaba dedi");
        assertThat(message).contains("Görüntü açıklamaları (sahne karelerinden otomatik çıkarıldı, zamanlar yaklaşık):\n[00:30 - 01:00] görüntü: şapkalı adam");
        assertThat(message.indexOf("merhaba")).isLessThan(message.indexOf("şapkalı"));
    }

    @Test
    void onlyVisualDoesNotClaimNothingInVideo()
    {
        String withVisual = QuestionService.buildUserMessage("Film", null, List.of(
                new QuestionResponseDto.Source(0, 30, "görüntü: sokak", 0.7, QuestionResponseDto.VISUAL)), "Nerede?");
        assertThat(withVisual).contains("konuşmada bu soruyla ilgili bir bölüm yok").doesNotContain("bölüm bulunamadı");

        //Görsel parçası olmayan eski durum aynen
        String none = QuestionService.buildUserMessage("Film", null, List.of(), "Nerede?");
        assertThat(none).contains("videoda bu soruyla ilgili bir bölüm bulunamadı").doesNotContain("Görüntü açıklamaları");
    }
}
