import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  TextInput,
  Dimensions,
  Alert,
  Platform,
  Share,
} from 'react-native';
import { 
  Settings, 
  Play, 
  Lock, 
  Bookmark, 
  Heart, 
  Share2, 
  Edit3, 
  X, 
  Check, 
  BarChart3, 
  DollarSign, 
  LogOut 
} from 'lucide-react-native';
import { useCreatorX } from '../services/creatorxState';
import { supabase } from '../services/supabase';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_ITEM_SIZE = (SCREEN_WIDTH - 36) / 3;

export const ProfileScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { 
    currentUser, 
    updateProfile, 
    videos, 
    privateVideos, 
    likedVideoIds, 
    savedVideoIds 
  } = useCreatorX();

  const [activeTab, setActiveTab] = useState<'videos' | 'private' | 'saved' | 'liked'>('videos');

  // Modals
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [analyticsModalVisible, setAnalyticsModalVisible] = useState(false);
  const [monetizeModalVisible, setMonetizeModalVisible] = useState(false);
  const [authModalVisible, setAuthModalVisible] = useState(false);

  // Edit fields
  const [editName, setEditName] = useState(currentUser.displayName);
  const [editBio, setEditBio] = useState(currentUser.bio);
  const [editUsername, setEditUsername] = useState(currentUser.username);

  // Auth fields
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Filter video lists
  const myVideos = videos.filter((v) => v.creator.id === currentUser.id || v.creator.id === 'me');
  const savedVideos = videos.filter((v) => savedVideoIds.has(v.id));
  const likedVideos = videos.filter((v) => likedVideoIds.has(v.id));

  const displayList = 
    activeTab === 'videos' ? myVideos :
    activeTab === 'private' ? privateVideos :
    activeTab === 'saved' ? savedVideos : likedVideos;

  const totalLikes = myVideos.reduce((acc, v) => acc + v.likesCount, 0);

  const handleSaveProfile = () => {
    updateProfile({
      displayName: editName.trim() || currentUser.displayName,
      bio: editBio.trim() || currentUser.bio,
      username: editUsername.trim() || currentUser.username,
    });
    setEditModalVisible(false);
    Alert.alert('Profile Updated', 'Your profile details have been saved.');
  };

  const handleShareProfile = async () => {
    try {
      await Share.share({
        message: `Check out @${currentUser.username} on Creator X!\nhttps://creatorx.app/@${currentUser.username}`,
        title: `Creator X Profile — @${currentUser.username}`,
      });
    } catch {
      // dismissed
    }
  };

  const handleAuthSubmit = async (isSignUp: boolean) => {
    if (!authEmail.trim() || !authPassword.trim()) {
      Alert.alert('Required', 'Please enter your email and password.');
      return;
    }

    setAuthLoading(true);
    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email: authEmail.trim(),
          password: authPassword.trim(),
        });
        if (error) throw error;
        Alert.alert('Verification Sent', 'Please check your email for the confirmation link.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword.trim(),
        });
        if (error) throw error;
        Alert.alert('Success', 'Signed in to Creator X!');
      }
      setAuthModalVisible(false);
    } catch (err: any) {
      Alert.alert('Authentication Notice', err.message || 'Supabase authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.topBar}>
        <Text style={styles.topHandle}>@{currentUser.username}</Text>
        <TouchableOpacity
          style={styles.settingsBtn}
          onPress={() => setAuthModalVisible(true)}
        >
          <Settings size={20} color="#09090B" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {/* Profile Card / Header Info */}
        <View style={styles.profileHeader}>
          <Image source={{ uri: currentUser.avatarUrl }} style={styles.avatar} />
          <Text style={styles.displayName}>{currentUser.displayName}</Text>
          <Text style={styles.bioText}>{currentUser.bio}</Text>

          {/* Counts: Following | Followers | Likes */}
          <View style={styles.statsRow}>
            <View style={styles.statCol}>
              <Text style={styles.statNum}>{currentUser.followingCount}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statNum}>{currentUser.followersCount}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statCol}>
              <Text style={styles.statNum}>{totalLikes}</Text>
              <Text style={styles.statLabel}>Likes</Text>
            </View>
          </View>

          {/* Action Buttons: Edit Profile, Share Profile, Dashboard, Monetise */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.primaryActionBtn}
              onPress={() => {
                setEditName(currentUser.displayName);
                setEditBio(currentUser.bio);
                setEditUsername(currentUser.username);
                setEditModalVisible(true);
              }}
            >
              <Text style={styles.primaryActionText}>Edit Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryActionBtn} onPress={handleShareProfile}>
              <Share2 size={16} color="#09090B" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryActionBtn}
              onPress={() => setAnalyticsModalVisible(true)}
              title="Creator Dashboard"
            >
              <BarChart3 size={16} color="#09090B" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryActionBtn}
              onPress={() => setMonetizeModalVisible(true)}
              title="Monetisation"
            >
              <DollarSign size={16} color="#09090B" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Categories / Tabs Navigation — Black Text & Simple Underline */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'videos' && styles.tabBtnActive]}
            onPress={() => setActiveTab('videos')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'videos' && styles.tabBtnTextActive]}>
              Videos ({myVideos.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'private' && styles.tabBtnActive]}
            onPress={() => setActiveTab('private')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'private' && styles.tabBtnTextActive]}>
              Private ({privateVideos.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'saved' && styles.tabBtnActive]}
            onPress={() => setActiveTab('saved')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'saved' && styles.tabBtnTextActive]}>
              Saved ({savedVideos.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'liked' && styles.tabBtnActive]}
            onPress={() => setActiveTab('liked')}
          >
            <Text style={[styles.tabBtnText, activeTab === 'liked' && styles.tabBtnTextActive]}>
              Liked ({likedVideos.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Video Grid */}
        {displayList.length === 0 ? (
          <View style={styles.emptyGrid}>
            <Play size={32} color="#D4D4D8" style={{ marginBottom: 8 }} />
            <Text style={styles.emptyTitle}>No content in this section</Text>
            <Text style={styles.emptySubtitle}>
              {activeTab === 'videos'
                ? 'Create or record your first video to share with Creator X.'
                : 'Items saved or liked will appear here.'}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {displayList.map((item) => (
              <View key={item.id} style={styles.gridItem}>
                <Image source={{ uri: item.thumbnailUrl }} style={styles.gridThumb} />
                <View style={styles.gridItemOverlay}>
                  <Play size={10} color="#FFFFFF" fill="#FFFFFF" style={{ marginRight: 3 }} />
                  <Text style={styles.gridViewsCount}>{item.viewsCount}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={editModalVisible} animationType="slide" onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
              <X size={20} color="#09090B" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle}>Edit Profile</Text>
            <TouchableOpacity onPress={handleSaveProfile}>
              <Text style={styles.saveActionText}>Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.editGroup}>
              <Text style={styles.editLabel}>Display Name</Text>
              <TextInput
                style={styles.editInput}
                value={editName}
                onChangeText={setEditName}
                placeholder="Your name"
                placeholderTextColor="#A1A1AA"
              />
            </View>

            <View style={styles.editGroup}>
              <Text style={styles.editLabel}>Username (@)</Text>
              <TextInput
                style={styles.editInput}
                value={editUsername}
                onChangeText={setEditUsername}
                placeholder="username"
                placeholderTextColor="#A1A1AA"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.editGroup}>
              <Text style={styles.editLabel}>Bio</Text>
              <TextInput
                style={[styles.editInput, { height: 80, textAlignVertical: 'top' }]}
                value={editBio}
                onChangeText={setEditBio}
                placeholder="Tell the community about yourself..."
                placeholderTextColor="#A1A1AA"
                multiline
                numberOfLines={3}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Creator Dashboard Modal */}
      <Modal visible={analyticsModalVisible} animationType="slide" onRequestClose={() => setAnalyticsModalVisible(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setAnalyticsModalVisible(false)}>
              <X size={20} color="#09090B" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle}>Creator Dashboard</Text>
            <View style={{ width: 24 }} />
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.analyticsCard}>
              <Text style={styles.analyticsTitle}>Performance Overview</Text>
              <View style={styles.metricRow}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricVal}>{myVideos.reduce((a, b) => a + b.viewsCount, 0)}</Text>
                  <Text style={styles.metricKey}>Total Views</Text>
                </View>
                <View style={styles.metricItem}>
                  <Text style={styles.metricVal}>{totalLikes}</Text>
                  <Text style={styles.metricKey}>Total Likes</Text>
                </View>
                <View style={styles.metricItem}>
                  <Text style={styles.metricVal}>{myVideos.reduce((a, b) => a + b.commentsCount, 0)}</Text>
                  <Text style={styles.metricKey}>Comments</Text>
                </View>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Monetisation Modal */}
      <Modal visible={monetizeModalVisible} animationType="slide" onRequestClose={() => setMonetizeModalVisible(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setMonetizeModalVisible(false)}>
              <X size={20} color="#09090B" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle}>Creator Monetisation</Text>
            <View style={{ width: 24 }} />
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.analyticsCard}>
              <Text style={styles.analyticsTitle}>Earnings & Payouts</Text>
              <Text style={styles.monetizeSub}>
                Verified creators earn rewards from Arena competitions and community tips.
              </Text>
              <View style={styles.payoutStatusRow}>
                <Text style={styles.payoutStatusLabel}>Status:</Text>
                <Text style={styles.payoutStatusVal}>Eligible for Program</Text>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Supabase Auth Modal */}
      <Modal visible={authModalVisible} animationType="slide" onRequestClose={() => setAuthModalVisible(false)}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setAuthModalVisible(false)}>
              <X size={20} color="#09090B" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle}>Account & Supabase Auth</Text>
            <View style={{ width: 24 }} />
          </View>

          <ScrollView style={styles.modalBody}>
            <View style={styles.editGroup}>
              <Text style={styles.editLabel}>Email</Text>
              <TextInput
                style={styles.editInput}
                value={authEmail}
                onChangeText={setAuthEmail}
                placeholder="creator@example.com"
                placeholderTextColor="#A1A1AA"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.editGroup}>
              <Text style={styles.editLabel}>Password</Text>
              <TextInput
                style={styles.editInput}
                value={authPassword}
                onChangeText={setAuthPassword}
                placeholder="••••••••"
                placeholderTextColor="#A1A1AA"
                secureTextEntry
              />
            </View>

            <View style={{ gap: 10, marginTop: 16 }}>
              <TouchableOpacity
                style={styles.primaryAuthBtn}
                onPress={() => handleAuthSubmit(false)}
                disabled={authLoading}
              >
                <Text style={styles.primaryAuthBtnText}>Sign In</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryAuthBtn}
                onPress={() => handleAuthSubmit(true)}
                disabled={authLoading}
              >
                <Text style={styles.secondaryAuthBtnText}>Create Account (Sign Up)</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  topHandle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  settingsBtn: {
    padding: 4,
  },
  scrollBody: {
    paddingBottom: 40,
  },
  profileHeader: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 10,
    backgroundColor: '#F4F4F5',
  },
  displayName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#09090B',
    marginBottom: 4,
  },
  bioText: {
    fontSize: 12,
    color: '#71717A',
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 280,
    marginBottom: 14,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    marginBottom: 16,
  },
  statCol: {
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  statNum: {
    fontSize: 16,
    fontWeight: '800',
    color: '#09090B',
  },
  statLabel: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 16,
    backgroundColor: '#E4E4E7',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryActionBtn: {
    paddingHorizontal: 20,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F4F4F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryActionText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  secondaryActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F4F4F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    paddingHorizontal: 16,
    gap: 16,
  },
  tabBtn: {
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: '#09090B',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#71717A',
  },
  tabBtnTextActive: {
    color: '#09090B',
    fontWeight: '700',
  },
  emptyGrid: {
    paddingVertical: 40,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#71717A',
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  gridItem: {
    width: GRID_ITEM_SIZE,
    height: GRID_ITEM_SIZE * 1.35,
    backgroundColor: '#F4F4F5',
    position: 'relative',
    borderRadius: 4,
    overflow: 'hidden',
  },
  gridThumb: {
    width: '100%',
    height: '100%',
  },
  gridItemOverlay: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  gridViewsCount: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  modalHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
  },
  saveActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  modalBody: {
    padding: 16,
  },
  editGroup: {
    marginBottom: 16,
  },
  editLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  editInput: {
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
    color: '#09090B',
  },
  analyticsCard: {
    backgroundColor: '#F4F4F5',
    padding: 16,
    borderRadius: 12,
  },
  analyticsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#09090B',
    marginBottom: 8,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  metricItem: {
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: '800',
    color: '#2563EB',
  },
  metricKey: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
  },
  monetizeSub: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 17,
    marginBottom: 12,
  },
  payoutStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E4E4E7',
  },
  payoutStatusLabel: {
    fontSize: 12,
    color: '#71717A',
    fontWeight: '600',
  },
  payoutStatusVal: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '700',
  },
  primaryAuthBtn: {
    height: 42,
    backgroundColor: '#2563EB',
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryAuthBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryAuthBtn: {
    height: 42,
    backgroundColor: '#F4F4F5',
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryAuthBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#09090B',
  },
});
