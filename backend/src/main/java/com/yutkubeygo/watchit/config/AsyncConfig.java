package com.yutkubeygo.watchit.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.Executor;

//Arka plan işleri (@Async). Transkript işi uzun sürer (dakikalar); istek beklemesin diye ayrı bir iş parçacığında çalışır.
@Configuration
@EnableAsync
public class AsyncConfig {

    //Transkriptler sırayla, birer birer işlenir (Whisper işlemciyi zaten tam kullanıyor); sıradakiler kuyrukta bekler
    @Bean(name = "transcriptExecutor")
    public Executor transcriptExecutor()
    {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(500);
        executor.setThreadNamePrefix("transkript-");
        executor.initialize();
        return executor;
    }

    //Görsel transkript (sahne kareleri + Gemini) birer birer, transkriptten ayrı kuyruk: Gemini'nin dakikalık
    //sınırı yüzünden istekler arasında beklenir, bu bekleme konuşma transkriptlerini durdurmasın
    @Bean(name = "visualExecutor")
    public Executor visualExecutor()
    {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(500);
        executor.setThreadNamePrefix("gorsel-");
        executor.initialize();
        return executor;
    }

    //Video dönüştürme de birer birer (ffmpeg işlemciyi tam kullanır); transkriptten ayrı kuyruk
    @Bean(name = "videoProcessingExecutor")
    public Executor videoProcessingExecutor()
    {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(500);
        executor.setThreadNamePrefix("donusturme-");
        executor.initialize();
        return executor;
    }

    //Mailler ayrı kuyrukta: video dönüştürme ya da transkript beklerken kayıt kodu gecikmesin
    @Bean(name = "mailExecutor")
    public Executor mailExecutor()
    {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(1000);
        executor.setThreadNamePrefix("mail-");
        executor.initialize();
        return executor;
    }

    //Depo temizliği (silinen kayıtların MinIO dosyaları): tek iş parçacığı yeter, acelesi yok
    @Bean(name = "storageExecutor")
    public Executor storageExecutor()
    {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(1000);
        executor.setThreadNamePrefix("depo-temizlik-");
        executor.initialize();
        return executor;
    }
}
