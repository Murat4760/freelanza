// Design decision sheet (anti-slop method — see project notes).
// Filled once, for this subject specifically, not inherited from a component library.
//
// SUBJECT    A two-minute-between-customers tool: a shop owner posts a gig on
//            their phone mid-shift, a freelancer scans a feed for nearby paid
//            work. Neither is browsing a brand — both want in, done, out.
// GROUND     A handwritten "help wanted" sign taped to a shop window, a
//            corkboard job notice, a flip sign in a door (OPEN / CLOSED), a
//            stamped receipt. Local commerce, not SaaS.
// PALETTE    ground #F2ECD9 (warm paper, committed — not the timid off-white
//            zone), surface #FFFDF6, ink #241F16, ink-2 #6E6553 (grey tinted
//            toward the paper's warmth), rule #E1D8BE, accent #B54834
//            (a stamped-ink terracotta — the "approved/posted" mark, not a
//            SaaS-default teal/indigo/blue). Semantic open/closed reuse the
//            literal door-sign colors (green/grey), kept separate from accent.
// TYPE       System font only, both roles. Justified, not skipped: this is a
//            utility read in seconds between other tasks, not a brand
//            showcase — it should feel like part of the phone's OS, not like
//            a downloaded product. A custom face would also add a font-load
//            state for no reader benefit here.
// SPACE      Two registers: intra-component 4/8 (label-to-input, icon-to-text),
//            section rhythm 16/24/32.
// SHAPE      One radius (12) for every card, button and input. 20 is a
//            deliberate exception for the two role-selection cards only — they
//            are doors to choose between, not list rows. One elevation policy:
//            flat + hairline rule for everything at rest; shadow reserved for
//            the single floating element (the post-gig FAB), because it is the
//            one thing actually meant to float above the page.
// MOTION     One moment: a pressed-state swap on every tappable control
//            (opacity + slight scale, instant — no easing/duration budget
//            spent). Everything else static, on purpose.
// SIGNATURE  The status Badge reads as a door sign (a dot + label), not a
//            generic pill — the one place the app's own world shows through.

export const colors = {
  bg: '#F2ECD9',
  card: '#FFFDF6',
  border: '#E1D8BE',
  text: '#241F16',
  textMuted: '#6E6553',
  primary: '#B54834',
  primaryText: '#FFFFFF',
  danger: '#B3261E',
  success: '#256029',
  openBg: '#DCEFDD',
  openText: '#256029',
  openDot: '#2F8F3B',
  closedBg: '#E7E1D2',
  closedText: '#6E6553',
  closedDot: '#948A72',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 20,
};

export const fontSizes = {
  sm: 13,
  md: 15,
  lg: 18,
  xl: 24,
};
