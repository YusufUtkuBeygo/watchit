package com.yutkubeygo.watchit.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

//Ana sayfa önerilerinden çıkarılan kanal ("Kanalı önerme") (tablo: V30__oneri_gizleme.sql)
@Getter
@Setter
@Entity
@Table(name = "hidden_channels",
        uniqueConstraints = @UniqueConstraint(name = "uk_hidden_channels_user_channel", columnNames = {"user_id", "channel_id"}))
public class HiddenChannel {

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
    @JoinColumn(name = "channel_id", nullable = false)
    private Channel channel;
}
