import React, { useState } from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import { getFirst, run } from '../database/database';

const hashPassword = (password) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, password);

const AuthScreen = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLogin, setIsLogin] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  const validate = () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Validation Error', 'Please fill in all fields');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      Alert.alert('Validation Error', 'Please enter a valid email address');
      return false;
    }
    if (!isLogin && password.length < 6) {
      Alert.alert('Validation Error', 'Password must be at least 6 characters');
      return false;
    }
    return true;
  };

  const handleAuth = async () => {
    if (!validate()) return;
    const normalizedEmail = email.trim().toLowerCase();

    setIsLoading(true);
    try {
      const passwordHash = await hashPassword(password);

      if (isLogin) {
        const row = await getFirst(
          'SELECT id FROM users WHERE email = ? AND password = ?',
          [normalizedEmail, passwordHash]
        );
        if (row) {
          navigation.reset({
            index: 0,
            routes: [{ name: 'Home', params: { userId: row.id, email: normalizedEmail } }],
          });
        } else {
          Alert.alert('Authentication Failed', 'Invalid email or password');
        }
      } else {
        const existing = await getFirst(
          'SELECT id FROM users WHERE email = ?',
          [normalizedEmail]
        );
        if (existing) {
          Alert.alert('Registration Failed', 'Email already registered');
          return;
        }
        const result = await run(
          'INSERT INTO users (email, password) VALUES (?, ?)',
          [normalizedEmail, passwordHash]
        );
        navigation.reset({
          index: 0,
          routes: [
            { name: 'Home', params: { userId: result.lastInsertRowId, email: normalizedEmail } },
          ],
        });
      }
    } catch (error) {
      console.error('Auth error:', error);
      Alert.alert('Error', 'An unexpected error occurred. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <View style={styles.innerContainer}>
        <Text style={styles.brand}>Food Journal</Text>
        <Text style={styles.title}>{isLogin ? 'Welcome back' : 'Create your account'}</Text>

        <TextInput
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          style={styles.input}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!isLoading}
        />

        <TextInput
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          style={styles.input}
          secureTextEntry
          autoCapitalize="none"
          editable={!isLoading}
        />

        {isLoading ? (
          <ActivityIndicator size="large" color="#4285f4" style={{ marginTop: 20 }} />
        ) : (
          <TouchableOpacity
            style={styles.authButton}
            onPress={handleAuth}
            disabled={isLoading}
          >
            <Text style={styles.authButtonText}>
              {isLogin ? 'Login' : 'Register'}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.switchButton}
          onPress={() => setIsLogin(!isLogin)}
          disabled={isLoading}
        >
          <Text style={styles.switchButtonText}>
            {isLogin
              ? 'Need an account? Register'
              : 'Already have an account? Login'}
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  innerContainer: { flex: 1, justifyContent: 'center', padding: 24 },
  brand: {
    fontSize: 34,
    fontWeight: '800',
    color: '#34a853',
    textAlign: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
    marginBottom: 30,
    textAlign: 'center',
    color: '#555',
  },
  input: {
    height: 50,
    borderColor: '#ddd',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 15,
    marginBottom: 15,
    backgroundColor: '#fff',
    fontSize: 16,
  },
  authButton: {
    backgroundColor: '#4285f4',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  authButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  switchButton: { marginTop: 20, alignItems: 'center' },
  switchButtonText: { color: '#4285f4', fontSize: 14 },
});

export default AuthScreen;
