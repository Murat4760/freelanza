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

  // --- gigs (myGigs, gigDetail, postGig, feed) ---

  // --- shared (conversations, chat, profile, review) ---

};

export default tr;
