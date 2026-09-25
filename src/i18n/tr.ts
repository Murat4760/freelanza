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
  'auth.passwordLabel': 'Şifre',
  'auth.passwordPlaceholder': 'En az 6 karakter',
  'auth.logIn': 'Giriş yap',
  'auth.signUp': 'Kayıt ol',
  'auth.switchToSignUp': 'Yeni misin? Hesap oluştur',
  'auth.switchToLogIn': 'Zaten hesabın var mı? Giriş yap',
  'auth.signUpConfirmEmail': 'Hesabın oluşturuldu. E-postana gelen bağlantıyla onayla, sonra giriş yap.',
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
  'validation.passwordRequired': 'Şifreni gir.',
  'validation.passwordTooShort': 'Şifren en az {min} karakter olmalı.',
  'validation.nameRequired': 'Adını ve soyadını gir lütfen.',
  'category.webDev': 'Web geliştirme',
  'category.ugcContent': 'UGC / İçerik üretimi',
  'category.socialMedia': 'Sosyal medya yönetimi',
  'category.other': 'Diğer',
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
  'review.starLabel.one': '{count} yıldız',
  'review.starLabel.other': '{count} yıldız',
  'review.title': '{name} ile çalışmak nasıldı?',
  'review.subtitle':
    'Bu değerlendirme güvene dayalı. İki taraf da işin bittiğini onayladı ama bu, ödeme ya da emanet sistemiyle doğrulanmıyor.',
  'review.commentLabel': 'Yorum (isteğe bağlı)',
  'review.commentPlaceholder': 'Birkaç kelimeyle anlat...',
  'review.submit': 'Değerlendirmeyi gönder',

  // --- auth flow: profile retry + email code sign-in (T05, T06) ---
  'profileLoad.title': 'Profilini yükleyemedik',

  // --- profile fields + edit profile (T08) ---

  // --- errors (T15) ---
  'errors.duplicate': 'Bunu zaten yapmışsın.',
  'errors.invalidValue': 'Girdiğin bilgilerden biri geçerli değil. Kontrol edip tekrar dene.',
  'errors.notAllowed': 'Bunu yapmaya yetkin yok.',
  'errors.network': 'İnternet bağlantın yok gibi. Bağlantını kontrol edip tekrar dene.',
  'errors.rateLimited': 'Çok fazla deneme yaptın. Biraz bekleyip tekrar dene.',

  // --- motion + toast (T16a) ---

  // --- push notifications (T14) ---

};

export default tr;
