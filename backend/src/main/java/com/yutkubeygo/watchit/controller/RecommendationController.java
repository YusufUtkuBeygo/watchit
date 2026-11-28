package com.yutkubeygo.watchit.controller;

import com.yutkubeygo.watchit.dto.HideRequestDto;
import com.yutkubeygo.watchit.service.RecommendationFeedbackService;
import com.yutkubeygo.watchit.service.RecommendationFeedbackService.Result;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

//Video kartındaki ⋮ menüsünden "İlgilenmiyorum" ve "Kanalı önerme". Hepsi giriş ister (anyRequest().authenticated()).
//Eklendiyse 201, zaten gizliyse 200, video/kanal yoksa 404. Geri al (DELETE): 204, gizli değilse 404
@RestController
@RequestMapping("/recommendations")
public class RecommendationController {

    private final RecommendationFeedbackService service;

    public RecommendationController(RecommendationFeedbackService service)
    {
        this.service = service;
    }

    @PostMapping("/hidden-videos")
    public ResponseEntity<Void> hideVideo(@Valid @RequestBody HideRequestDto request, @AuthenticationPrincipal Long userId)
    {
        return toResponse(service.hideVideo(userId, request.id()));
    }

    @DeleteMapping("/hidden-videos")
    public ResponseEntity<Void> unhideVideo(@RequestParam Long videoId, @AuthenticationPrincipal Long userId)
    {
        return service.unhideVideo(userId, videoId) ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }

    @PostMapping("/hidden-channels")
    public ResponseEntity<Void> hideChannel(@Valid @RequestBody HideRequestDto request, @AuthenticationPrincipal Long userId)
    {
        return toResponse(service.hideChannel(userId, request.id()));
    }

    @DeleteMapping("/hidden-channels")
    public ResponseEntity<Void> unhideChannel(@RequestParam Long channelId, @AuthenticationPrincipal Long userId)
    {
        return service.unhideChannel(userId, channelId) ? ResponseEntity.noContent().build() : ResponseEntity.notFound().build();
    }

    private static ResponseEntity<Void> toResponse(Result result)
    {
        return switch(result)
        {
            case CREATED -> ResponseEntity.status(HttpStatus.CREATED).build();
            case ALREADY -> ResponseEntity.ok().build();
            case NOT_FOUND -> ResponseEntity.notFound().build();
        };
    }
}
