package com.yutkubeygo.watchit.service;

import com.yutkubeygo.watchit.entity.Channel;
import com.yutkubeygo.watchit.entity.HiddenChannel;
import com.yutkubeygo.watchit.entity.HiddenVideo;
import com.yutkubeygo.watchit.entity.Video;
import com.yutkubeygo.watchit.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

//Ana sayfa önerisine geri bildirim: "İlgilenmiyorum" (video) ve "Kanalı önerme" (kanal).
//Gizlenenler VideoRepository.findForYou'da listeden çıkar. Kayıt yalnız kullanıcının kendisini etkiler,
//başkasının kaydına dokunma yolu yok (adres id'si değil, token + video/kanal id'siyle bulunur), bu yüzden 403 kontrolü gerekmez.
@Service
public class RecommendationFeedbackService {

    public enum Result { CREATED, ALREADY, NOT_FOUND }

    private final HiddenVideoRepository hiddenVideoRepository;
    private final HiddenChannelRepository hiddenChannelRepository;
    private final VideoRepository videoRepository;
    private final ChannelRepository channelRepository;
    private final UserRepository userRepository;

    public RecommendationFeedbackService(HiddenVideoRepository hiddenVideoRepository, HiddenChannelRepository hiddenChannelRepository,
                                         VideoRepository videoRepository, ChannelRepository channelRepository,
                                         UserRepository userRepository)
    {
        this.hiddenVideoRepository = hiddenVideoRepository;
        this.hiddenChannelRepository = hiddenChannelRepository;
        this.videoRepository = videoRepository;
        this.channelRepository = channelRepository;
        this.userRepository = userRepository;
    }

    //İki kez basılırsa hata değil (ALREADY → 200); aynı anda iki istek gelirse benzersizlik kuralı ikinciyi 409'la durdurur
    @Transactional
    public Result hideVideo(Long userId, Long videoId)
    {
        Video video = videoRepository.findById(videoId).orElse(null);
        if(video == null)
            return Result.NOT_FOUND;
        if(hiddenVideoRepository.existsByUserIdAndVideoId(userId, videoId))
            return Result.ALREADY;
        HiddenVideo hidden = new HiddenVideo();
        hidden.setUser(userRepository.getReferenceById(userId));
        hidden.setVideo(video);
        hiddenVideoRepository.save(hidden);
        return Result.CREATED;
    }

    @Transactional
    public Result hideChannel(Long userId, Long channelId)
    {
        Channel channel = channelRepository.findById(channelId).orElse(null);
        if(channel == null)
            return Result.NOT_FOUND;
        if(hiddenChannelRepository.existsByUserIdAndChannelId(userId, channelId))
            return Result.ALREADY;
        HiddenChannel hidden = new HiddenChannel();
        hidden.setUser(userRepository.getReferenceById(userId));
        hidden.setChannel(channel);
        hiddenChannelRepository.save(hidden);
        return Result.CREATED;
    }

    //"Geri al": gizli değilse false (404)
    @Transactional
    public boolean unhideVideo(Long userId, Long videoId)
    {
        return hiddenVideoRepository.findByUserIdAndVideoId(userId, videoId)
                .map(h -> { hiddenVideoRepository.delete(h); return true; })
                .orElse(false);
    }

    @Transactional
    public boolean unhideChannel(Long userId, Long channelId)
    {
        return hiddenChannelRepository.findByUserIdAndChannelId(userId, channelId)
                .map(h -> { hiddenChannelRepository.delete(h); return true; })
                .orElse(false);
    }
}
