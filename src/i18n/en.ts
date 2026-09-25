import type { TranslationKey } from './index';

// English — used only when the device language isn't Turkish. Must define
// every key in tr.ts (the type below makes a missing key a compile error).
const en: Record<TranslationKey, string> = {
  // --- common ---
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.retry': 'Try again',
  'common.continue': 'Continue',
  'common.genericError': 'Something went wrong. Please try again.',

  // --- auth / shell (auth, role, nav, validation, category, components) ---

  // --- gigs (myGigs, gigDetail, postGig, feed) ---

  // --- shared (conversations, chat, profile, review) ---

};

export default en;
