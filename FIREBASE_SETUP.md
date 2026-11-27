# Firebase Bulut Depolama Kurulum Rehberi (Pembe Zikirmatik)

Pembe Zikirmatik, tüm zikir sayılarınızı, özel zikirlerinizi, günlük geçmişinizi, favori ayet/hadislerinizi ve namaz takibinizi varsayılan olarak cihazınızda (`AsyncStorage`) güvenle saklar. İsterseniz kendi **Firebase Cloud Firestore** projenizi bağlayarak telefonunuz ile web arasında otomatik bulut senkronizasyonu aktif edebilirsiniz.

---

## 1. Firebase Projesi Oluşturma

1. [Firebase Console](https://console.firebase.google.com/) adresine gidin ve **Add project (Proje ekle)** butonuna tıklayın.
2. Projenize bir ad verin (ör. `pembe-zikirmatik`) ve projeyi oluşturun.
3. Sol menüden **Build → Firestore Database** bölümüne girin ve **Create database** butonuna basın.
4. Konum seçip (ör. `eur3` veya `europe-west3`) veritabanını oluşturun.

## 2. Web Uygulaması Bilgilerini Alma (`firebaseConfig`)

1. Firebase Console sol üstte **Project Settings (Proje Ayarları)** dişli simgesine tıklayın.
2. **Your apps** bölümünden **Web (`</>`)** simgesine tıklayıp bir uygulama adı girin ve kaydedin.
3. Ekranda gösterilen `firebaseConfig` nesnesini kopyalayın:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "proje-adiniz.firebaseapp.com",
  projectId: "proje-adiniz",
  storageBucket: "proje-adiniz.firebasestorage.app",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};
```

## 3. Firestore Güvenlik Kuralları

Uygulama verileri Firestore'da `zikirmatik_users/{senkronizasyonKodu}` belgesi altında saklanır.

- **Önerilen (Anonim Kimlik Doğrulama ile):**
  1. Firebase Console'da **Build → Authentication → Sign-in method** ekranından **Anonymous** seçeneğini etkinleştirin.
  2. Firestore **Rules** sekmesine şu kuralı ekleyin:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /zikirmatik_users/{syncId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

- **Hızlı Test Modu (Anonim Auth kapalıysa):**

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /zikirmatik_users/{syncId} {
      allow read, write: if true;
    }
  }
}
```

## 4. Uygulamaya Bağlama (2 Kolay Yöntem)

### Yöntem A — Uygulama İçinden (En Kolay)
1. Uygulamada **Profil** sekmesini açın.
2. **Firebase Bulut Depolama** kartında **Firebase Bağla / Ayarla** butonuna dokunun.
3. **Hızlı Yapıştır** alanına Firebase Console'dan kopyaladığınız `firebaseConfig` bloğunu (JSON veya JS nesnesi olarak) doğrudan yapıştırıp kaydedin.
4. Aynı verileri başka bir cihazda görmek için iki cihazda da aynı **Senkronizasyon Kodu**nu (`zikir-xxxxxxxx`) kullanın.

### Yöntem B — `.env` Dosyası ile
1. `Zikirmatik/.env.example` dosyasını `Zikirmatik/.env` olarak kopyalayın.
2. `EXPO_PUBLIC_FIREBASE_*` değişkenlerini kendi proje değerlerinizle doldurun.
3. Expo sunucusunu yeniden başlatın (`npx expo start -c`).

---

## Notlar
- Bulut senkronizasyonu tamamen **çevrimdışı dostudur**: internet olmadığında yerel kayıt kesintisiz çalışır, bağlantı geldiğinde veriler akıllı birleştirme (`mergeZikirStates`) ile kayıp yaşanmadan eşitlenir.
- Özel zikirler, toplam zikir sayıları, tamamlanan turlar, favoriler ve günlük geçmiş her iki cihazdan kayıpsız olarak birleştirilir.
