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

export type BusinessTabParamList = {
  MyGigsTab: NavigatorScreenParams<BusinessStackParamList>;
  MessagesTab: NavigatorScreenParams<MessagesStackParamList>;
  Profile: undefined;
};

export type FreelancerTabParamList = {
  BrowseGigs: undefined;
  MessagesTab: NavigatorScreenParams<MessagesStackParamList>;
  Profile: undefined;
};
