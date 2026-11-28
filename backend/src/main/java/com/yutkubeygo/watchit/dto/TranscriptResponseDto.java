package com.yutkubeygo.watchit.dto;

import java.time.LocalDateTime;
import java.util.List;

//GET /videos/{id}/transcript cevabı. status: NOT_STARTED, PENDING, PROCESSING, READY, FAILED.
//Cümleler yalnız READY iken dolu.
//visualStatus: görsel transkript (sahne açıklamaları, V31): null (hiç denenmedi), PENDING, PROCESSING, READY, FAILED.
//visualCount: açıklanan sahne sayısı (konuşmasız videoda soru-cevap bunlarla çalışır)
public record TranscriptResponseDto(
        Long videoId,
        String status,
        String language,
        String errorMessage,
        LocalDateTime updatedAt,
        List<Segment> segments,
        String visualStatus,
        long visualCount) {

    public record Segment(double start, double end, String text) {}
}
