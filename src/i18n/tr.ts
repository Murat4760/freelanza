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

  // --- shared (conversations, chat, profile, review) ---

};

export default tr;
