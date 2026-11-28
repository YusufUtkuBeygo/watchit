package com.yutkubeygo.watchit.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

//Ana sayfa önerilerinden çıkarılan video ("İlgilenmiyorum") (tablo: V30__oneri_gizleme.sql)
@Getter
@Setter
@Entity
@Table(name = "hidden_videos",
        uniqueConstraints = @UniqueConstraint(name = "uk_hidden_videos_user_video", columnNames = {"user_id", "video_id"}))
public class HiddenVideo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(optional = false)
    @JoinColumn(name = "video_id", nullable = false)
    private Video video;
}
