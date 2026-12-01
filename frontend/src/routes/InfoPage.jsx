import { Link } from 'react-router-dom';
import './InfoPages.css';

//Sol menünün altındaki bağlantıların sayfaları. Metinler bu projeye özel ve sade; hukuki metin değil (test ve deneyim projesi)
const PAGES = {
  about: {
    title: 'WatchIt hakkında',
    sections: [
      ['Ne bu?', 'WatchIt, video yükleyip izleyebileceğin, yorum yazıp abone olabileceğin bir video platformu. Test ve deneyim amaçlı bir öğrenci projesidir, ticari bir hizmet değildir.'],
      ['Nasıl çalışır?', 'Yüklenen video arka planda her tarayıcıda oynayacak biçime çevrilir, sonra 240p-720p arası kalitelere ayrılır (HLS); oynatıcı bağlantına göre kaliteyi seçer. Videodaki konuşmalar yazıya çevrilir, böylece altyazı çıkar ve “Videoya sor” ile videoya soru sorabilirsin.'],
      ['Kullanılan teknolojiler', 'Java 21 ve Spring Boot, PostgreSQL (pgvector), MinIO, React. Konuşmayı yazıya Whisper, soruları Gemini çevirir.'],
    ],
  },
  terms: {
    title: 'Kullanım şartları',
    sections: [
      ['Yüklediğin içerik', 'Yalnız hakkına sahip olduğun ya da paylaşma izni olan videoları yükle. Başkasının telifli içeriği kaldırılabilir.'],
      ['Davranış', 'Yorumlarda hakaret, taciz ve spam yasak. Bu kurallara uymayan hesaplar kapatılabilir.'],
      ['Hesap', 'Hesabının güvenliğinden sen sorumlusun; şifreni kimseyle paylaşma. Hesabını istediğin zaman Hesabım sayfasından silebilirsin.'],
    ],
  },
  privacy: {
    title: 'Gizlilik',
    sections: [
      ['Ne saklıyoruz?', 'Kullanıcı adın, e-postan, şifrenin özeti (şifrenin kendisi değil), yüklediğin videolar, yorumların, beğenilerin, aboneliklerin, oynatma listelerin ve izleme geçmişin.'],
      ['Kim görür?', 'İzleme geçmişin, beğenilerin, aboneliklerin ve gizli listelerin yalnız sana görünür. E-postan başka kullanıcılara gösterilmez.'],
      ['Bu tarayıcıda tutulanlar', 'Giriş anahtarın, tema seçimin, oynatıcı tercihlerin ve İndirilenler listen bu tarayıcıda durur. Ayarlar sayfasından temizleyebilirsin.'],
      ['Silme', 'Hesabını silince her şeyin silinir; yalnız gönderdiğin geri bildirimler isimsiz olarak kalır.'],
    ],
    link: { to: '/kvkk', label: 'Kişisel veriler' },
  },
  //Kısa bilgilendirme (karar 1 Aralık 2026): site yalnız tanıdıklara gösterilen bir öğrenci projesi.
  //Herkese açık bir hizmete dönerse ayrıntılı KVKK metni yazılmalı (28 Kasım taslağı git geçmişinde)
  kvkk: {
    title: 'Kişisel veriler (KVKK)',
    note: 'WatchIt test ve deneyim amaçlı bir öğrenci projesidir.',
    sections: [
      ['Ne saklıyoruz?', 'Kullanıcı adın, e-postan, şifrenin geri çevrilemez özeti ve sitede yaptıkların: videoların, yorumların, beğenilerin, aboneliklerin, listelerin, kliplerin, izleme geçmişin, bildirimlerin, şikayet ve geri bildirimlerin. Kötüye kullanımı sınırlamak için IP adresin kısa süre sunucu belleğinde durur; tarayıcıda oluşan hatalar 30 gün tutulur.'],
      ['Neden?', 'Yalnız siteyi çalıştırmak, korumak ve hataları düzeltmek için. Satılmaz, reklam için kullanılmaz.'],
      ['Google’a gidenler', 'Videolardan alınan kareler, konuşmalardan çıkan metin ve “Videoya sor”a yazdıkların, yapay zekâ (Gemini) için yurt dışındaki Google’a gönderilir. Ücretsiz sürüm kullanıldığı için Google bunları hizmetlerini geliştirmekte kullanabilir ve görevlileri inceleyebilir. Kişisel ya da gizli bilgi yazma, görünmesini istemediğin kişilerin olduğu video yükleme.'],
      ['Silme', 'Hesabım sayfasından hesabını sildiğinde verilerin silinir; geri bildirimlerin isimsiz kalır. Yedeklerden en geç 14 gün içinde silinir.'],
      ['Soru ve istek', 'Verilerinle ilgili bilgi, düzeltme ya da silme isteğini Geri bildirim gönder sayfasından yazabilirsin.'],
    ],
  },
};

//Hakkında / Şartlar / Gizlilik / KVKK (/about, /terms, /privacy, /kvkk)
function InfoPage({ page }) {
  const content = PAGES[page];
  return (
    <div className="page info-page">
      <h1 className="page-title">{content.title}</h1>
      {content.note && <p className="muted-text">{content.note}</p>}
      {content.sections.map(([heading, text]) => (
        <section key={heading} className="info-section">
          <h2 className="settings-heading">{heading}</h2>
          <p>{text}</p>
        </section>
      ))}
      {content.link && (
        <p><Link to={content.link.to} className="text-link">{content.link.label}</Link></p>
      )}
      <p className="muted-text">
        Sorun mu var? <Link to="/help" className="text-link">Yardım</Link> • <Link to="/feedback" className="text-link">Geri bildirim gönder</Link>
      </p>
    </div>
  );
}

export default InfoPage;
