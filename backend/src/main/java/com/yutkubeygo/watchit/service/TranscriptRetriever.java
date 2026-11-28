package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.dto.QuestionResponseDto;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.embedding.EmbeddingRequest;
import org.springframework.ai.google.genai.text.GoogleGenAiTextEmbeddingOptions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.List;

//Sorunun en yakın parçalarını bulur (RAG'in "retrieval" kısmı).
//1) Soru Gemini ile 768 sayıya çevrilir ("soru" olarak: RETRIEVAL_QUERY; parçalar "belge" olarak çevrilmişti)
//2) pgvector, yalnız bu videonun parçaları arasında kosinüs uzaklığına göre en yakınları sıralar (<=>)
//3) Benzerliği eşiğin altında kalanlar atılır: alakasız soruya "en az alakasız" parçayı vermemek için
@Service
public class TranscriptRetriever {

    private final EmbeddingModel embeddingModel;
    private final JdbcTemplate jdbcTemplate;
    private final double minScore;
    private final int maxChunks;
    //Görüntü parçaları (V31) konuşmadan ayrı aranır ve en fazla bu kadarı eklenir: konuşma parçalarının yerini kapmasın.
    //0: görüntü hiç kullanılmaz (soru-cevap görsel transkriptten önceki hâline döner)
    private final int visualMaxChunks;
    private final double visualMinScore;

    public TranscriptRetriever(EmbeddingModel embeddingModel, JdbcTemplate jdbcTemplate,
                               @Value("${qa.min-score}") double minScore,
                               @Value("${qa.max-chunks}") int maxChunks,
                               @Value("${qa.visual-max-chunks:2}") int visualMaxChunks,
                               @Value("${qa.visual-min-score:${qa.min-score}}") double visualMinScore)
    {
        this.embeddingModel = embeddingModel;
        this.jdbcTemplate = jdbcTemplate;
        this.minScore = minScore;
        this.maxChunks = maxChunks;
        this.visualMaxChunks = visualMaxChunks;
        this.visualMinScore = visualMinScore;
    }

    //Konuşmadan en fazla maxChunks, görüntüden en fazla visualMaxChunks parça (eşiği geçenler).
    //Konuşmadan hiç parça çıkmazsa (sessiz film ya da soru görüntüyle ilgili) görüntüye de maxChunks kadar yer verilir.
    //Soru bir kez vektöre çevrilir, iki arama aynı vektörle yapılır
    public List<QuestionResponseDto.Source> findRelevant(Long videoId, String question)
    {
        String vector = literal(embedQuestion(question));
        List<QuestionResponseDto.Source> speech = nearest(videoId, vector, TranscriptIndexer.SPEECH, maxChunks).stream()
                .filter(s -> s.score() >= minScore).toList();
        if(visualMaxChunks <= 0)
            return speech;
        int visualLimit = speech.isEmpty() ? Math.max(maxChunks, visualMaxChunks) : visualMaxChunks;
        List<QuestionResponseDto.Source> visual = nearest(videoId, vector, TranscriptIndexer.VISUAL, visualLimit).stream()
                .filter(s -> s.score() >= visualMinScore).toList();
        return java.util.stream.Stream.concat(speech.stream(), visual.stream()).toList();
    }

    //Eşik uygulanmadan en yakın konuşma parçaları (değerlendirme, alakasız soruların puanını da görmek için kullanır)
    public List<QuestionResponseDto.Source> findNearest(Long videoId, String question)
    {
        return nearest(videoId, literal(embedQuestion(question)), TranscriptIndexer.SPEECH, maxChunks);
    }

    //Eşiksiz en yakın görüntü parçaları (değerlendirme)
    public List<QuestionResponseDto.Source> findNearestVisual(Long videoId, String question)
    {
        return nearest(videoId, literal(embedQuestion(question)), TranscriptIndexer.VISUAL, Math.max(maxChunks, visualMaxChunks));
    }

    //pgvector'ın metin biçimi: "[0.1,0.2,...]"
    private static String literal(float[] vector)
    {
        return Arrays.toString(vector).replace(" ", "");
    }

