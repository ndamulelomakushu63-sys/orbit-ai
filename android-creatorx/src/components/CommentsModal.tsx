import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { X, Send, Heart } from 'lucide-react-native';
import { VideoItem } from '../types';
import { useCreatorX } from '../services/creatorxState';

interface CommentsModalProps {
  visible: boolean;
  onClose: () => void;
  video: VideoItem | null;
}

export const CommentsModal: React.FC<CommentsModalProps> = ({
  visible,
  onClose,
  video,
}) => {
  const { getVideoComments, addComment } = useCreatorX();
  const [inputText, setInputText] = useState('');

  if (!video) return null;

  const comments = getVideoComments(video.id);

  const handleSubmit = () => {
    if (!inputText.trim()) return;
    addComment(video.id, inputText.trim());
    setInputText('');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetContainer}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>{comments.length} Comments</Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <X size={18} color="#71717A" />
            </TouchableOpacity>
          </View>

          {/* Comments List */}
          <FlatList
            data={comments}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No comments yet. Start the conversation!</Text>
              </View>
            }
            renderItem={({ item }) => (
              <View style={styles.commentRow}>
                <Image source={{ uri: item.user.avatarUrl }} style={styles.avatar} />
                <View style={styles.commentBody}>
                  <Text style={styles.username}>@{item.user.username}</Text>
                  <Text style={styles.commentText}>{item.text}</Text>
                  <Text style={styles.timeText}>{item.createdAt}</Text>
                </View>
                <TouchableOpacity style={styles.likeBtn}>
                  <Heart size={14} color="#A1A1AA" />
                  <Text style={styles.likeCount}>{item.likesCount || 0}</Text>
                </TouchableOpacity>
              </View>
            )}
          />

          {/* Input Box */}
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder="Add a comment..."
              placeholderTextColor="#A1A1AA"
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSubmit}
              returnKeyType="send"
            />
            <TouchableOpacity
              style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
              onPress={handleSubmit}
              disabled={!inputText.trim()}
            >
              <Send size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '68%',
    minHeight: '45%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  emptyContainer: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 12,
    color: '#A1A1AA',
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
    backgroundColor: '#F4F4F5',
  },
  commentBody: {
    flex: 1,
  },
  username: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 2,
  },
  commentText: {
    fontSize: 12,
    color: '#18181B',
    lineHeight: 16,
    marginBottom: 4,
  },
  timeText: {
    fontSize: 10,
    color: '#A1A1AA',
  },
  likeBtn: {
    alignItems: 'center',
    paddingLeft: 8,
  },
  likeCount: {
    fontSize: 10,
    color: '#A1A1AA',
    marginTop: 2,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#F4F4F5',
    borderRadius: 18,
    paddingHorizontal: 14,
    height: 36,
    fontSize: 12,
    color: '#09090B',
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
});
