import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../context/AuthContext';
import { t } from '../i18n';
import { colors } from '../theme';
import type {
  AuthStackParamList,
  BusinessStackParamList,
  BusinessTabParamList,
  FreelancerTabParamList,
  MessagesStackParamList,
  ProfileStackParamList,
} from '../types/navigation';
import LoadingView from '../components/LoadingView';
import AuthScreen from '../screens/auth/AuthScreen';
import ProfileLoadErrorScreen from '../screens/auth/ProfileLoadErrorScreen';
import RoleSelectionScreen from '../screens/auth/RoleSelectionScreen';
import MyGigsScreen from '../screens/business/MyGigsScreen';
import GigDetailScreen from '../screens/business/GigDetailScreen';
import PostGigScreen from '../screens/business/PostGigScreen';
import BrowseGigsScreen from '../screens/freelancer/BrowseGigsScreen';
import ChatThreadScreen from '../screens/shared/ChatThreadScreen';
import ConversationsListScreen from '../screens/shared/ConversationsListScreen';
import EditProfileScreen from '../screens/shared/EditProfileScreen';
import ProfileScreen from '../screens/shared/ProfileScreen';
import ReviewFormScreen from '../screens/shared/ReviewFormScreen';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const BusinessStack = createNativeStackNavigator<BusinessStackParamList>();
const MessagesStack = createNativeStackNavigator<MessagesStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const BusinessTab = createBottomTabNavigator<BusinessTabParamList>();
const FreelancerTab = createBottomTabNavigator<FreelancerTabParamList>();

function MessagesNavigator() {
  return (
    <MessagesStack.Navigator>
      <MessagesStack.Screen
        name="ConversationsList"
        component={ConversationsListScreen}
        options={{ title: t('nav.messages') }}
      />
      <MessagesStack.Screen
        name="ChatThread"
        component={ChatThreadScreen}
        options={({ route }) => ({ title: route.params.gigTitle })}
      />
      <MessagesStack.Screen
        name="ReviewForm"
        component={ReviewFormScreen}
        options={{ title: t('nav.leaveReview'), presentation: 'modal' }}
      />
    </MessagesStack.Navigator>
  );
}

function ProfileNavigator() {
  return (
    <ProfileStack.Navigator>
      <ProfileStack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: t('nav.profile') }}
      />
      <ProfileStack.Screen
        name="EditProfile"
        component={EditProfileScreen}
        options={{ title: t('editProfile.title') }}
      />
    </ProfileStack.Navigator>
  );
}

function BusinessGigsNavigator() {
  return (
    <BusinessStack.Navigator>
      <BusinessStack.Screen
        name="MyGigs"
        component={MyGigsScreen}
        options={{ title: t('nav.myGigs') }}
      />
      <BusinessStack.Screen
        name="GigDetail"
        component={GigDetailScreen}
        options={({ route }) => ({ title: route.params.gigTitle })}
      />
      <BusinessStack.Screen
        name="PostGig"
        component={PostGigScreen}
        options={{ title: t('nav.postGig'), presentation: 'modal' }}
      />
    </BusinessStack.Navigator>
  );
}

export default function RootNavigator() {
  const { session, profile, initializing, profileLoading, profileError } = useAuth();

  if (initializing) return <LoadingView />;

  if (!session) {
    return (
      <AuthStack.Navigator screenOptions={{ headerShown: false }}>
        <AuthStack.Screen name="Auth" component={AuthScreen} />
      </AuthStack.Navigator>
    );
  }

  // Profile fetch after sign-in still running: don't flash RoleSelection.
  if (!profile && profileLoading) return <LoadingView />;

  // Signed in but the profile fetch failed (offline, server error): offer a
  // retry, never RoleSelection — the row may well exist.
  if (!profile && profileError) {
    return (
      <AuthStack.Navigator screenOptions={{ headerShown: false }}>
        <AuthStack.Screen name="ProfileLoadError" component={ProfileLoadErrorScreen} />
      </AuthStack.Navigator>
    );
  }

  // Signed in but no profile row yet: happens right after signup (and as a
  // recovery path if profile creation previously failed).
  if (!profile) {
    return (
      <AuthStack.Navigator screenOptions={{ headerShown: false }}>
        <AuthStack.Screen name="RoleSelection" component={RoleSelectionScreen} />
      </AuthStack.Navigator>
    );
  }

  if (profile.role === 'business') {
    return (
      <BusinessTab.Navigator screenOptions={{ tabBarActiveTintColor: colors.primary }}>
        <BusinessTab.Screen
          name="MyGigsTab"
          component={BusinessGigsNavigator}
          options={{
            headerShown: false,
            title: t('nav.myGigs'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="briefcase-outline" color={color} size={size} />
            ),
          }}
        />
        <BusinessTab.Screen
          name="MessagesTab"
          component={MessagesNavigator}
          options={{
            headerShown: false,
            title: t('nav.messages'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="chatbubbles-outline" color={color} size={size} />
            ),
          }}
        />
        <BusinessTab.Screen
          name="ProfileTab"
          component={ProfileNavigator}
          options={{
            headerShown: false,
            title: t('nav.profile'),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="person-circle-outline" color={color} size={size} />
            ),
          }}
        />
      </BusinessTab.Navigator>
    );
  }

  return (
    <FreelancerTab.Navigator screenOptions={{ tabBarActiveTintColor: colors.primary }}>
      <FreelancerTab.Screen
        name="BrowseGigs"
        component={BrowseGigsScreen}
        options={{
          title: t('nav.browseGigs'),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="search-outline" color={color} size={size} />
          ),
        }}
      />
      <FreelancerTab.Screen
        name="MessagesTab"
        component={MessagesNavigator}
        options={{
          headerShown: false,
          title: t('nav.messages'),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubbles-outline" color={color} size={size} />
          ),
        }}
      />
      <FreelancerTab.Screen
        name="ProfileTab"
        component={ProfileNavigator}
        options={{
          headerShown: false,
          title: t('nav.profile'),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle-outline" color={color} size={size} />
          ),
        }}
      />
    </FreelancerTab.Navigator>
  );
}
