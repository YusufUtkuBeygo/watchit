package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.entity.TranscriptSegment;
import com.yutkubeygo.watchit.entity.VisualSegment;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;

//Transkript parçalarını vektöre çevirip vector_store'a yazar (2c).
//VectorStore (Spring AI) her parçanın metnini Gemini'ye gönderir, dönen 768 sayıyı metinle birlikte kaydeder.
//Parçalar "belge" olarak vektöre çevrilir (task-type=RETRIEVAL_DOCUMENT, application.properties).
//İki tür parça var (metadata.source): "speech" (konuşma, Whisper) ve "visual" (sahne açıklamaları, V31).
//Her tür yalnız kendi eskilerini siler: konuşma yeniden çıkarılınca görüntü parçaları, görüntü yenilenince konuşma kalır.
//Eski konuşma parçalarında source alanı yok; yokluğu "speech" sayılır.
@Service
public class TranscriptIndexer {

    public static final String SPEECH = "speech";
    public static final String VISUAL = "visual";

    private final VectorStore vectorStore;
    private final JdbcTemplate jdbcTemplate;

    public TranscriptIndexer(VectorStore vectorStore, JdbcTemplate jdbcTemplate)
    {
        this.vectorStore = vectorStore;
        this.jdbcTemplate = jdbcTemplate;
    }

    //Videonun eski konuşma parçalarını siler, yenilerini yazar. Döndürdüğü: kaç parça yazıldı.
    public int index(Long videoId, List<TranscriptSegment> segments)
    {
        return write(videoId, SPEECH, TranscriptChunker.chunk(segments));
    }

    //Sahne açıklamaları da konuşma gibi 45-60 sn'lik parçalara toplanır (tek kare açıklaması az bilgi taşır).
    //Parçalayıcı konuşma cümlesi bekliyor: açıklamalar kaydedilmeyen geçici cümle nesnelerine çevrilip verilir
    public int indexVisual(Long videoId, List<VisualSegment> segments)
    {
        List<TranscriptSegment> asSentences = segments.stream().map(v -> {
            TranscriptSegment s = new TranscriptSegment();
            s.setStartSeconds(v.getStartSeconds());
            s.setEndSeconds(v.getEndSeconds());
            s.setText(v.getText());
            return s;
        }).toList();
        return write(videoId, VISUAL, TranscriptChunker.chunk(asSentences));
    }

    //Önce yeniler yazılır, sonra eskiler silinir. Tersi olunca Gemini kotası dolduğunda (429) eski parçalar silinmiş,
    //yenileri yazılamamış kalıyor ve video aramadan düşüyordu (29 Kasım'da 7 videoda oldu)
    private int write(Long videoId, String source, List<TranscriptChunker.Chunk> chunks)
    {
        List<Document> documents = chunks.stream()
                .map(c -> new Document(c.text(), Map.of(
                        "videoId", videoId,
                        "start", c.start(),
                        "end", c.end(),
                        "source", source)))
                .toList();
        if(!documents.isEmpty())
            vectorStore.add(documents);
        deleteOld(videoId, source, documents.stream().map(Document::getId).toList());
        return documents.size();
    }

    //Videonun o türdeki eski parçalarını siler; az önce yazılanlar (keepIds) kalır.
    //video_id sütunu V12'de metadata'dan üretiliyor; keepIds PostgreSQL dizisi olarak gider: "{id1,id2}"
    private void deleteOld(Long videoId, String source, List<String> keepIds)
    {
        jdbcTemplate.update("DELETE FROM vector_store WHERE video_id = ? AND coalesce(metadata->>'source', 'speech') = ? "
                + "AND id <> ALL (?::uuid[])", videoId, source, "{" + String.join(",", keepIds) + "}");
    }

    //Video silinince veritabanı kendisi siler (V12); bu metot bütün parçaları elle temizlemek için
    public void deleteForVideo(Long videoId)
    {
        vectorStore.delete("videoId == " + videoId);
    }
}