    //benzerlik = 1 - kosinüs uzaklığı (1 = aynı yön, 0 = alakasız). Eski konuşma parçalarında source yok: speech sayılır
    private List<QuestionResponseDto.Source> nearest(Long videoId, String vector, String source, int limit)
    {
        String kind = TranscriptIndexer.VISUAL.equals(source) ? QuestionResponseDto.VISUAL : QuestionResponseDto.SPEECH;
        return jdbcTemplate.query("""
                SELECT content,
                       (metadata->>'start')::float8 AS start_s,
                       (metadata->>'end')::float8   AS end_s,
                       1 - (embedding <=> ?::vector) AS score
                FROM vector_store
                WHERE video_id = ? AND coalesce(metadata->>'source', 'speech') = ?
                ORDER BY embedding <=> ?::vector
                LIMIT ?
                """,
                (rs, i) -> new QuestionResponseDto.Source(rs.getDouble("start_s"), rs.getDouble("end_s"),
                        rs.getString("content"), Math.round(rs.getDouble("score") * 1000) / 1000.0, kind),
                vector, videoId, source, vector, limit);
    }

    public double minScore()
    {
        return minScore;
    }

    //Zamana göre seçim (vektör araması yok): videonun başı, sonu ya da belli bir anı.
    //Konuşma ve görüntü ayrı ayrı seçilir (ikisi aynı anı farklı yönden anlatır), sonra birleştirilir
    public List<QuestionResponseDto.Source> findByTime(Long videoId, QuestionIntent intent)
    {
        List<QuestionResponseDto.Source> speech = byTime(timeline(videoId, TranscriptIndexer.SPEECH), intent);
        if(visualMaxChunks <= 0)
            return speech;
        List<QuestionResponseDto.Source> visual = byTime(timeline(videoId, TranscriptIndexer.VISUAL), intent);
        return java.util.stream.Stream.concat(speech.stream(), visual.stream()).toList();
    }

    private List<QuestionResponseDto.Source> timeline(Long videoId, String source)
    {
        String kind = TranscriptIndexer.VISUAL.equals(source) ? QuestionResponseDto.VISUAL : QuestionResponseDto.SPEECH;
        return jdbcTemplate.query("""
                SELECT content, (metadata->>'start')::float8 AS start_s, (metadata->>'end')::float8 AS end_s
                FROM vector_store
                WHERE video_id = ? AND coalesce(metadata->>'source', 'speech') = ?
                ORDER BY start_s
                """,
                (rs, i) -> new QuestionResponseDto.Source(rs.getDouble("start_s"), rs.getDouble("end_s"), rs.getString("content"), null, kind),
                videoId, source);
    }

    private static List<QuestionResponseDto.Source> byTime(List<QuestionResponseDto.Source> all, QuestionIntent intent)
    {
        if(all.isEmpty())
            return all;

        return switch(intent.type())
        {
            case BEGINNING -> all.subList(0, Math.min(2, all.size()));
            case END -> all.subList(Math.max(0, all.size() - 2), all.size());
            case AT_TIME -> around(all, intent.seconds());
            default -> List.of();
        };
    }

    //O anı kapsayan parça ve bir sonraki (örtüşme yüzünden iki parça kapsayabilir; ilkini alıp devamını ekliyoruz).
    //Video o kadar uzun değilse boş: "20. dakika" 10 dakikalık videoda yok.
    private static List<QuestionResponseDto.Source> around(List<QuestionResponseDto.Source> all, double seconds)
    {
        for(int i = 0; i < all.size(); i++)
        {
            if(all.get(i).end() >= seconds)
                return all.get(i).start() > seconds + 60 ? List.of() : all.subList(i, Math.min(i + 2, all.size()));
        }
        return List.of();
    }

    float[] embedQuestion(String question)
    {
        GoogleGenAiTextEmbeddingOptions options = GoogleGenAiTextEmbeddingOptions.builder()
                .model("gemini-embedding-001")
                .dimensions(768)
                .taskType(GoogleGenAiTextEmbeddingOptions.TaskType.RETRIEVAL_QUERY)
                .build();
        return embeddingModel.call(new EmbeddingRequest(List.of(question), options)).getResult().getOutput();
    }
}
