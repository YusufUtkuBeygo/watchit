package com.yutkubeygo.watchit.repository;

import com.yutkubeygo.watchit.entity.HiddenVideo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface HiddenVideoRepository extends JpaRepository<HiddenVideo, Long> {

    boolean existsByUserIdAndVideoId(Long userId, Long videoId);

    Optional<HiddenVideo> findByUserIdAndVideoId(Long userId, Long videoId);
}
