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
  'validation.nameRequired': 'Please enter your full name.',
  'category.webDev': 'Web Development',
  'category.ugcContent': 'UGC / Content Creation',
  'category.socialMedia': 'Social Media Management',
  'category.other': 'Other',
  'components.categoryPlaceholder': 'Select a category',

  // --- gigs (myGigs, gigDetail, postGig, feed) ---
  'myGigs.statusOpen': 'Open',
  'myGigs.statusClosed': 'Closed',
  'myGigs.interestCount.one': '{count} interested',
  'myGigs.interestCount.other': '{count} interested',
  'myGigs.emptyTitle': 'No gigs yet',
  'myGigs.emptyMessage': 'Post your first gig and local freelancers will find you.',
  'myGigs.postGig': 'Post a gig',
  'gigDetail.freelancerFallback': 'Freelancer',
  'gigDetail.interestedOn': 'Interested on {date}',
  'gigDetail.closeConfirmTitle': 'Close this gig?',
  'gigDetail.closeConfirmMessage':
    'Freelancers will no longer see it in their feed. It cannot be reopened from the app.',
  'gigDetail.closeConfirmAction': 'Close gig',
  'gigDetail.notFound': 'Gig not found.',
  'gigDetail.statusOpen': 'Open',
  'gigDetail.statusClosed': 'Closed',
  'gigDetail.budgetLabel': 'Estimated budget (not a payment)',
  'gigDetail.postedOn': 'Posted {date}',
  'gigDetail.interestedHeader': 'Interested freelancers ({count})',
  'gigDetail.noInterest': 'No interest yet. Check back soon.',
  'gigDetail.closeButton': 'Close this gig',
  'gigDetail.closedNote': 'This gig is closed and no longer appears to freelancers.',
  'postGig.titleLabel': 'Title',
  'postGig.titlePlaceholder': 'e.g. Instagram reels for our cafe',
  'postGig.titleRequired': 'Title is required.',
  'postGig.titleTooLong': 'Title must be {max} characters or fewer.',
  'postGig.descriptionLabel': 'Description',
  'postGig.descriptionPlaceholder': 'What needs doing, and what does done look like?',
  'postGig.descriptionRequired': 'Description is required.',
  'postGig.descriptionTooLong': 'Description must be {max} characters or fewer.',
  'postGig.categoryLabel': 'Category',
  'postGig.categoryRequired': 'Pick a category.',
  'postGig.budgetLabel': 'Estimated budget (optional, not a payment)',
  'postGig.budgetPlaceholder': 'e.g. ₺2000-3000 est.',
  'postGig.submit': 'Post Gig',
  'feed.meta': '{category} · by {business}',
  'feed.businessFallback': 'Business',
  'feed.budget': 'Est. budget: {budget}',
  'feed.postedOn': 'Posted {date}',
  'feed.interested': "I'm Interested",
  'feed.interestedDone': 'Interested ✓',
  'feed.emptyTitle': 'No open gigs right now',
  'feed.emptyMessage': 'Pull to refresh, or check back later.',

  // --- shared (conversations, chat, profile, review) ---
  'conversations.noMessagesPreview': 'No messages yet — say hello.',
  'conversations.unknownName': 'Unknown',
  'conversations.emptyTitle': 'No conversations yet',
  'conversations.emptyBusiness':
    'Once a freelancer expresses interest in your gig, you can message them here.',
  'conversations.emptyFreelancer':
    'Tap "I\'m Interested" on a gig to start a conversation with the business.',
  'chat.confirmFailedTitle': 'Could not confirm',
  'chat.completedReviewed': "Job marked complete. You've left a review for {name}.",
  'chat.completedBoth': 'Job marked complete by both sides.',
  'chat.reviewButton': 'Review {name}',
  'chat.waitingForOther': "You've confirmed the job is complete. Waiting for {name}.",
  'chat.isJobDone': 'Is this job done?',
  'chat.markComplete': 'Mark complete',
  'chat.emptyThread': 'No messages yet — say hello to {name}.',
  'chat.messageLabel': 'Message',
  'chat.messagePlaceholder': 'Message...',
  'chat.confirmTitle': 'Mark this job complete?',
  'chat.confirmBody':
    "Confirm only once the work is actually done. Once both sides confirm, you'll be able to leave a review.",
  'chat.confirm': 'Confirm',
  'profile.someone': 'Someone',
  'profile.roleBusiness': 'Business Owner',
  'profile.roleFreelancer': 'Freelancer',
  'profile.ratingSummary.one': '{rating} ({count} review)',
  'profile.ratingSummary.other': '{rating} ({count} reviews)',
  'profile.noReviews': 'No reviews yet',
  'profile.logOut': 'Log Out',
  'profile.reviewsReceived': 'Reviews received',
  'profile.emptyMessage': 'Reviews show up here once a job is marked complete by both sides.',
  'review.title': 'Rate {name}',
  'review.subtitle':
    "This review is honor-system — both sides confirmed the job is done, but it isn't verified by payment or escrow.",
  'review.commentLabel': 'Comment (optional)',
  'review.commentPlaceholder': 'How did it go?',
  'review.submit': 'Submit review',

  // --- auth flow: profile retry + email code sign-in (T05, T06) ---
  'profileLoad.title': "We couldn't load your profile",
  'auth.emailStepTitle': 'Log in or sign up',
  'auth.emailStepHint': "We'll email you a 6-digit code to sign you in.",
  'auth.sendCode': 'Send code',
  'auth.codeStepTitle': 'Enter the code',
  'auth.codeSentTo': "We sent a 6-digit code to {email}. If you can't find it, check your spam folder.",
  'auth.codeLabel': '6-digit code',
  'auth.verifyCode': 'Verify',
  'auth.resendCode': 'Resend code',
  'auth.resendIn': 'You can request a new code in {seconds}s',
  'auth.codeResent': 'We sent you a new code.',
  'auth.changeEmail': 'Change email',
  'auth.codeInvalid': 'That code is wrong or has expired. Try again or request a new one.',
  'auth.codeRateLimited': "You've asked for a code too often. Wait a bit and try again.",

  // --- profile fields + edit profile (T08) ---
  'district.other': 'Other',
  'district.placeholder': 'Pick a district',
  'profileFields.fullNameLabel': 'Full name',
  'profileFields.districtLabel': 'District',
  'profileFields.districtRequired': 'Pick the district you are in.',
  'profileFields.nameTooLong': 'Your name can be at most {max} characters.',
  'profileFields.bioTooLong': 'Your bio can be at most {max} characters.',
  'profileFields.instagramTooLong': 'An Instagram username can be at most {max} characters.',
  'profileFields.instagramInvalid':
    'Use only English letters, numbers, periods (.) and underscores (_).',
  'profileFields.skillsTooMany': 'You can add up to {max} skills.',
  'profileFields.skillTooLong': 'Each skill can be at most {max} characters.',
  'profileFields.instagramHandle': '@{handle}',
  'editProfile.title': 'Edit profile',
  'editProfile.bioLabel': 'About you',
  'editProfile.bioLabelWithCount': 'About you ({count}/{max})',
  'editProfile.bioPlaceholder': 'What do you do, and what are you good at? A few sentences is enough.',
  'editProfile.instagramLabel': 'Instagram (optional)',
  'editProfile.instagramPlaceholder': 'your_username',
  'editProfile.skillsLabel': 'Skills (separate with commas)',
  'editProfile.skillsPlaceholder': 'e.g. product photos, Reels, menu design',

  // --- errors (T15) ---
  'errors.duplicate': "You've already done that.",
  'errors.invalidValue': "One of the values isn't valid. Check it and try again.",
  'errors.notAllowed': "You don't have permission to do that.",
  'errors.network': 'You seem to be offline. Check your connection and try again.',
  'errors.rateLimited': 'Too many attempts. Wait a bit and try again.',

  // --- motion + toast (T16a) ---
  'toast.dismiss': 'Dismiss notification',
  'toast.errorLabel': 'Error: {message}',

  // --- push notifications (T14) ---
  // Only the on-device texts; the push texts themselves are built in Turkish
  // by supabase/functions/notify.
  'push.channelName': 'Notifications',
  'push.askTitle': 'Turn on notifications?',
  'push.askBody': "We'll let you know as soon as a new application or message arrives.",
  'push.askLater': 'Not now',
  'push.askAllow': 'Turn on',

  // --- public profile + ratings (T09) ---

  // --- report + block (T12) ---

  // --- account deletion (T13) ---

  // --- gig fields, templates, filters (T10) ---

  // --- my applications (T11) ---

  // --- chat reliability (T15b) ---
  'chat.send': 'Send',

  // --- star input + role doors (T23, T25) ---
  'starInput.label': 'Your rating',
  'starInput.value': '{count} of {max} stars',
  'starInput.valueNone': 'Not rated yet',

};

export default en;
