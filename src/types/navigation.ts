import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Auth: undefined;
  RoleSelection: undefined;
  ProfileLoadError: undefined;
};

export type BusinessStackParamList = {
  MyGigs: undefined;
  GigDetail: { gigId: string; gigTitle: string };
  PostGig: undefined;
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
};

export type ProfileStackParamList = {
  Profile: undefined;
  EditProfile: undefined;
};

export type BusinessTabParamList = {
  MyGigsTab: NavigatorScreenParams<BusinessStackParamList>;
  MessagesTab: NavigatorScreenParams<MessagesStackParamList>;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList>;
};

export type FreelancerTabParamList = {
  BrowseGigs: undefined;
  MessagesTab: NavigatorScreenParams<MessagesStackParamList>;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList>;
};
