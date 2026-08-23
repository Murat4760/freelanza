import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Auth: undefined;
  RoleSelection: undefined;
};

export type BusinessStackParamList = {
  MyGigs: undefined;
  GigDetail: { gigId: string; gigTitle: string };
  PostGig: undefined;
};

export type BusinessTabParamList = {
  MyGigsTab: NavigatorScreenParams<BusinessStackParamList>;
  Profile: undefined;
};

export type FreelancerTabParamList = {
  BrowseGigs: undefined;
  Profile: undefined;
};
