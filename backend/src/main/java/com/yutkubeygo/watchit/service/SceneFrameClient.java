package com.yutkubeygo.watchit.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

//Medya servisinden (POST /scenes) sahne karelerini ister: görüntü belirgin değişince ve en geç 20 sn'de bir kare.
//Zip doğrudan bellekte okunur (40 kare 480p ~600 KB), diske yazılmaz.
@Component
public class SceneFrameClient {

    //Kare ve zamanı (saniye)
    public record Frame(double time, byte[] jpeg) {}

    public record Scenes(double duration, List<Frame> frames) {}

    private static final Pattern FRAME_ENTRY = Pattern.compile("(\\d{3})\\.jpg");

    private final RestClient restClient;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public SceneFrameClient(@Value("${whisper.url}") String mediaServiceUrl)
    {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(10));
        //Video baştan sona bir kez çözülür; uzun videoda birkaç dakika sürebilir
        factory.setReadTimeout(Duration.ofMinutes(15));
        this.restClient = RestClient.builder().baseUrl(mediaServiceUrl).requestFactory(factory).build();
    }

    public Scenes fetch(String videoUrl, int maxFrames)
    {
        return restClient.post()
                .uri("/scenes")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("url", videoUrl, "max_frames", maxFrames))
                .exchange((request, response) -> {
                    if(response.getStatusCode().isError())
                    {
                        String body = new String(response.getBody().readAllBytes(), StandardCharsets.UTF_8);
                        throw new IllegalStateException(MediaServiceError.message(body, response.getStatusCode().value()));
                    }
                    try(InputStream in = response.getBody())
                    {
                        return read(in);
                    }
                });
    }

    //Zip'i okur: kareler sıra numarasıyla, zamanlar times.json'dan. Beklenmeyen ad atlanır
    Scenes read(InputStream in) throws java.io.IOException
    {
        TreeMap<Integer, byte[]> images = new TreeMap<>();
        JsonNode meta = null;
        try(ZipInputStream zip = new ZipInputStream(in))
        {
            for(ZipEntry entry; (entry = zip.getNextEntry()) != null; )
            {
                Matcher m = FRAME_ENTRY.matcher(entry.getName());
                if(m.matches())
                    images.put(Integer.parseInt(m.group(1)), zip.readAllBytes());
                else if(entry.getName().equals("times.json"))
                    meta = objectMapper.readTree(zip.readAllBytes());
            }
        }
        if(meta == null)
            throw new IllegalStateException("Medya servisi zaman listesini göndermedi");
        JsonNode times = meta.path("times");
        List<Frame> frames = new ArrayList<>();
        for(Map.Entry<Integer, byte[]> e : images.entrySet())
        {
            if(e.getKey() < times.size())
                frames.add(new Frame(times.get(e.getKey()).asDouble(), e.getValue()));
        }
        return new Scenes(meta.path("duration").asDouble(0), frames);
    }
}
