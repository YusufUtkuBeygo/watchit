package com.yutkubeygo.watchit.repository;

import com.yutkubeygo.watchit.entity.HiddenChannel;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface HiddenChannelRepository extends JpaRepository<HiddenChannel, Long> {

    boolean existsByUserIdAndChannelId(Long userId, Long channelId);

    Optional<HiddenChannel> findByUserIdAndChannelId(Long userId, Long channelId);
}
