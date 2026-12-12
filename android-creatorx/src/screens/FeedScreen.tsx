import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  FlatList,
  TouchableOpacity,
  Image,
  Share,
  Platform,
  ViewToken,
  Modal,
  TextInput,
  ScrollView,
  StatusBar,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { 
  Heart, 
  MessageCircle, 
  Share2, 
  Volume2, 
  VolumeX, 
  Bookmark,
  Search, 
  User,
  X, 
  ArrowLeft,
  Music,
  Check
} from 'lucide-react-native';
import { useCreatorX } from '../services/creatorxState';
import { VideoItem } from '../types';
import { CommentsModal } from '../components/CommentsModal';
import { ProfileScreen } from './ProfileScreen';

const { width: WINDOW_WIDTH, height: WINDOW_HEIGHT } = Dimensions.get('window');

interface FeedItemProps {
  item: VideoItem;
  isActive: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenComments: (video: VideoItem) => void;
}

const FeedItem: React.FC<FeedItemProps> = ({
  item,
  isActive,
  isMuted,
  onToggleMute,
  onOpenComments,
}) => {
  const { likedVideoIds, savedVideoIds, followingUserIds, toggleLikeVideo, toggleSaveVideo, toggleFollowUser } = useCreatorX();
  const videoRef = useRef<Video>(null);
  const [isPlaying, setIsPlaying] = useState(true);

  const isLiked = likedVideoIds.has(item.id);
  const isSaved = savedVideoIds.has(item.id);
  const isFollowing = followingUserIds.has(item.creator.id);

  const handlePlayPause = () => {
    if (isPlaying) {
      videoRef.current?.pauseAsync();
      setIsPlaying(false);
    } else {
      videoRef.current?.playAsync();
      setIsPlaying(true);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Watch @${item.creator.username}'s video on Creator X: "${item.caption}"\n${item.videoUrl}`,
        title: `Creator X — @${item.creator.username}`,
      });
    } catch {
      // dismissed
    }
  };

  return (
    <View style={styles.videoContainer}>
      <TouchableOpacity
        activeOpacity={1}
        style={styles.touchArea}
        onPress={handlePlayPause}
      >
        <Video
          ref={videoRef}
          style={styles.videoPlayer}
          source={{ uri: item.videoUrl }}
          resizeMode={ResizeMode.COVER}
          isLooping
          shouldPlay={isActive && isPlaying}
          isMuted={isMuted}
        />
      </TouchableOpacity>

      {/* Mute Button (Floating) */}
      <TouchableOpacity
        style={styles.muteButton}
        onPress={onToggleMute}
        activeOpacity={0.7}
      >
        {isMuted ? <VolumeX size={18} color="#FFFFFF" /> : <Volume2 size={18} color="#FFFFFF" />}
      </TouchableOpacity>

      {/* Right Interaction Bar */}
      <View style={styles.interactionBar}>
        {/* Creator Avatar & Follow Button */}
        <View style={styles.avatarWrapper}>
          <Image source={{ uri: item.creator.avatarUrl }} style={styles.creatorAvatar} />
          <TouchableOpacity
            style={[styles.followPlusBtn, isFollowing && styles.followPlusBtnActive]}
            onPress={() => toggleFollowUser(item.creator.id)}
          >
            {isFollowing ? (
              <Check size={12} color="#FFFFFF" strokeWidth={3} />
            ) : (
              <Text style={styles.plusSign}>+</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Like */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => toggleLikeVideo(item.id)}
          activeOpacity={0.7}
        >
          <Heart
            size={28}
            color={isLiked ? '#2563EB' : '#FFFFFF'}
            fill={isLiked ? '#2563EB' : 'transparent'}
          />
          <Text style={styles.actionCount}>{item.likesCount}</Text>
        </TouchableOpacity>

        {/* Comments */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => onOpenComments(item)}
          activeOpacity={0.7}
        >
          <MessageCircle size={28} color="#FFFFFF" />
          <Text style={styles.actionCount}>{item.commentsCount}</Text>
        </TouchableOpacity>

        {/* Save / Bookmark */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => toggleSaveVideo(item.id)}
          activeOpacity={0.7}
        >
          <Bookmark
            size={28}
            color={isSaved ? '#2563EB' : '#FFFFFF'}
            fill={isSaved ? '#2563EB' : 'transparent'}
          />
          <Text style={styles.actionCount}>{isSaved ? 'Saved' : 'Save'}</Text>
        </TouchableOpacity>

        {/* Share */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={handleShare}
          activeOpacity={0.7}
        >
          <Share2 size={26} color="#FFFFFF" />
          <Text style={styles.actionCount}>{item.sharesCount}</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom Metadata Overlay */}
      <View style={styles.metaOverlay}>
        <Text style={styles.creatorName}>@{item.creator.username}</Text>
        <Text style={styles.caption} numberOfLines={2}>
          {item.caption}
        </Text>

        {/* Clean tags */}
        <View style={styles.tagRow}>
          {item.hashtags.map((tag) => (
            <Text key={tag} style={styles.tagText}>
              #{tag}{' '}
            </Text>
          ))}
        </View>

        {/* Audio Track */}
        <View style={styles.soundRow}>
          <Music size={12} color="#E4E4E7" style={{ marginRight: 6 }} />
          <Text style={styles.soundText} numberOfLines={1}>
            {item.soundTitle || 'Original Sound'}
          </Text>
        </View>
      </View>
    </View>
  );
};

