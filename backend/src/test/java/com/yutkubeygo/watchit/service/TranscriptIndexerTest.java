package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.entity.TranscriptSegment;
import com.yutkubeygo.watchit.entity.VisualSegment;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

//TranscriptIndexer: önce yeni parçaları videoId/start/end/source bilgisiyle yazar, sonra videonun aynı türdeki
//eski parçalarını siler (konuşma ya da görüntü; öbür tür kalır). Yazma başarısızsa eskilere dokunulmaz. Gerçek Gemini yerine sahte VectorStore kullanılır.
@ExtendWith(MockitoExtension.class)
class TranscriptIndexerTest {

    private static final String DELETE_SQL = "DELETE FROM vector_store WHERE video_id = ?";

    @Mock
    private VectorStore vectorStore;

    @Mock
    private JdbcTemplate jdbcTemplate;

    @InjectMocks
    private TranscriptIndexer indexer;

    private static TranscriptSegment seg(double start, double end, String text)
    {
        TranscriptSegment s = new TranscriptSegment();
        s.setStartSeconds(start);
        s.setEndSeconds(end);
        s.setText(text);
        return s;
    }

    @Test
    @SuppressWarnings("unchecked")
    void addsChunksWithMetadataThenDeletesOld()
    {
        int count = indexer.index(5L, List.of(seg(0, 20, "Merhaba."), seg(20, 50, "Bugün menemen yapacağız.")));

        InOrder order = inOrder(jdbcTemplate, vectorStore);
        ArgumentCaptor<List<Document>> captor = ArgumentCaptor.forClass(List.class);
        order.verify(vectorStore).add(captor.capture());
        //Yalnız konuşma parçaları silinir, yeni yazılan kalır
        order.verify(jdbcTemplate).update(contains(DELETE_SQL), eq(5L), eq(TranscriptIndexer.SPEECH),
                eq("{" + captor.getValue().getFirst().getId() + "}"));

        assertThat(count).isEqualTo(1);
        Document doc = captor.getValue().getFirst();
        assertThat(doc.getText()).isEqualTo("Merhaba. Bugün menemen yapacağız.");
        assertThat(doc.getMetadata()).containsEntry("videoId", 5L).containsEntry("start", 0.0).containsEntry("end", 50.0)
                .containsEntry("source", TranscriptIndexer.SPEECH);
    }

    //Gemini kotası dolmuşsa (429) yeni parçalar yazılamaz: eskiler silinmez, video aramada kalır
    @Test
    void embeddingFailureKeepsOldChunks()
    {
        doThrow(new RuntimeException("429")).when(vectorStore).add(anyList());

        assertThatThrownBy(() -> indexer.index(5L, List.of(seg(0, 20, "Merhaba.")))).hasMessage("429");

        verifyNoInteractions(jdbcTemplate);
    }

    @Test
    void emptyTranscriptOnlyDeletes()
    {
        assertThat(indexer.index(5L, List.of())).isZero();

        verify(jdbcTemplate).update(contains(DELETE_SQL), eq(5L), eq(TranscriptIndexer.SPEECH), eq("{}"));
        verify(vectorStore, never()).add(anyList());
    }

    @Test
    @SuppressWarnings("unchecked")
    void visualChunksReplaceOnlyVisual()
    {
        VisualSegment v = new VisualSegment();
        v.setStartSeconds(0.0);
        v.setEndSeconds(20.0);
        v.setText("Bir mutfak.");

        indexer.indexVisual(5L, List.of(v));

        verify(jdbcTemplate).update(contains(DELETE_SQL), eq(5L), eq(TranscriptIndexer.VISUAL), anyString());
        verify(jdbcTemplate, never()).update(anyString(), eq(5L), eq(TranscriptIndexer.SPEECH), anyString());
        ArgumentCaptor<List<Document>> captor = ArgumentCaptor.forClass(List.class);
        verify(vectorStore).add(captor.capture());
        assertThat(captor.getValue().getFirst().getMetadata()).containsEntry("source", TranscriptIndexer.VISUAL);
    }
}
