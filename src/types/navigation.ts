import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Auth: undefined;
  RoleSelection: undefined;
  ProfileLoadError: undefined;
};

/**
 * PublicProfile is registered in three stacks (business gigs, messages, the
 * freelancer feed). `gigId` is set when a business opens an applicant from
 * its gig, which enables "Mesaj gönder" (jumps to that chat).
 */
export type PublicProfileParams = { userId: string; gigId?: string };

/** The screen's own view of whichever stack it's in: it only reads its params. */
export type PublicProfileStackParamList = {
  PublicProfile: PublicProfileParams;
};

export type BusinessStackParamList = {
  MyGigs: undefined;
  GigDetail: { gigId: string; gigTitle: string };
  PostGig: undefined;
  PublicProfile: PublicProfileParams;
};

export type BrowseStackParamList = {
  BrowseGigs: undefined;
  PublicProfile: PublicProfileParams;
};

export type MessagesStackParamList = {
  ConversationsList: undefined;
  ChatThread: {
    conversationId: string;
    gigTitle: string;
    otherPartyId: string;
    otherPartyName: string;
  };
  ReviewForm: {
    conversationId: string;
    gigId: string;
    revieweeId: string;
    revieweeName: string;
  };
  PublicProfile: PublicProfileParams;
};

export type ProfileStackParamList = {
  Profile: undefined;
  EditProfile: undefined;
  DeleteAccount: undefined;
};

export type BusinessTabParamList = {
  MyGigsTab: NavigatorScreenParams<BusinessStackParamList>;
  MessagesTab: NavigatorScreenParams<MessagesStackParamList>;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList>;
};

export type FreelancerTabParamList = {
  BrowseTab: NavigatorScreenParams<BrowseStackParamList>;
  MessagesTab: NavigatorScreenParams<MessagesStackParamList>;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList>;
};
