// Turkish — the app's primary language. Flat key → string; `{name}` placeholders
// are filled by t(key, { name }). Keys are grouped by the area that owns them.
// Write natural Turkish (informal "sen"), not a literal translation of en.ts.
const tr = {
  // --- common ---
  'common.cancel': 'Vazgeç',
  'common.save': 'Kaydet',
  'common.retry': 'Tekrar dene',
  'common.continue': 'Devam et',
  'common.genericError': 'Bir şeyler ters gitti. Tekrar dener misin?',

  // --- auth / shell (auth, role, nav, validation, category, components) ---
  'auth.tagline': 'Mahalleden iş, mahalleden yetenek.',
  'auth.emailLabel': 'E-posta',
  'auth.emailPlaceholder': 'sen@ornek.com',
  'auth.notSignedIn': 'Giriş yapmamışsın.',
  'role.welcome': "Nar'a hoş geldin",
  'role.subtitle': 'Önce seni tanıyalım — beta sürecinde bunu sonradan değiştiremezsin.',
  'role.fullNameLabel': 'Ad soyad',
  'role.fullNamePlaceholder': 'Adın soyadın',
  'role.businessTitle': 'İşletme sahibiyim',
  'role.businessSubtitle': 'İlan ver, yakınındaki yetenekleri bul',
  'role.freelancerTitle': 'İş arıyorum',
  'role.freelancerSubtitle': 'İlanlara göz at, yeteneklerini göster',
  'nav.messages': 'Mesajlar',
  'nav.leaveReview': 'Değerlendirme yap',
  'nav.myGigs': 'İlanlarım',
  'nav.postGig': 'İlan ver',
  'nav.browseGigs': 'İlanlar',
  'nav.profile': 'Profil',
  'validation.emailRequired': 'E-posta adresini gir.',
  'validation.emailInvalid': 'Geçerli bir e-posta adresi gir.',
  'validation.nameRequired': 'Adını ve soyadını gir lütfen.',
  'category.webDev': 'Web geliştirme',
  'category.ugcContent': 'UGC / İçerik üretimi',
  'category.socialMedia': 'Sosyal medya yönetimi',
  'category.other': 'Diğer',
  'category.photography': 'Fotoğraf çekimi',
  'category.menuDesign': 'Menü tasarımı',
  'category.videoReels': 'Video & Reels',
  'components.categoryPlaceholder': 'Kategori seç',

  // --- gigs (myGigs, gigDetail, postGig, feed) ---
  'myGigs.statusOpen': 'Açık',
  'myGigs.statusClosed': 'Kapalı',
  'myGigs.interestCount.one': '{count} kişi ilgileniyor',
  'myGigs.interestCount.other': '{count} kişi ilgileniyor',
  'myGigs.emptyTitle': 'Henüz ilanın yok',
  'myGigs.emptyMessage': "İlk ilanını ver, çevrendeki freelancer'lar seni bulsun.",
  'myGigs.postGig': 'İş ilanı ver',
  'gigDetail.freelancerFallback': 'Freelancer',
  'gigDetail.interestedOn': '{date} tarihinde ilgilendi',
  'gigDetail.closeConfirmTitle': 'Bu ilanı kapatalım mı?',
  'gigDetail.closeConfirmMessage':
    "Freelancer'lar artık bu ilanı akışlarında görmeyecek. Kapattıktan sonra uygulamadan tekrar açamazsın.",
  'gigDetail.closeConfirmAction': 'İlanı kapat',
  'gigDetail.notFound': 'Bu ilanı bulamadık.',
  'gigDetail.statusOpen': 'Açık',
  'gigDetail.statusClosed': 'Kapalı',
  'gigDetail.budgetLabel': 'Tahmini bütçe (ödeme değil)',
  'gigDetail.postedOn': '{date} tarihinde yayınlandı',
  'gigDetail.interestedHeader': 'İlgilenenler ({count})',
  'gigDetail.noInterest': 'Henüz ilgilenen yok. Biraz sonra tekrar bak.',
  'gigDetail.closeButton': 'Bu ilanı kapat',
  'gigDetail.closedNote': "Bu ilan kapandı, artık freelancer'lara görünmüyor.",
  'postGig.titleLabel': 'Başlık',
  'postGig.titlePlaceholder': 'Örn. Kafemiz için Instagram Reels videoları',
  'postGig.titleRequired': 'Başlık boş kalmasın.',
  'postGig.titleTooLong': 'Başlık en fazla {max} karakter olabilir.',
  'postGig.descriptionLabel': 'Açıklama',
  'postGig.descriptionPlaceholder': 'Ne yapılması gerekiyor? İş bitince sonuç nasıl olmalı?',
  'postGig.descriptionRequired': 'Açıklama boş kalmasın.',
  'postGig.descriptionTooLong': 'Açıklama en fazla {max} karakter olabilir.',
  'postGig.categoryLabel': 'Kategori',
  'postGig.categoryRequired': 'Bir kategori seç.',
  'postGig.budgetLabel': 'Tahmini bütçe (isteğe bağlı, ödeme değil)',
  'postGig.budgetPlaceholder': 'Örn. 2000-3000 ₺ civarı',
  'postGig.submit': 'İlanı yayınla',
  'feed.meta': '{category} · {business}',
  'feed.businessFallback': 'İşletme',
  'feed.budget': 'Tahmini bütçe: {budget}',
  'feed.postedOn': '{date} tarihinde yayınlandı',
  'feed.interested': 'İlgileniyorum',
  'feed.interestedDone': 'İlgini bildirdin ✓',
  'feed.emptyTitle': 'Şu an açık ilan yok',
  'feed.emptyMessage': 'Yenilemek için aşağı çek ya da sonra tekrar bak.',

  // --- shared (conversations, chat, profile, review) ---
  'conversations.noMessagesPreview': 'Henüz mesaj yok, bir merhaba de.',
  'conversations.unknownName': 'Bilinmeyen kullanıcı',
  'conversations.emptyTitle': 'Henüz sohbet yok',
  'conversations.emptyBusiness': 'Bir freelancer ilanınla ilgilendiğinde ona buradan yazabilirsin.',
  'conversations.emptyFreelancer':
    'İşletmeyle konuşmaya başlamak için bir ilandaki "İlgileniyorum" butonuna dokun.',
  'chat.confirmFailedTitle': 'Onaylanamadı',
  'chat.completedReviewed': 'İş tamamlandı. {name} için değerlendirmeni yaptın.',
  'chat.completedBoth': 'İki taraf da işin bittiğini onayladı.',
  'chat.reviewButton': 'Değerlendir',
  'chat.waitingForOther': 'İşin bittiğini onayladın. {name} onaylayınca tamamdır.',
  'chat.isJobDone': 'İş bitti mi?',
  'chat.markComplete': 'İş tamamlandı',
  'chat.emptyThread': 'Henüz mesaj yok. {name} ile sohbete bir merhabayla başla.',
  'chat.messageLabel': 'Mesaj',
  'chat.messagePlaceholder': 'Mesaj yaz...',
  'chat.confirmTitle': 'İş tamamlandı olarak işaretlensin mi?',
  'chat.confirmBody':
    'Yalnızca iş gerçekten bittiyse onayla. İki taraf da onaylayınca değerlendirme bırakabilirsin.',
  'chat.confirm': 'Onayla',
  'profile.someone': 'Bir kullanıcı',
  'profile.roleBusiness': 'İşletme sahibi',
  'profile.roleFreelancer': 'Freelancer',
  'profile.ratingSummary.one': '{rating} ({count} değerlendirme)',
  'profile.ratingSummary.other': '{rating} ({count} değerlendirme)',
  'profile.noReviews': 'Henüz değerlendirme yok',
  'profile.logOut': 'Çıkış yap',
  'profile.reviewsReceived': 'Aldığın değerlendirmeler',
  'profile.emptyMessage':
    'İki taraf da bir işin bittiğini onayladığında değerlendirmeler burada görünür.',
  'review.title': '{name} ile çalışmak nasıldı?',
  'review.subtitle':
    'Bu değerlendirme güvene dayalı. İki taraf da işin bittiğini onayladı ama bu, ödeme ya da emanet sistemiyle doğrulanmıyor.',
  'review.commentLabel': 'Yorum (isteğe bağlı)',
  'review.commentPlaceholder': 'Birkaç kelimeyle anlat...',
  'review.submit': 'Değerlendirmeyi gönder',

  // --- auth flow: profile retry + email code sign-in (T05, T06) ---
  'profileLoad.title': 'Profilini yükleyemedik',
  'auth.emailStepTitle': 'Giriş yap ya da hesap aç',
  'auth.emailStepHint': 'E-postana 6 haneli bir kod göndereceğiz, şifreye gerek yok.',
  'auth.sendCode': 'Kod gönder',
  'auth.codeStepTitle': 'Kodu gir',
  'auth.codeSentTo': '{email} adresine 6 haneli bir kod gönderdik. Göremiyorsan spam klasörüne de bak.',
  'auth.codeLabel': '6 haneli kod',
  'auth.verifyCode': 'Doğrula',
  'auth.resendCode': 'Kodu tekrar gönder',
  'auth.resendIn': '{seconds} sn sonra yeni kod isteyebilirsin',
  'auth.codeResent': 'Yeni bir kod gönderdik.',
  'auth.changeEmail': 'E-postanı değiştir',
  'auth.codeInvalid': 'Kod yanlış ya da süresi dolmuş. Tekrar dene ya da yeni kod iste.',
  'auth.codeRateLimited': 'Çok sık kod istedin. Biraz bekleyip tekrar dene.',

  // --- profile fields + edit profile (T08) ---
  'district.other': 'Diğer',
  'district.placeholder': 'İlçe seç',
  'profileFields.fullNameLabel': 'Ad soyad',
  'profileFields.districtLabel': 'İlçe',
  'profileFields.districtRequired': 'Hangi ilçede olduğunu seç.',
  'profileFields.nameTooLong': 'Adın en fazla {max} karakter olabilir.',
  'profileFields.bioTooLong': 'Hakkında kısmı en fazla {max} karakter olabilir.',
  'profileFields.instagramTooLong': 'Instagram kullanıcı adı en fazla {max} karakter olabilir.',
  'profileFields.instagramInvalid':
    'Sadece İngilizce harf, rakam, nokta (.) ve alt çizgi (_) kullanabilirsin.',
  'profileFields.skillsTooMany': 'En fazla {max} yetenek ekleyebilirsin.',
  'profileFields.skillTooLong': 'Her yetenek en fazla {max} karakter olabilir.',
  'profileFields.instagramHandle': '@{handle}',
  'editProfile.title': 'Profili düzenle',
  'editProfile.bioLabel': 'Hakkında',
  'editProfile.bioLabelWithCount': 'Hakkında ({count}/{max})',
  'editProfile.bioPlaceholder': 'Ne iş yapıyorsun, nelerde iyisin? Birkaç cümleyle anlat.',
  'editProfile.instagramLabel': 'Instagram (isteğe bağlı)',
  'editProfile.instagramPlaceholder': 'kullanici_adin',
  'editProfile.skillsLabel': 'Yetenekler (virgülle ayır)',
  'editProfile.skillsPlaceholder': 'Örn. ürün fotoğrafı, Reels, menü tasarımı',

  // --- errors (T15) ---
  'errors.duplicate': 'Bunu zaten yapmışsın.',
  'errors.invalidValue': 'Girdiğin bilgilerden biri geçerli değil. Kontrol edip tekrar dene.',
  'errors.notAllowed': 'Bunu yapmaya yetkin yok.',
  'errors.network': 'İnternet bağlantın yok gibi. Bağlantını kontrol edip tekrar dene.',
  'errors.rateLimited': 'Çok fazla deneme yaptın. Biraz bekleyip tekrar dene.',

  // --- motion + toast (T16a) ---
  'toast.dismiss': 'Bildirimi kapat',
  'toast.errorLabel': 'Hata: {message}',

  // --- push notifications (T14) ---
  // Only the on-device texts; the push texts themselves are built in Turkish
  // by supabase/functions/notify.
  'push.channelName': 'Bildirimler',
  'push.askTitle': 'Bildirimleri açalım mı?',
  'push.askBody': 'Yeni bir başvuru ya da mesaj geldiğinde hemen haber verelim.',
  'push.askLater': 'Şimdi değil',
  'push.askAllow': 'Bildirimleri aç',

  // --- public profile + ratings (T09) ---
  'rating.inline': '{rating} · {count}',
  'rating.a11y.one': '5 üzerinden {rating} puan, {count} değerlendirme',
  'rating.a11y.other': '5 üzerinden {rating} puan, {count} değerlendirme',
  'publicProfile.title': 'Profil',
  'publicProfile.openHint': 'Profilini açar',
  'publicProfile.reviews': 'Değerlendirmeler',
  'publicProfile.noReviewsMessage': 'Birlikte iş bitirdiği kişiler değerlendirmelerini burada bırakır.',
  'publicProfile.sendMessage': 'Mesaj gönder',
  'publicProfile.noConversation':
    'Bu kişiyle bir sohbet bulamadık. Mesajlar sekmesini yenileyip tekrar dene.',
  'publicProfile.instagramA11y': "Instagram'da aç: @{handle}",
  'publicProfile.instagramFailed': "Instagram'ı açamadık. Biraz sonra tekrar dene.",
  'publicProfile.loadFailedTitle': 'Profil yüklenemedi',
  'publicProfile.notFoundTitle': 'Profil bulunamadı',
  'publicProfile.notFoundMessage': 'Bu kullanıcıya artık ulaşılamıyor.',
  'publicProfile.deletedTitle': 'Bu hesap silinmiş',
  'publicProfile.deletedMessage': 'Bu kullanıcı hesabını sildi, profili artık görünmüyor.',

  // --- report + block (T12) ---

  // --- account deletion (T13) ---

  // --- gig fields, templates, filters (T10) ---
  'gigFields.price': '{amount} ₺',
  'gigFields.onsite': 'Yerinde',
  'gigFields.remote': 'Uzaktan',
  'gigTemplate.menuPhoto.title': 'Menü fotoğraf çekimi (20–25 ürün)',
  'gigTemplate.menuPhoto.description':
    "Menümüzdeki 20–25 ürünün fotoğrafını işletmemizde çekecek birini arıyoruz. Fotoğrafları menüde, Google'da ve Instagram'da kullanacağız. Düzenlenmiş fotoğrafları çekimden sonraki birkaç gün içinde teslim etmen yeterli.",
  'gigTemplate.reels.title': '4 Reels paketi',
  'gigTemplate.reels.description':
    'Instagram için 4 kısa Reels videosu istiyoruz: mekanın havası, öne çıkan ürünlerimiz ve hazırlık anları. Çekim bizim mekanda; kurgu, müzik ve kapak görseli senden. Her video 15–30 saniye olsun.',
  'gigTemplate.qrMenu.title': 'QR menü tasarımı',
  'gigTemplate.qrMenu.description':
    'Masalardaki QR koddan açılan, telefonda rahat okunan bir dijital menü istiyoruz. Ürünler ve fiyatlar bizden; tasarım, QR kod ve masaya koyacağımız kartın baskı dosyası senden.',
  'gigTemplate.googleProfile.title': 'Google İşletme profili kurulumu',
  'gigTemplate.googleProfile.description':
    "Google Haritalar'da düzgün görünmek istiyoruz. İşletme profilimizi kurup düzenlemeni bekliyoruz: çalışma saatleri, kategori, fotoğraflar, menü bağlantısı ve doğrulama adımları.",
  'postGig.templatesLabel': 'Hazır şablonla başla',
  'postGig.templatesHint': 'Dokununca alanlar dolar, hepsini istediğin gibi değiştirebilirsin.',
  'postGig.templateSuggested': 'Önerilen fiyat: {price}',
  'postGig.districtLabel': 'İlçe',
  'postGig.districtRequired': 'İşin hangi ilçede olduğunu seç.',
  'postGig.workplaceLabel': 'İş nerede yapılacak?',
  'postGig.onsiteHint': 'Freelancer işletmene gelir.',
  'postGig.remoteHint': 'Freelancer işi kendi yerinden yapar, gelmesi gerekmez.',
  'postGig.priceLabel': 'Fiyat (₺, isteğe bağlı)',
  'postGig.priceLabelSuggested': 'Fiyat (₺) · önerilen fiyat {price}',
  'postGig.pricePlaceholder': 'Örn. 3500',
  'postGig.priceTooHigh': 'Fiyat en fazla {max} olabilir.',
  'feed.filterAllCategories': 'Tümü',
  'feed.filterAllDistricts': 'Tüm ilçeler',
  'feed.filterCategoryLabel': 'Kategori filtresi',
  'feed.filterDistrictLabel': 'İlçe filtresi',
  'feed.ownDistrictLabel': '{district}, senin ilçen',
  'feed.emptyFilteredTitle': 'Bu filtrelere uyan ilan yok',
  'feed.emptyFilteredMessage': 'Başka bir kategori ya da ilçe seçmeyi dene.',
  'feed.clearFilters': 'Filtreleri temizle',

  // --- my applications (T11) ---
  'browse.tabOpen': 'Açık ilanlar',
  'browse.tabApplications': 'Başvurularım',
  'myApplications.appliedOn': '{date} tarihinde başvurdun',
  'myApplications.statusOpen': 'Açık',
  'myApplications.statusClosed': 'Kapandı',
  'myApplications.emptyTitle': 'Henüz başvurun yok',
  'myApplications.emptyMessage':
    'Bir ilanda "İlgileniyorum"a dokunduğunda burada görünür. İlan kapansa da listende kalır.',

  // --- chat reliability (T15b) ---
  'chat.send': 'Gönder',

  // --- star input + role doors (T23, T25) ---
  'starInput.label': 'Puanın',
  'starInput.value': '{max} üzerinden {count} yıldız',
  'starInput.valueNone': 'Henüz puan vermedin',

};

export default tr;
