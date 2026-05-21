import 'react-native-gesture-handler';
import React, { useEffect, useState } from 'react';
import { View, Text, Button, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import AuthScreen from './components/auth/authScreen';
import HomeScreen from './screens/homeScreen';
import { initDatabase } from './components/database/database';

const Stack = createStackNavigator();

const App = () => {
  const [dbReady, setDbReady] = useState(false);
  const [error, setError] = useState(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await initDatabase();
        if (!cancelled) setDbReady(true);
      } catch (err) {
        console.error('Initialization error:', err);
        if (!cancelled) setError(err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [retryKey]);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errTitle}>Database initialization failed</Text>
        <Text style={styles.errMsg}>{error.message}</Text>
        <Button
          title="Retry"
          onPress={() => {
            setError(null);
            setDbReady(false);
            setRetryKey((k) => k + 1);
          }}
        />
      </View>
    );
  }

  if (!dbReady) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#4285f4" />
        <Text style={{ marginTop: 10 }}>Initializing database...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Auth">
        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ headerBackVisible: false, gestureEnabled: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  errTitle: { fontSize: 18, fontWeight: '700', color: '#ea4335', marginBottom: 8 },
  errMsg: { textAlign: 'center', marginBottom: 16, color: '#555' },
});

export default App;
