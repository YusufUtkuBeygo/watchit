package com.yutkubeygo.watchit.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

//Görsel transkriptin bir satırı: bir sahne karesinin açıklaması ve kapsadığı zaman aralığı (V31).
//Konuşma cümlesinin (TranscriptSegment) görüntü karşılığı: "ne söylendi" değil "ne görünüyor"
@Getter
@Setter
@Entity
@Table(name = "visual_segments")
public class VisualSegment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne
    @JoinColumn(name = "video_id", nullable = false)
    private Video video;

    @Column(nullable = false)
    private Double startSeconds;

    @Column(nullable = false)
    private Double endSeconds;

    @Column(nullable = false, length = 2000)
    private String text;
}
