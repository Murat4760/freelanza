import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from './src/components/Toast';
import { AuthProvider } from './src/context/AuthContext';
import PushHandler from './src/components/PushHandler';
import RootNavigator from './src/navigation/RootNavigator';
import { navigationRef } from './src/navigation/navigationRef';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <KeyboardProvider>
          <AuthProvider>
            <NavigationContainer ref={navigationRef}>
              {/* Sheets (T17) draw above the tab bar, inside navigation context. */}
              <BottomSheetModalProvider>
                <RootNavigator />
              </BottomSheetModalProvider>
            </NavigationContainer>
            <PushHandler />
          </AuthProvider>
          {/* After navigation so toasts draw above every screen. */}
          <ToastHost />
          <StatusBar style="dark" />
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
