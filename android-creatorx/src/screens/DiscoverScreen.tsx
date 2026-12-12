import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  Dimensions,
  Platform,
} from 'react-native';
import { Search, Play, ArrowRight, Check } from 'lucide-react-native';
import { useCreatorX } from '../services/creatorxState';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_ITEM_WIDTH = (SCREEN_WIDTH - 40) / 2;

const CATEGORIES = ['All', 'Comedy', 'Music', 'Dance', 'Talent', 'Action'];

export const DiscoverScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { videos, followingUserIds, toggleFollowUser } = useCreatorX();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Discover creators list
  const featuredCreators = [
    {
      id: 'c-1',
      displayName: 'Kai Vance',
      username: 'dancer_kai',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80',
      bio: 'Urban street choreography & breaking.',
      followers: '14.2K',
    },
    {
      id: 'c-2',
      displayName: 'Elena Rostova',
      username: 'acoustic_elena',
      avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
      bio: 'Raw vocals & acoustic guitar sessions.',
      followers: '28.9K',
    },
    {
      id: 'c-3',
      displayName: 'Marcus Brody',
      username: 'marcus_laughs',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
      bio: 'Daily observational sketches & roasts.',
      followers: '67.3K',
    },
  ];

  const filteredVideos = videos.filter((v) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !searchQuery.trim() ||
      v.caption.toLowerCase().includes(q) ||
      v.creator.username.toLowerCase().includes(q) ||
      v.hashtags.some((t) => t.toLowerCase().includes(q));

    if (selectedCategory === 'All') return matchesSearch;
    return (
      matchesSearch &&
      (v.category?.toLowerCase() === selectedCategory.toLowerCase() ||
        v.hashtags.some((t) => t.toLowerCase().includes(selectedCategory.toLowerCase())))
    );
  });

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Community</Text>
        <Text style={styles.subtitle}>Discover rising creators and trending community drops.</Text>

        {/* Clean Search Field */}
        <View style={styles.searchField}>
          <Search size={16} color="#71717A" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search creators, keywords..."
            placeholderTextColor="#A1A1AA"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {/* Categories Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}
        >
          {CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <TouchableOpacity
                key={cat}
                style={[styles.categoryChip, isSelected && styles.categoryChipActive]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text style={[styles.categoryChipText, isSelected && styles.categoryChipTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {/* Creator Discovery Section (Unboxed) */}
        {!searchQuery.trim() && (
          <View style={styles.creatorsSection}>
            <Text style={styles.sectionHeading}>CREATORS TO FOLLOW</Text>
            {featuredCreators.map((creator) => {
              const isFollowing = followingUserIds.has(creator.id);
              return (
                <View key={creator.id} style={styles.creatorRow}>
                  <Image source={{ uri: creator.avatarUrl }} style={styles.creatorAvatar} />
                  <View style={styles.creatorDetails}>
                    <Text style={styles.creatorName}>{creator.displayName}</Text>
                    <Text style={styles.creatorHandle}>@{creator.username} · {creator.followers} followers</Text>
                    <Text style={styles.creatorBio} numberOfLines={1}>{creator.bio}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.followBtn, isFollowing && styles.followBtnActive]}
                    onPress={() => toggleFollowUser(creator.id)}
                  >
                    {isFollowing ? (
                      <Text style={styles.followBtnTextActive}>Following</Text>
                    ) : (
                      <Text style={styles.followBtnText}>Follow</Text>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        {/* Link to Arena */}
        <TouchableOpacity
          style={styles.arenaBanner}
          onPress={() => navigation?.navigate?.('Arena')}
          activeOpacity={0.8}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.arenaBannerTitle}>Creator X Arena</Text>
            <Text style={styles.arenaBannerDesc}>Vote in active tournaments or submit your entry.</Text>
          </View>
          <ArrowRight size={16} color="#2563EB" />
        </TouchableOpacity>

        {/* Video Grid */}
        <Text style={styles.sectionHeading}>COMMUNITY VIDEOS</Text>
        <View style={styles.videoGrid}>
          {filteredVideos.map((video) => (
            <TouchableOpacity
              key={video.id}
              style={styles.gridCard}
              activeOpacity={0.85}
              onPress={() => navigation?.navigate?.('Home')}
            >
              <Image source={{ uri: video.thumbnailUrl }} style={styles.gridThumb} />
              <View style={styles.gridOverlay}>
                <View style={styles.viewsBadge}>
                  <Play size={10} color="#FFFFFF" fill="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.viewsText}>{video.viewsCount}</Text>
                </View>
              </View>
              <Text style={styles.gridCaption} numberOfLines={1}>
                {video.caption}
              </Text>
              <Text style={styles.gridHandle}>@{video.creator.username}</Text>
            </TouchableOpacity>
          ))}
        </View>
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
    marginBottom: 12,
  },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 38,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#09090B',
    paddingVertical: 0,
  },
  categoryRow: {
    gap: 8,
    paddingVertical: 2,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F4F4F5',
  },
  categoryChipActive: {
    backgroundColor: '#09090B',
  },
  categoryChipText: {
    fontSize: 12,
    color: '#71717A',
    fontWeight: '500',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scrollBody: {
    padding: 16,
    paddingBottom: 30,
  },
  creatorsSection: {
    marginBottom: 20,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  creatorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  creatorDetails: {
    flex: 1,
  },
  creatorName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
  },
  creatorHandle: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 1,
  },
  creatorBio: {
    fontSize: 11,
    color: '#A1A1AA',
    marginTop: 2,
  },
  followBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#2563EB',
  },
  followBtnActive: {
    backgroundColor: '#F4F4F5',
  },
  followBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  followBtnTextActive: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
  },
  arenaBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#F4F4F5',
    borderRadius: 10,
    marginBottom: 20,
  },
  arenaBannerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
  },
  arenaBannerDesc: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 2,
  },
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  gridCard: {
    width: GRID_ITEM_WIDTH,
    marginBottom: 12,
  },
  gridThumb: {
    width: '100%',
    height: GRID_ITEM_WIDTH * 1.4,
    borderRadius: 8,
    backgroundColor: '#F4F4F5',
  },
  gridOverlay: {
    position: 'absolute',
    top: 6,
    left: 6,
  },
  viewsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  viewsText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  gridCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: '#09090B',
    marginTop: 6,
  },
  gridHandle: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 1,
  },
});
