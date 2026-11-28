package com.yutkubeygo.watchit.repository;

import com.yutkubeygo.watchit.entity.VideoTranscript;
import org.springframework.data.jpa.repository.JpaRepository;

import com.yutkubeygo.watchit.enums.TranscriptStatus;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface VideoTranscriptRepository extends JpaRepository<VideoTranscript, Long> {

    Optional<VideoTranscript> findByVideoId(Long videoId);

    //Açılışta yarım kalmış işleri bulmak için
    List<VideoTranscript> findByStatusIn(Collection<TranscriptStatus> statuses);

    //Hazır ama özeti olmayanlar (özellik eklenmeden önce hazırlananlar ya da özeti yazılamayanlar)
    List<VideoTranscript> findByStatusAndSummaryIsNull(TranscriptStatus status);

    List<VideoTranscript> findByStatusAndChaptersDoneFalse(TranscriptStatus status);

    //Görsel transkripti bitmemiş hazır transkriptler (açılışta sıraya girer): hiç denenmemiş, yarım kalmış ya da başarısız
    @org.springframework.data.jpa.repository.Query("""
            SELECT t.video.id FROM VideoTranscript t
            WHERE t.status = com.yutkubeygo.watchit.enums.TranscriptStatus.READY
              AND (t.visualStatus IS NULL OR t.visualStatus <> com.yutkubeygo.watchit.enums.TranscriptStatus.READY)
            ORDER BY t.video.id
            """)
    List<Long> findVideoIdsWithoutVisual();

    //Görsel durumu tek UPDATE ile: transkriptin öbür alanlarını (özet, bölüm bilgisi) başka bir iş aynı anda yazıyor
    //olabilir, nesnenin tamamını kaydetmek onları eski hâliyle ezerdi (kayıp güncelleme).
    //updatedAt de değişir: cevap önbelleğinin anahtarı bu, eski cevaplar geçersiz olur
    @org.springframework.data.jpa.repository.Modifying(clearAutomatically = true)
    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Query("""
            UPDATE VideoTranscript t SET t.visualStatus = :status, t.visualError = :error, t.updatedAt = CURRENT_TIMESTAMP
            WHERE t.video.id = :videoId
            """)
    int setVisualStatus(@org.springframework.data.repository.query.Param("videoId") Long videoId,
                        @org.springframework.data.repository.query.Param("status") TranscriptStatus status,
                        @org.springframework.data.repository.query.Param("error") String error);

    //Özet yalnız boşsa yazılır (konuşmadan yazılmış özet varsa ona dokunulmaz)
    @org.springframework.data.jpa.repository.Modifying(clearAutomatically = true)
    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Query("UPDATE VideoTranscript t SET t.summary = :summary WHERE t.video.id = :videoId AND t.summary IS NULL")
    int setSummaryIfMissing(@org.springframework.data.repository.query.Param("videoId") Long videoId,
                            @org.springframework.data.repository.query.Param("summary") String summary);

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("UPDATE VideoTranscript t SET t.chaptersDone = true WHERE t.video.id = :videoId")
    int markChaptersDone(@org.springframework.data.repository.query.Param("videoId") Long videoId);
}
