import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Image,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Video, ResizeMode } from 'expo-av';
import { 
  Camera, 
  RotateCcw, 
  Check, 
  X, 
  Upload, 
  Lock, 
  FileText, 
  AlertCircle 
} from 'lucide-react-native';
import { useCreatorX } from '../services/creatorxState';

type NativeCreateMode = 'record' | 'upload';

export const CreateScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { addNewVideo, competitions, saveDraft } = useCreatorX();
  const [permission, requestPermission] = useCameraPermissions();
  const [mode, setMode] = useState<NativeCreateMode>('record');
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const timerRef = useRef<any>(null);

  // Selected or Recorded Media
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'video' | 'image'>('video');
  const [selectedAssets, setSelectedAssets] = useState<
    { uri: string; type: 'video' | 'image'; fileName?: string | null }[]
  >([]);

  // Form Fields
  const [caption, setCaption] = useState('');
  const [hashtagInput, setHashtagInput] = useState('');
  const [hashtags, setHashtags] = useState<string[]>(['creatorx']);
  const [category, setCategory] = useState('comedy');
  const [selectedArenaId, setSelectedArenaId] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState(false);

  const cameraRef = useRef<any>(null);

  // Handle Pick from Device Gallery (Videos or Photos with genuine permissions & multi-selection)
  const handlePickFromGallery = async () => {
    try {
      const existing = await ImagePicker.getMediaLibraryPermissionsAsync();
      let perm = existing;
      if (!existing.granted) {
        if (!existing.canAskAgain) {
          Alert.alert(
            'Photos & Videos Permission Required',
            'Media access is disabled. Open Android Settings -> Apps -> Creator X -> Permissions and allow Photos and Videos.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) }
            ]
          );
          return;
        }
        perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      }

      if (!perm.granted) {
        Alert.alert(
          'Media Access Needed',
          'Allow Photos and Videos access in Android Settings -> Apps -> Creator X -> Permissions to choose media.',
          [
            { text: 'Not Now', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) }
          ]
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.All,
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 0.85,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const normalized = result.assets.map((asset) => ({
          uri: asset.uri,
          type: (asset.type === 'image' ? 'image' : 'video') as 'video' | 'image',
          fileName: asset.fileName
        }));

        const merged = [...selectedAssets];
        for (const item of normalized) {
          if (!merged.some((m) => m.uri === item.uri)) {
            merged.push(item);
          }
        }
        const capped = merged.slice(0, 10);
        if (merged.length > 10) {
          Alert.alert(
            'Selection Limit',
            'You can select up to 10 photos and videos per post. The first 10 items were kept.'
          );
        }

        setSelectedAssets(capped);
        setMediaUri(capped[0].uri);
        setMediaType(capped[0].type);
      }
    } catch (err: any) {
      Alert.alert('Gallery Error', err.message || 'Failed to open media library.');
    }
  };

  // Flip Camera
  const handleToggleFacing = () => {
    setFacing((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  // Start Camera Recording
  const handleStartRecording = async () => {
    if (!cameraRef.current) return;
    try {
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 60) {
            handleStopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);

      const videoRecordPromise = cameraRef.current.recordAsync({
        maxDuration: 60,
      });

      const data = await videoRecordPromise;
      if (data && data.uri) {
        setMediaUri(data.uri);
        setMediaType('video');
      }
    } catch (err: any) {
      Alert.alert('Recording Failed', err.message || 'Could not record video.');
    } finally {
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };

  // Stop Recording
  const handleStopRecording = () => {
    if (cameraRef.current && isRecording) {
      cameraRef.current.stopRecording();
    }
    setIsRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
  };

  // Add Hashtag
  const handleAddHashtag = () => {
    const clean = hashtagInput.trim().replace(/^#/, '').toLowerCase();
    if (clean && !hashtags.includes(clean)) {
      setHashtags([...hashtags, clean]);
      setHashtagInput('');
    }
  };

  const handleRemoveHashtag = (tag: string) => {
    setHashtags(hashtags.filter((t) => t !== tag));
  };

  // Discard Media
  const handleDiscardMedia = () => {
    setMediaUri(null);
    setSelectedAssets([]);
    setRecordSeconds(0);
  };

  // Publish Post
  const handlePublish = async (isPrivate: boolean = false) => {
    if (!mediaUri) {
      Alert.alert('Media Required', 'Please record or select a video or photo.');
      return;
    }
    if (!caption.trim()) {
      Alert.alert('Caption Required', 'Please enter a caption for your post.');
      return;
    }

    setIsPublishing(true);
    try {
      const selectedComp = competitions.find((c) => c.id === selectedArenaId);

      addNewVideo({
        videoUrl: mediaUri,
        caption: caption.trim(),
        hashtags,
        category,
        arenaCompetitionId: selectedArenaId || undefined,
        arenaCompetitionTitle: selectedComp?.title || undefined,
        isPrivate,
      });

      Alert.alert('Success', isPrivate ? 'Saved as private post.' : 'Published to Creator X!');
      setMediaUri(null);
      setSelectedAssets([]);
      setCaption('');
      setSelectedArenaId('');
      navigation?.navigate?.('Home');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to publish post.');
    } finally {
      setIsPublishing(false);
    }
  };

  // Save Draft
  const handleSaveDraft = () => {
    if (!mediaUri) {
      Alert.alert('Media Required', 'Please record or select media first.');
      return;
    }

    saveDraft({
      videoUri: mediaUri,
      caption: caption.trim() || 'Untitled Draft',
      hashtags: hashtags.join(','),
      category,
      arenaId: selectedArenaId || undefined,
    });

    Alert.alert('Draft Saved', 'Draft saved to local device storage.');
    setMediaUri(null);
    setSelectedAssets([]);
    setCaption('');
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.header}>
        <Text style={styles.title}>Create</Text>
        <Text style={styles.subtitle}>Record or upload videos and photos for Creator X.</Text>

        {/* Mode Switcher */}
        {!mediaUri && (
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'record' && styles.modeTabActive]}
              onPress={() => setMode('record')}
            >
              <Text style={[styles.modeTabText, mode === 'record' && styles.modeTabTextActive]}>
                Record Video
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeTab, mode === 'upload' && styles.modeTabActive]}
              onPress={() => setMode('upload')}
            >
              <Text style={[styles.modeTabText, mode === 'upload' && styles.modeTabTextActive]}>
                Upload Media
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {/* ========================================================== */}
        {/* VIEW 1: CAMERA RECORDING */}
        {/* ========================================================== */}
        {mode === 'record' && !mediaUri && (
          <View style={styles.cameraWrapper}>
            {!permission?.granted ? (
              <View style={styles.permissionBox}>
                <AlertCircle size={36} color="#71717A" style={{ marginBottom: 12 }} />
                <Text style={styles.permTitle}>Camera Permission Required</Text>
                <Text style={styles.permDesc}>
                  Creator X needs access to your camera to record short videos and competition entries.
                </Text>
                <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
                  <Text style={styles.permBtnText}>Grant Permission</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.cameraFrame}>
                <CameraView
                  ref={cameraRef}
                  style={StyleSheet.absoluteFillObject}
                  facing={facing}
                  mode="video"
                />

                {/* Flip Button */}
                <TouchableOpacity style={styles.flipBtn} onPress={handleToggleFacing}>
                  <RotateCcw size={20} color="#FFFFFF" />
                </TouchableOpacity>

                {/* Timer Display */}
                {isRecording && (
                  <View style={styles.timerBadge}>
                    <Text style={styles.timerText}>REC {recordSeconds}s / 60s</Text>
                  </View>
                )}

                {/* Shutter Button */}
                <View style={styles.shutterRow}>
                  <TouchableOpacity
                    style={[styles.shutterOuter, isRecording && styles.shutterOuterRecording]}
                    onPress={isRecording ? handleStopRecording : handleStartRecording}
                  >
                    <View style={[styles.shutterInner, isRecording && styles.shutterInnerRecording]} />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}

        {/* ========================================================== */}
        {/* VIEW 2: UPLOAD (Gallery Picker) */}
        {/* ========================================================== */}
        {mode === 'upload' && !mediaUri && (
          <TouchableOpacity
            style={styles.uploadArea}
            onPress={handlePickFromGallery}
            activeOpacity={0.8}
          >
            <View style={styles.uploadCircle}>
              <Upload size={24} color="#2563EB" />
            </View>
            <Text style={styles.uploadTitle}>Select Video or Photo</Text>
            <Text style={styles.uploadDesc}>
              Tap to choose MP4, MOV, or photos from your Android gallery.
            </Text>
            <View style={styles.chooseBtn}>
              <Text style={styles.chooseBtnText}>Browse Device</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* ========================================================== */}
        {/* VIEW 3: PREVIEW & PUBLISH FORM */}
        {/* ========================================================== */}
        {mediaUri && (
          <View style={styles.formContainer}>
            {/* Media Preview Frame */}
            <View style={styles.previewFrame}>
              {mediaType === 'video' ? (
                <Video
                  source={{ uri: mediaUri }}
                  style={styles.previewPlayer}
                  resizeMode={ResizeMode.COVER}
                  isLooping
                  shouldPlay
                />
              ) : (
                <Image source={{ uri: mediaUri }} style={styles.previewPlayer} />
              )}
              <TouchableOpacity style={styles.discardBtn} onPress={handleDiscardMedia}>
                <X size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {selectedAssets.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, alignItems: 'center' }}
              >
                {selectedAssets.map((asset, idx) => {
                  const active = asset.uri === mediaUri;
                  return (
                    <View key={`${asset.uri}-${idx}`} style={{ position: 'relative' }}>
                      <TouchableOpacity
                        onPress={() => {
                          setMediaUri(asset.uri);
                          setMediaType(asset.type);
                        }}
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: 8,
                          overflow: 'hidden',
                          borderWidth: 2,
                          borderColor: active ? '#2563EB' : '#E4E4E7',
                          backgroundColor: '#18181B'
                        }}
                      >
                        <Image source={{ uri: asset.uri }} style={{ width: '100%', height: '100%' }} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          const remaining = selectedAssets.filter((a) => a.uri !== asset.uri);
                          setSelectedAssets(remaining);
                          if (remaining.length === 0) {
                            setMediaUri(null);
                          } else if (active) {
                            setMediaUri(remaining[0].uri);
                            setMediaType(remaining[0].type);
                          }
                        }}
                        style={{
                          position: 'absolute',
                          top: -4,
                          right: -4,
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          backgroundColor: '#09090B',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <X size={10} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  );
                })}
                {selectedAssets.length < 10 && (
                  <TouchableOpacity
                    onPress={handlePickFromGallery}
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: '#D4D4D8',
                      borderStyle: 'dashed',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#FAFAFA'
                    }}
                  >
                    <Upload size={16} color="#2563EB" />
                  </TouchableOpacity>
                )}
                <Text style={{ fontSize: 12, color: '#71717A', fontWeight: '600', marginLeft: 4 }}>
                  {selectedAssets.length} selected
                </Text>
              </ScrollView>
            )}

            {/* Caption */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>CAPTION</Text>
              <TextInput
                style={styles.captionInput}
                placeholder="Write a caption... What makes your post stand out?"
                placeholderTextColor="#A1A1AA"
                multiline
                numberOfLines={3}
                value={caption}
                onChangeText={setCaption}
              />
            </View>

            {/* Hashtags */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>HASHTAGS</Text>
              <View style={styles.tagInputRow}>
                <TextInput
                  style={styles.tagField}
                  placeholder="Type tag and tap Add..."
                  placeholderTextColor="#A1A1AA"
                  value={hashtagInput}
                  onChangeText={setHashtagInput}
                  onSubmitEditing={handleAddHashtag}
                />
                <TouchableOpacity style={styles.addTagBtn} onPress={handleAddHashtag}>
                  <Text style={styles.addTagBtnText}>Add</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.tagPillContainer}>
                {hashtags.map((tag) => (
                  <View key={tag} style={styles.tagPill}>
                    <Text style={styles.tagPillText}>#{tag}</Text>
                    <TouchableOpacity onPress={() => handleRemoveHashtag(tag)}>
                      <X size={12} color="#71717A" style={{ marginLeft: 4 }} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            </View>

            {/* Category */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>CATEGORY</Text>
              <View style={styles.categoryWrap}>
                {['comedy', 'music', 'dance', 'talent', 'general'].map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.categoryChoice, category === cat && styles.categoryChoiceActive]}
                    onPress={() => setCategory(cat)}
                  >
                    <Text
                      style={[
                        styles.categoryChoiceText,
                        category === cat && styles.categoryChoiceTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Arena Tournament Selector */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>ARENA TOURNAMENT (OPTIONAL)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                <TouchableOpacity
                  style={[styles.arenaChip, selectedArenaId === '' && styles.arenaChipActive]}
                  onPress={() => setSelectedArenaId('')}
                >
                  <Text style={[styles.arenaChipText, selectedArenaId === '' && styles.arenaChipTextActive]}>
                    Standard Feed (No Arena)
                  </Text>
                </TouchableOpacity>
                {competitions
                  .filter((c) => c.status === 'live')
                  .map((comp) => (
                    <TouchableOpacity
                      key={comp.id}
                      style={[styles.arenaChip, selectedArenaId === comp.id && styles.arenaChipActive]}
                      onPress={() => setSelectedArenaId(comp.id)}
                    >
                      <Text
                        style={[
                          styles.arenaChipText,
                          selectedArenaId === comp.id && styles.arenaChipTextActive,
                        ]}
                      >
                        {comp.title}
                      </Text>
                    </TouchableOpacity>
                  ))}
              </ScrollView>
            </View>

            {/* Action Buttons */}
            <View style={styles.actionsBox}>
              <TouchableOpacity
                style={styles.publishBtn}
                onPress={() => handlePublish(false)}
                disabled={isPublishing}
              >
                {isPublishing ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Check size={16} color="#FFFFFF" strokeWidth={3} style={{ marginRight: 6 }} />
                    <Text style={styles.publishBtnText}>Publish Post</Text>
                  </>
                )}
              </TouchableOpacity>

              <View style={styles.secondaryRow}>
                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={() => handlePublish(true)}
                  disabled={isPublishing}
                >
                  <Lock size={14} color="#71717A" style={{ marginRight: 4 }} />
                  <Text style={styles.secondaryBtnText}>Save Private</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.secondaryBtn}
                  onPress={handleSaveDraft}
                  disabled={isPublishing}
                >
                  <FileText size={14} color="#2563EB" style={{ marginRight: 4 }} />
                  <Text style={styles.secondaryBtnText}>Save Draft</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#09090B',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
    marginBottom: 10,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    paddingTop: 4,
  },
  modeTab: {
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  modeTabActive: {
    borderBottomColor: '#09090B',
  },
  modeTabText: {
    fontSize: 13,
    color: '#71717A',
    fontWeight: '600',
  },
  modeTabTextActive: {
    color: '#09090B',
    fontWeight: '700',
  },
  scrollBody: {
    padding: 16,
    paddingBottom: 40,
  },
  cameraWrapper: {
    height: 440,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#09090B',
  },
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  permTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  permDesc: {
    fontSize: 12,
    color: '#A1A1AA',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  permBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#2563EB',
  },
  permBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  cameraFrame: {
    flex: 1,
    position: 'relative',
  },
  flipBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerBadge: {
    position: 'absolute',
    top: 14,
    left: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  timerText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  shutterRow: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  shutterOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  shutterOuterRecording: {
    borderColor: '#EF4444',
  },
  shutterInner: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EF4444',
  },
  shutterInnerRecording: {
    width: 28,
    height: 28,
    borderRadius: 6,
  },
  uploadArea: {
    height: 320,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#E4E4E7',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#FAFAFA',
  },
  uploadCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  uploadTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 4,
  },
  uploadDesc: {
    fontSize: 12,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 16,
    maxWidth: 240,
  },
  chooseBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#2563EB',
  },
  chooseBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  formContainer: {
    gap: 16,
  },
  previewFrame: {
    height: 280,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#09090B',
    position: 'relative',
  },
  previewPlayer: {
    width: '100%',
    height: '100%',
  },
  discardBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.5,
  },
  captionInput: {
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
    color: '#09090B',
    textAlignVertical: 'top',
    minHeight: 70,
  },
  tagInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tagField: {
    flex: 1,
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 38,
    fontSize: 13,
    color: '#09090B',
  },
  addTagBtn: {
    paddingHorizontal: 14,
    height: 38,
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addTagBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  tagPillContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F4F5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
  },
  tagPillText: {
    fontSize: 11,
    color: '#18181B',
    fontWeight: '600',
  },
  categoryWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  categoryChoice: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F4F4F5',
  },
  categoryChoiceActive: {
    backgroundColor: '#09090B',
  },
  categoryChoiceText: {
    fontSize: 11,
    color: '#71717A',
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  categoryChoiceTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  arenaChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F4F4F5',
    marginRight: 8,
  },
  arenaChipActive: {
    backgroundColor: '#09090B',
  },
  arenaChipText: {
    fontSize: 11,
    color: '#71717A',
    fontWeight: '600',
  },
  arenaChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  actionsBox: {
    gap: 10,
    marginTop: 10,
  },
  publishBtn: {
    flexDirection: 'row',
    height: 44,
    backgroundColor: '#2563EB',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  publishBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    height: 38,
    backgroundColor: '#F4F4F5',
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#18181B',
  },
});
