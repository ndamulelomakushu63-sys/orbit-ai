import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { CreatorXProvider } from './src/services/creatorxState';
import { NativeNavigator } from './src/navigation/NativeNavigator';

const CreatorXTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#FFFFFF',
    card: '#FFFFFF',
    text: '#09090B',
    border: '#E4E4E7',
    primary: '#2563EB',
  },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <CreatorXProvider>
        <NavigationContainer theme={CreatorXTheme}>
          <StatusBar style="dark" backgroundColor="#FFFFFF" />
          <NativeNavigator />
        </NavigationContainer>
      </CreatorXProvider>
    </SafeAreaProvider>
  );
}
