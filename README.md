# ArenaBattle Online ⚔️

Online arena savaş oyunu! Gerçek oyuncularla savaş, 30 saniye bekleme süresi ile oyunlara katıl.

## Özellikler

- 🎮 **Online Multiplayer**: Gerçek oyuncularla savaş
- ⏱️ **30 Saniye Bekleme**: Her oyuncu 30 saniye bekler, sonra oyun başlar
- 🔄 **30 Saniye Aralıklar**: Her 30 saniyede yeni katılımcılar giriş yapabilir
- 🚫 **Tek Seferlik Katılım**: Her oyuncu sadece bir kez katılabilir
- 🎯 **Yerel Oyun**: Kendi oyuncularınızla yerel savaş
- 🎨 **Modern UI**: Neon grid tasarım ve animasyonlar

## Kurulum

1. **Bağımlılıkları yükleyin:**
   ```bash
   npm install
   ```

2. **Sunucuyu başlatın:**
   ```bash
   npm start
   ```

3. **Tarayıcıda açın:**
   ```
   http://localhost:3000
   ```

## Geliştirme

```bash
# Geliştirme modu (otomatik yeniden başlatma)
npm run dev
```

## Oyun Kuralları

### Online Oyun
- Kullanıcı adınızı girin ve "Online'a Katıl" butonuna tıklayın
- 30 saniye bekleme süresi vardır
- Her 30 saniyede yeni oyuncular katılabilir
- Her oyuncu sadece bir kez katılabilir
- Oyun başladıktan sonra yeni katılım yok

### Yerel Oyun
- Kullanıcı adlarını manuel olarak girin veya dosya yükleyin
- Demo butonu ile örnek oyuncuları yükleyin
- Hemen oyunu başlatın

## Teknik Detaylar

- **Frontend**: HTML5, CSS3, JavaScript (ES6+)
- **Backend**: Node.js, Express
- **WebSocket**: Gerçek zamanlı iletişim
- **Oyun Motoru**: Canvas tabanlı, 60 FPS
- **Ses**: Web Audio API

## Dosya Yapısı

```
├── index.html          # Ana sayfa
├── arena.html          # Oyun arenası
├── server.js           # Backend sunucu
├── package.json        # Bağımlılıklar
├── assets/
│   ├── css/
│   │   └── styles.css  # Stil dosyası
│   └── js/
│       ├── home.js     # Ana sayfa mantığı
│       ├── arena.js    # Oyun mantığı
│       └── online.js   # Online oyun mantığı
└── README.md           # Bu dosya
```

## Oyun Mekanikleri

- **Çarpışma Sistemi**: Oyuncular çarpıştığında hasar alır
- **Boost Sistemi**: Sağlık, zehir ve enerji boostları
- **Hareket**: Rastgele yön ve hız
- **Kazanma**: Son kalan oyuncu kazanır

## Lisans

MIT License - Özgürce kullanabilirsiniz!