export const FeedScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { videos, isMuted, toggleMute, currentUser } = useCreatorX();
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [selectedCommentsVideo, setSelectedCommentsVideo] = useState<VideoItem | null>(null);

  // Search Modal
  const [searchModalVisible, setSearchModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<'Top' | 'Videos' | 'Photos' | 'Users' | 'Sounds' | 'Arena'>('Top');
  const [recentSearches, setRecentSearches] = useState(['streetdance', 'mayavocals', 'comedy']);

  // Profile Modal
  const [profileModalVisible, setProfileModalVisible] = useState(false);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems.length > 0 && viewableItems[0].index !== null) {
      setActiveVideoIndex(viewableItems[0].index);
    }
  }).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 70,
  }).current;

  const searchCategories = ['Top', 'Videos', 'Photos', 'Users', 'Sounds', 'Arena'] as const;

  const filteredSearchResults = videos.filter((v) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      v.caption.toLowerCase().includes(q) ||
      v.creator.username.toLowerCase().includes(q) ||
      v.creator.displayName.toLowerCase().includes(q) ||
      v.hashtags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Top Floating App Bar */}
      <View style={styles.topAppBar}>
        <Text style={styles.brandTitle}>
          CREATOR <Text style={styles.brandRed}>X</Text>
        </Text>

        <View style={styles.topRightActions}>
          <TouchableOpacity
            style={styles.iconCircle}
            onPress={() => setSearchModalVisible(true)}
            activeOpacity={0.7}
          >
            <Search size={18} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconCircle}
            onPress={() => setProfileModalVisible(true)}
            activeOpacity={0.7}
          >
            <User size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Vertical Video Paging Feed */}
      <FlatList
        data={videos}
        keyExtractor={(item) => item.id}
        renderItem={({ item, index }) => (
          <FeedItem
            item={item}
            isActive={index === activeVideoIndex}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            onOpenComments={(v) => setSelectedCommentsVideo(v)}
          />
        )}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={WINDOW_HEIGHT}
        snapToAlignment="start"
        decelerationRate="fast"
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        initialNumToRender={2}
        maxToRenderPerBatch={3}
        windowSize={3}
      />

      {/* Comments Drawer Modal */}
      {selectedCommentsVideo && (
        <CommentsModal
          visible={!!selectedCommentsVideo}
          video={selectedCommentsVideo}
          onClose={() => setSelectedCommentsVideo(null)}
        />
      )}

      {/* Search Modal (Reference Screen Pattern) */}
      <Modal
        visible={searchModalVisible}
        animationType="slide"
        onRequestClose={() => setSearchModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          {/* Top Search Bar */}
          <View style={styles.searchHeader}>
            <TouchableOpacity
              onPress={() => setSearchModalVisible(false)}
              style={styles.backBtn}
            >
              <ArrowLeft size={20} color="#09090B" />
            </TouchableOpacity>

            <View style={styles.searchField}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search creators, videos, sounds..."
                placeholderTextColor="#A1A1AA"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <X size={16} color="#71717A" />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity onPress={() => {}}>
              <Text style={styles.searchTextAction}>Search</Text>
            </TouchableOpacity>
          </View>

          {/* Categories Bar */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            {searchCategories.map((cat) => {
              const isActive = searchCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.categoryTab, isActive && styles.categoryTabActive]}
                  onPress={() => setSearchCategory(cat)}
                >
                  <Text style={[styles.categoryTabText, isActive && styles.categoryTabTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Pre-Search: Recent & You May Like */}
          {!searchQuery.trim() ? (
            <ScrollView style={styles.searchBody}>
              {recentSearches.length > 0 && (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>RECENT</Text>
                    <TouchableOpacity onPress={() => setRecentSearches([])}>
                      <Text style={styles.clearAllText}>Clear all</Text>
                    </TouchableOpacity>
                  </View>
                  {recentSearches.map((term) => (
                    <TouchableOpacity
                      key={term}
                      style={styles.recentRow}
                      onPress={() => setSearchQuery(term)}
                    >
                      <Text style={styles.recentText}>{term}</Text>
                      <TouchableOpacity
                        onPress={() => setRecentSearches((prev) => prev.filter((t) => t !== term))}
                      >
                        <X size={14} color="#A1A1AA" />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>YOU MAY LIKE</Text>
                {['#streetdance', '#acousticvoice', '#creatorx', '@dancer_kai', 'Star Search Invitational'].map(
                  (rec) => (
                    <TouchableOpacity
                      key={rec}
                      style={styles.recentRow}
                      onPress={() => setSearchQuery(rec.replace(/^[@#]/, ''))}
                    >
                      <Text style={styles.recentText}>{rec}</Text>
                    </TouchableOpacity>
                  )
                )}
              </View>
            </ScrollView>
          ) : (
            /* Search Results */
            <FlatList
              data={filteredSearchResults}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.resultsList}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.resultItem}
                  onPress={() => setSearchModalVisible(false)}
                >
                  <Image source={{ uri: item.thumbnailUrl }} style={styles.resultThumb} />
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultCreator}>@{item.creator.username}</Text>
                    <Text style={styles.resultCaption} numberOfLines={2}>
                      {item.caption}
                    </Text>
                    <Text style={styles.resultViews}>{item.viewsCount} views</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </Modal>

      {/* Profile Modal */}
      <Modal
        visible={profileModalVisible}
        animationType="slide"
        onRequestClose={() => setProfileModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: '#FFFFFF' }}>
          <View style={styles.profileModalHeader}>
            <TouchableOpacity onPress={() => setProfileModalVisible(false)} style={styles.backBtn}>
              <ArrowLeft size={20} color="#09090B" />
            </TouchableOpacity>
            <Text style={styles.profileModalTitle}>Account</Text>
            <View style={{ width: 24 }} />
          </View>
          <ProfileScreen />
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  videoContainer: {
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    backgroundColor: '#000000',
    position: 'relative',
  },
  touchArea: {
    width: '100%',
    height: '100%',
  },
  videoPlayer: {
    width: '100%',
    height: '100%',
  },
  topAppBar: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 44 : 28,
    left: 16,
    right: 16,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 1,
  },
  brandRed: {
    color: '#EF4444',
    fontWeight: '900',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  muteButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 90 : 70,
    right: 16,
    zIndex: 15,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  interactionBar: {
    position: 'absolute',
    bottom: 90,
    right: 12,
    zIndex: 10,
    alignItems: 'center',
    gap: 16,
  },
  avatarWrapper: {
    position: 'relative',
    marginBottom: 6,
  },
  creatorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  followPlusBtn: {
    position: 'absolute',
    bottom: -6,
    alignSelf: 'center',
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  followPlusBtnActive: {
    backgroundColor: '#18181B',
  },
  plusSign: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginTop: -2,
  },
  actionBtn: {
    alignItems: 'center',
  },
  actionCount: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 3,
  },
  metaOverlay: {
    position: 'absolute',
    bottom: 30,
    left: 16,
    right: 76,
    zIndex: 10,
  },
  creatorName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  caption: {
    fontSize: 13,
    color: '#F4F4F5',
    lineHeight: 18,
    marginBottom: 6,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 6,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  soundRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  soundText: {
    fontSize: 11,
    color: '#E4E4E7',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F4F4F5',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 38,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#09090B',
    paddingVertical: 0,
  },
  searchTextAction: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2563EB',
  },
  categoryScroll: {
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  categoryTab: {
    paddingVertical: 10,
    marginRight: 20,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  categoryTabActive: {
    borderBottomColor: '#09090B',
  },
  categoryTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#71717A',
  },
  categoryTabTextActive: {
    color: '#09090B',
    fontWeight: '700',
  },
  searchBody: {
    flex: 1,
    padding: 16,
  },
  sectionBlock: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    letterSpacing: 0.5,
  },
  clearAllText: {
    fontSize: 11,
    color: '#2563EB',
    fontWeight: '600',
  },
  recentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  recentText: {
    fontSize: 13,
    color: '#18181B',
  },
  resultsList: {
    padding: 16,
  },
  resultItem: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  resultThumb: {
    width: 68,
    height: 96,
    borderRadius: 8,
    backgroundColor: '#F4F4F5',
  },
  resultInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  resultCreator: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 3,
  },
  resultCaption: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 16,
    marginBottom: 4,
  },
  resultViews: {
    fontSize: 10,
    color: '#A1A1AA',
  },
  profileModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  profileModalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#09090B',
  },
});
