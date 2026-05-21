import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Image,
  TouchableOpacity,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Button,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { SwipeListView } from 'react-native-swipe-list-view';
import { Picker } from '@react-native-picker/picker';
import { getAll, run } from '../components/database/database';

const ENTRY_CATEGORIES = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const FILTER_CATEGORIES = ['All', ...ENTRY_CATEGORIES];

const HomeScreen = ({ route, navigation }) => {
  const userId = route.params?.userId;
  const userEmail = route.params?.email;

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = React.useRef(null);

  const [image, setImage] = useState(null);
  const [description, setDescription] = useState('');
  const [journals, setJournals] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [entryCategory, setEntryCategory] = useState('Breakfast');
  const [filterCategory, setFilterCategory] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const loadJournals = useCallback(async () => {
    if (!userId) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    try {
      const rows = await getAll(
        'SELECT * FROM journals WHERE userId = ? ORDER BY date DESC',
        [userId]
      );
      setJournals(rows);
    } catch (error) {
      console.error('Error loading journals:', error);
      Alert.alert('Error', 'Failed to load journals');
    }
  }, [userId]);

  useEffect(() => {
    navigation.setOptions({
      title: 'Food Journal',
      headerRight: () => (
        <TouchableOpacity onPress={handleLogout} style={{ marginRight: 12 }}>
          <Text style={{ color: '#ea4335', fontWeight: '600' }}>Logout</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation]);

  useEffect(() => {
    (async () => {
      await loadJournals();
      setIsLoading(false);
    })();
  }, [loadJournals]);

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () =>
          navigation.reset({ index: 0, routes: [{ name: 'Auth' }] }),
      },
    ]);
  };

  const openCamera = async () => {
    if (!permission) return;
    if (!permission.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Permission required', 'Camera access is needed to take photos.');
        return;
      }
    }
    setIsCameraOpen(true);
  };

  const takePicture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.7 });
      setImage(photo.uri);
      setIsCameraOpen(false);
    } catch (error) {
      console.error('Camera error:', error);
      Alert.alert('Error', 'Failed to take picture');
    }
  };

  const pickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission required', 'Please allow access to your photos');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
      });
      if (!result.canceled) {
        setImage(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Image picker error:', error);
      Alert.alert('Error', 'Failed to select image');
    }
  };

  const saveJournal = async () => {
    if (!image || !description.trim()) {
      Alert.alert('Validation Error', 'Please add both an image and description');
      return;
    }
    setIsSaving(true);
    try {
      if (editingId) {
        await run(
          'UPDATE journals SET image = ?, description = ?, category = ? WHERE id = ? AND userId = ?',
          [image, description.trim(), entryCategory, editingId, userId]
        );
      } else {
        await run(
          'INSERT INTO journals (userId, image, description, category, date) VALUES (?, ?, ?, ?, ?)',
          [userId, image, description.trim(), entryCategory, new Date().toISOString()]
        );
      }
      await loadJournals();
      resetForm();
    } catch (error) {
      console.error('Save error:', error);
      Alert.alert('Error', 'An unexpected error occurred');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteJournal = (id) => {
    Alert.alert(
      'Confirm Delete',
      'Are you sure you want to delete this journal entry?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await run('DELETE FROM journals WHERE id = ? AND userId = ?', [id, userId]);
              await loadJournals();
            } catch (error) {
              console.error('Delete error:', error);
              Alert.alert('Error', 'Failed to delete journal');
            }
          },
        },
      ]
    );
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setDescription(item.description);
    setImage(item.image);
    setEntryCategory(ENTRY_CATEGORIES.includes(item.category) ? item.category : 'Breakfast');
  };

  const resetForm = () => {
    setImage(null);
    setDescription('');
    setEditingId(null);
    setEntryCategory('Breakfast');
  };

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadJournals();
    setIsRefreshing(false);
  }, [loadJournals]);

  const filteredJournals = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return journals.filter((item) => {
      if (filterCategory !== 'All' && item.category !== filterCategory) return false;
      if (term && !item.description.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [journals, filterCategory, searchTerm]);

  const categoryCounts = useMemo(() => {
    const counts = { All: journals.length };
    for (const cat of ENTRY_CATEGORIES) counts[cat] = 0;
    for (const j of journals) {
      if (counts[j.category] != null) counts[j.category] += 1;
    }
    return counts;
  }, [journals]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4285f4" />
        <Text style={{ marginTop: 10 }}>Loading your food journals...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <Modal visible={isCameraOpen} animationType="slide" onRequestClose={() => setIsCameraOpen(false)}>
        <View style={styles.cameraContainer}>
          <CameraView style={styles.camera} ref={cameraRef} facing="back" />
          <View style={styles.cameraButtons}>
            <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
              <View style={styles.captureButtonInner} />
            </TouchableOpacity>
            <Button title="Close" onPress={() => setIsCameraOpen(false)} color="#ff4444" />
          </View>
        </View>
      </Modal>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />}
        keyboardShouldPersistTaps="handled"
      >
        {userEmail && (
          <View style={styles.greetingRow}>
            <Text style={styles.greeting}>Hi, {userEmail}</Text>
            <Text style={styles.statCount}>{journals.length} entries</Text>
          </View>
        )}

        <View style={styles.inputContainer}>
          <Text style={styles.sectionTitle}>
            {editingId ? 'Edit Journal Entry' : 'Add New Journal Entry'}
          </Text>

          {image ? (
            <Image source={{ uri: image }} style={styles.previewImage} />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={{ color: '#999' }}>No image selected</Text>
            </View>
          )}

          <View style={styles.buttonGroup}>
            <TouchableOpacity style={styles.imageButton} onPress={openCamera}>
              <Text style={styles.buttonText}>Take Photo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.imageButton} onPress={pickImage}>
              <Text style={styles.buttonText}>Choose from Gallery</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            placeholder="What did you eat? Add details..."
            value={description}
            onChangeText={setDescription}
            style={[styles.input, { minHeight: 80 }]}
            multiline
          />

          <View style={styles.pickerContainer}>
            <Text style={styles.pickerLabel}>Category:</Text>
            <View style={styles.pickerWrapper}>
              <Picker
                selectedValue={entryCategory}
                onValueChange={setEntryCategory}
                style={styles.picker}
              >
                {ENTRY_CATEGORIES.map((cat) => (
                  <Picker.Item key={cat} label={cat} value={cat} />
                ))}
              </Picker>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.saveButton, isSaving && { opacity: 0.6 }]}
            onPress={saveJournal}
            disabled={isSaving}
          >
            <Text style={styles.saveButtonText}>
              {isSaving
                ? 'Saving...'
                : editingId
                ? 'Update Journal'
                : 'Save Journal'}
            </Text>
          </TouchableOpacity>

          {editingId && (
            <TouchableOpacity style={styles.cancelButton} onPress={resetForm}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.listContainer}>
          <Text style={styles.sectionTitle}>Your Food Journals</Text>

          <TextInput
            placeholder="Search by description..."
            value={searchTerm}
            onChangeText={setSearchTerm}
            style={styles.input}
          />

          <View style={styles.chipRow}>
            {FILTER_CATEGORIES.map((cat) => {
              const active = filterCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setFilterCategory(cat)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat} ({categoryCounts[cat] ?? 0})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {filteredJournals.length > 0 ? (
            <SwipeListView
              data={filteredJournals}
              keyExtractor={(item) => item.id.toString()}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <View style={styles.journalItem}>
                  <Image source={{ uri: item.image }} style={styles.journalImage} />
                  <View style={styles.journalDetails}>
                    <Text style={styles.journalDescription} numberOfLines={3}>
                      {item.description}
                    </Text>
                    <View style={styles.journalMeta}>
                      <Text style={styles.journalCategory}>{item.category}</Text>
                      <Text style={styles.journalDate}>
                        {new Date(item.date).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                </View>
              )}
              renderHiddenItem={({ item }) => (
                <View style={styles.hiddenButtons}>
                  <TouchableOpacity
                    style={[styles.hiddenButton, styles.editButton]}
                    onPress={() => startEdit(item)}
                  >
                    <Text style={styles.hiddenButtonText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.hiddenButton, styles.deleteButton]}
                    onPress={() => deleteJournal(item.id)}
                  >
                    <Text style={styles.hiddenButtonText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              )}
              rightOpenValue={-150}
              disableRightSwipe
            />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateText}>
                {journals.length === 0
                  ? 'No journal entries yet. Add your first entry above!'
                  : 'No entries match your filter.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  cameraContainer: { flex: 1, backgroundColor: 'black' },
  camera: { flex: 1 },
  cameraButtons: {
    position: 'absolute',
    bottom: 30,
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  captureButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 3,
    borderColor: 'white',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: 'white' },
  greetingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 15,
  },
  greeting: { fontSize: 14, color: '#555' },
  statCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4285f4',
    backgroundColor: '#e8f0fe',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  inputContainer: {
    backgroundColor: 'white',
    padding: 20,
    margin: 15,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
  },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 15, color: '#333' },
  previewImage: { width: '100%', height: 200, borderRadius: 8, marginBottom: 15 },
  imagePlaceholder: {
    width: '100%',
    height: 200,
    backgroundColor: '#f0f0f0',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  buttonGroup: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  imageButton: {
    backgroundColor: '#4285f4',
    padding: 10,
    borderRadius: 5,
    width: '48%',
    alignItems: 'center',
  },
  buttonText: { color: 'white', fontWeight: 'bold' },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 5,
    padding: 12,
    marginBottom: 15,
    fontSize: 16,
    textAlignVertical: 'top',
    backgroundColor: '#fff',
  },
  pickerContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  pickerLabel: { marginRight: 10, fontSize: 16 },
  pickerWrapper: { flex: 1, borderWidth: 1, borderColor: '#ddd', borderRadius: 5 },
  picker: { height: 50 },
  saveButton: {
    backgroundColor: '#34a853',
    padding: 15,
    borderRadius: 5,
    alignItems: 'center',
    marginBottom: 10,
  },
  saveButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  cancelButton: {
    backgroundColor: '#ea4335',
    padding: 15,
    borderRadius: 5,
    alignItems: 'center',
  },
  cancelButtonText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  listContainer: {
    backgroundColor: 'white',
    padding: 15,
    marginHorizontal: 15,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 15 },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#eee',
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: { backgroundColor: '#4285f4' },
  chipText: { color: '#555', fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: 'white' },
  journalItem: {
    backgroundColor: 'white',
    borderRadius: 8,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  journalImage: { width: 80, height: 80, borderRadius: 8 },
  journalDetails: { flex: 1, marginLeft: 15, justifyContent: 'center' },
  journalDescription: { fontSize: 16, marginBottom: 5 },
  journalMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  journalCategory: { color: '#4285f4', fontWeight: 'bold' },
  journalDate: { color: '#666' },
  hiddenButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: '100%',
    marginBottom: 10,
  },
  hiddenButton: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 75,
    height: '100%',
  },
  editButton: { backgroundColor: '#fbbc05' },
  deleteButton: { backgroundColor: '#ea4335' },
  hiddenButtonText: { color: 'white', fontWeight: 'bold' },
  emptyState: { justifyContent: 'center', alignItems: 'center', padding: 20 },
  emptyStateText: { fontSize: 16, color: '#666', textAlign: 'center' },
});

export default HomeScreen;
