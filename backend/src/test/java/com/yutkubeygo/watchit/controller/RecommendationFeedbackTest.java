package com.yutkubeygo.watchit.controller;

import com.jayway.jsonpath.JsonPath;
import com.yutkubeygo.watchit.entity.User;
import com.yutkubeygo.watchit.repository.CategoryRepository;
import com.yutkubeygo.watchit.repository.UserRepository;
import com.yutkubeygo.watchit.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

//"İlgilenmiyorum" ve "Kanalı önerme": gizlenen video/kanal yalnız o kişinin "Senin için" listesinden çıkar,
//başkasınınkini etkilemez, geri alınınca döner. Gerçek PostgreSQL; @Transactional: her şey geri alınır
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class RecommendationFeedbackTest {

    private static final String FILE = "http://localhost:9000/watchit-images/uzun-videolar/tears_of_steel.mp4";

    @Autowired private MockMvc mvc;
    @Autowired private JwtService jwtService;
    @Autowired private UserRepository userRepository;
    @Autowired private CategoryRepository categoryRepository;

    private String token(String name)
    {
        User u = new User();
        u.setUsername(name);
        u.setEmail(name + "@test.local");
        u.setPassword("x");
        u.setEmailVerified(true);
        return "Bearer " + jwtService.generateToken(userRepository.saveAndFlush(u));
    }

    private long create(String url, String token, String body) throws Exception
    {
        String json = mvc.perform(post(url).header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.parse(json).read("$.id")).longValue();
    }

    //"Senin için" listesindeki video id'leri (en fazla 50; testte yeni kategoriye göre süzülmez, hepsine bakılır)
    private List<Integer> forYou(String token) throws Exception
    {
        List<Integer> ids = new java.util.ArrayList<>();
        for(int page = 0; ; page++)
        {
            String json = mvc.perform(get("/videos?sort=foryou&size=50&page=" + page).header("Authorization", token))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            ids.addAll(JsonPath.parse(json).read("$.items[*].id"));
            if(!(Boolean) JsonPath.parse(json).read("$.hasNext"))
                return ids;
        }
    }

    private void send(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, String token, String body,
                      org.springframework.test.web.servlet.ResultMatcher expected) throws Exception
    {
        req.header("Authorization", token);
        if(body != null)
            req.contentType(MediaType.APPLICATION_JSON).content(body);
        mvc.perform(req).andExpect(expected);
    }

    @Test
    void hiddenVideoAndChannelLeaveOnlyMyFeed() throws Exception
    {
        String owner = token("oneri_sahip");
        String me = token("oneri_ben");
        String other = token("oneri_diger");
        long categoryId = categoryRepository.findAll().getFirst().getId();
        long channel = create("/channels", owner, "{\"channelName\":\"Öneri kanalı\",\"handle\":\"oneri_kanal\"}");
        String video = "{\"title\":\"%s\",\"videoUrl\":\"" + FILE + "\",\"durationInSeconds\":60,\"categoryId\":" + categoryId + "}";
        int v1 = (int) create("/videos", owner, video.formatted("bir"));
        int v2 = (int) create("/videos", owner, video.formatted("iki"));

        assertThat(forYou(me)).contains(v1, v2);

        //İlgilenmiyorum: yalnız o video, yalnız bende
        send(post("/recommendations/hidden-videos"), me, "{\"id\":" + v1 + "}", status().isCreated());
        send(post("/recommendations/hidden-videos"), me, "{\"id\":" + v1 + "}", status().isOk());
        assertThat(forYou(me)).doesNotContain(v1).contains(v2);
        assertThat(forYou(other)).contains(v1, v2);
        //Video linki ve kanal sayfası eskisi gibi çalışır
        send(get("/videos/" + v1), me, null, status().isOk());

        //Kanalı önerme: kanalın bütün videoları
        send(post("/recommendations/hidden-channels"), me, "{\"id\":" + channel + "}", status().isCreated());
        assertThat(forYou(me)).doesNotContain(v1, v2);
        assertThat(forYou(other)).contains(v1, v2);

        //Geri al
        send(delete("/recommendations/hidden-channels?channelId=" + channel), me, null, status().isNoContent());
        send(delete("/recommendations/hidden-videos?videoId=" + v1), me, null, status().isNoContent());
        send(delete("/recommendations/hidden-videos?videoId=" + v1), me, null, status().isNotFound());
        assertThat(forYou(me)).contains(v1, v2);

        //Olmayan kayıt 404, boş gövde 400, girişsiz 401
        send(post("/recommendations/hidden-videos"), me, "{\"id\":99999999}", status().isNotFound());
        send(post("/recommendations/hidden-channels"), me, "{\"id\":99999999}", status().isNotFound());
        send(post("/recommendations/hidden-videos"), me, "{}", status().isBadRequest());
        mvc.perform(post("/recommendations/hidden-videos").contentType(MediaType.APPLICATION_JSON).content("{\"id\":" + v1 + "}"))
                .andExpect(status().isUnauthorized());
    }
}
