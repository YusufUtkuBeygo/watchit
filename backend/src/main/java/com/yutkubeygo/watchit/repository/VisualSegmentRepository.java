package com.yutkubeygo.watchit.repository;

import com.yutkubeygo.watchit.entity.VisualSegment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface VisualSegmentRepository extends JpaRepository<VisualSegment, Long> {

    List<VisualSegment> findByVideoIdOrderByStartSecondsAsc(Long videoId);

    long countByVideoId(Long videoId);

    @Modifying
    void deleteByVideoId(Long videoId);
}
