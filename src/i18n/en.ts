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
  'auth.tagline': 'Local gigs, local talent.',
  'auth.emailLabel': 'Email',
  'auth.emailPlaceholder': 'you@example.com',
  'auth.passwordLabel': 'Password',
  'auth.passwordPlaceholder': 'At least 6 characters',
  'auth.logIn': 'Log In',
  'auth.signUp': 'Sign Up',
  'auth.switchToSignUp': 'New here? Create an account',
  'auth.switchToLogIn': 'Already have an account? Log in',
  'auth.signUpConfirmEmail': 'Account created. Check your email to confirm, then log in.',
  'auth.notSignedIn': 'Not signed in.',
  'role.welcome': 'Welcome to Nar',
  'role.subtitle': "Tell us who you are — you can't change this later in the beta.",
  'role.fullNameLabel': 'Full name',
  'role.fullNamePlaceholder': 'Your name',
  'role.businessTitle': "I'm a Business Owner",
  'role.businessSubtitle': 'Post gigs and find local talent',
  'role.freelancerTitle': "I'm Looking for Work",
  'role.freelancerSubtitle': 'Browse gigs and offer your skills',
  'nav.messages': 'Messages',
  'nav.leaveReview': 'Leave a Review',
  'nav.myGigs': 'My Gigs',
  'nav.postGig': 'Post a Gig',
  'nav.browseGigs': 'Browse Gigs',
  'nav.profile': 'Profile',
  'validation.emailRequired': 'Email is required.',
  'validation.emailInvalid': 'Enter a valid email address.',
  'validation.passwordRequired': 'Password is required.',
  'validation.passwordTooShort': 'Password must be at least {min} characters.',
  'validation.nameRequired': 'Please enter your full name.',
  'category.webDev': 'Web Development',
  'category.ugcContent': 'UGC / Content Creation',
  'category.socialMedia': 'Social Media Management',
  'category.other': 'Other',
  'components.categoryPlaceholder': 'Select a category',

  // --- gigs (myGigs, gigDetail, postGig, feed) ---

  // --- shared (conversations, chat, profile, review) ---

};

export default en;
