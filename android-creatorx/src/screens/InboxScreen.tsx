import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  Platform,
} from 'react-native';
import { 
  ArrowLeft, 
  Send, 
  Search, 
  X, 
  Plus, 
  Check, 
  MessageSquare,
  Bell
} from 'lucide-react-native';
import { useCreatorX } from '../services/creatorxState';
import { DirectMessage } from '../types';

export const InboxScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { directMessages, sendDirectMessage, notifications, markNotificationsRead } = useCreatorX();
  const [section, setSection] = useState<'messages' | 'activity' | 'requests'>('messages');
  const [activeChatRecipientId, setActiveChatRecipientId] = useState<string | null>(null);
  const [chatInputText, setChatInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditingThought, setIsEditingThought] = useState(false);
  const [thoughtInput, setThoughtInput] = useState('');
  const [savedThought, setSavedThought] = useState('Creating something new today...');

  // Message Requests state
  const [messageRequests, setMessageRequests] = useState([
    {
      id: 'req-1',
      senderId: 'c-5',
      senderName: 'Zack Miller',
      senderUsername: 'zack_poppin',
      senderAvatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&q=80',
      text: 'Hey! Loved your choreography video. Are you interested in a collaborative Arena entry?',
      sentAt: 'Yesterday',
    },
  ]);

  const activeChatPartner = directMessages.find((m) => m.conversationId === activeChatRecipientId);

  const activeChatMessages = activeChatRecipientId
    ? directMessages.filter((m) => m.conversationId === activeChatRecipientId)
    : [];

  const handleSendMessage = () => {
    if (!chatInputText.trim() || !activeChatRecipientId) return;
    sendDirectMessage(activeChatRecipientId, chatInputText.trim());
    setChatInputText('');
  };

  const handleAcceptRequest = (req: typeof messageRequests[0]) => {
    setMessageRequests((prev) => prev.filter((r) => r.id !== req.id));
    sendDirectMessage(req.senderId, 'Accepted your message request!');
    setActiveChatRecipientId(req.senderId);
    setSection('messages');
  };

  const handleDeclineRequest = (id: string) => {
    setMessageRequests((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        {activeChatRecipientId ? (
          <View style={styles.chatHeaderRow}>
            <TouchableOpacity
              onPress={() => setActiveChatRecipientId(null)}
              style={styles.backBtn}
            >
              <ArrowLeft size={20} color="#09090B" />
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={styles.chatPartnerName}>
                {activeChatPartner?.senderName || 'Direct Message'}
              </Text>
              <Text style={styles.chatPartnerStatus}>Active now</Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.titleRow}>
              <View style={styles.titleWithStatus}>
                <Text style={styles.title}>INBOX</Text>
                <View style={styles.onlineBadge}>
                  <View style={styles.onlineDot} />
                  <Text style={styles.onlineText}>Active now</Text>
                </View>
              </View>
            </View>

            {/* Navigation Tabs */}
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tabBtn, section === 'messages' && styles.tabBtnActive]}
                onPress={() => setSection('messages')}
              >
                <Text style={[styles.tabText, section === 'messages' && styles.tabTextActive]}>
                  Messages
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBtn, section === 'activity' && styles.tabBtnActive]}
                onPress={() => {
                  setSection('activity');
                  markNotificationsRead();
                }}
              >
                <Text style={[styles.tabText, section === 'activity' && styles.tabTextActive]}>
                  Activity
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBtn, section === 'requests' && styles.tabBtnActive]}
                onPress={() => setSection('requests')}
              >
                <Text style={[styles.tabText, section === 'requests' && styles.tabTextActive]}>
                  Requests {messageRequests.length > 0 ? `(${messageRequests.length})` : ''}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      {/* Main Body */}
      {activeChatRecipientId ? (
        /* Active 1-on-1 Chat Stream */
        <View style={styles.chatWrapper}>
          <ScrollView
            style={styles.chatScroll}
            contentContainerStyle={styles.chatContent}
            showsVerticalScrollIndicator={false}
          >
            {activeChatMessages.map((msg) => {
              const isMe = msg.senderId === 'me';
              return (
                <View
                  key={msg.id}
                  style={[styles.messageBubbleWrap, isMe ? styles.bubbleRight : styles.bubbleLeft]}
                >
                  <View style={[styles.messageBubble, isMe ? styles.bubbleMe : styles.bubbleOther]}>
                    <Text style={[styles.bubbleText, isMe ? styles.bubbleTextMe : styles.bubbleTextOther]}>
                      {msg.text}
                    </Text>
                  </View>
                  <Text style={styles.sentTime}>{msg.sentAt}</Text>
                </View>
              );
            })}
          </ScrollView>

          {/* Chat Input Bar */}
          <View style={styles.chatInputBar}>
            <TextInput
              style={styles.chatInput}
              placeholder="Message..."
              placeholderTextColor="#A1A1AA"
              value={chatInputText}
              onChangeText={setChatInputText}
            />
            <TouchableOpacity
              style={[styles.sendBtn, !chatInputText.trim() && styles.sendBtnDisabled]}
              onPress={handleSendMessage}
              disabled={!chatInputText.trim()}
            >
              <Send size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Share a thought / status prompt */}
          <View style={styles.thoughtBox}>
            {isEditingThought ? (
              <View style={styles.thoughtEditRow}>
                <TextInput
                  style={styles.thoughtInput}
                  value={thoughtInput}
                  onChangeText={setThoughtInput}
                  placeholder="What's on your mind today?"
                  placeholderTextColor="#A1A1AA"
                  autoFocus
                />
                <TouchableOpacity
                  style={styles.saveThoughtBtn}
                  onPress={() => {
                    if (thoughtInput.trim()) setSavedThought(thoughtInput.trim());
                    setIsEditingThought(false);
                  }}
                >
                  <Text style={styles.saveThoughtBtnText}>Save</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.thoughtDisplayRow}
                onPress={() => {
                  setThoughtInput(savedThought);
                  setIsEditingThought(true);
                }}
              >
                <Text style={styles.thoughtLabel}>Status:</Text>
                <Text style={styles.thoughtText} numberOfLines={1}>
                  "{savedThought}"
                </Text>
                <Text style={styles.thoughtAction}>Update</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* SECTION 1: MESSAGES LIST */}
          {section === 'messages' && (
            <View style={styles.messagesList}>
              {directMessages.length === 0 ? (
                <View style={styles.emptyNotice}>
                  <Text style={styles.emptyNoticeTitle}>No messages yet</Text>
                  <Text style={styles.emptyNoticeSub}>Start conversations with creators from their profiles.</Text>
                </View>
              ) : (
                directMessages.map((msg) => (
                  <TouchableOpacity
                    key={msg.id}
                    style={styles.convoRow}
                    onPress={() => setActiveChatRecipientId(msg.conversationId)}
                  >
                    <Image source={{ uri: msg.senderAvatar }} style={styles.convoAvatar} />
                    <View style={styles.convoDetails}>
                      <View style={styles.convoTop}>
                        <Text style={styles.convoName}>{msg.senderName}</Text>
                        <Text style={styles.convoTime}>{msg.sentAt}</Text>
                      </View>
                      <Text style={styles.convoSnippet} numberOfLines={1}>
                        {msg.text}
                      </Text>
                    </View>
                    {msg.unread && <View style={styles.unreadDot} />}
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {/* SECTION 2: ACTIVITY / NOTIFICATIONS */}
          {section === 'activity' && (
            <View style={styles.activityList}>
              {notifications.map((item) => (
                <View key={item.id} style={styles.activityRow}>
                  <View style={styles.activityInfo}>
                    <View style={styles.activityTop}>
                      <Text style={styles.activityTitle}>{item.title}</Text>
                      <Text style={styles.activityTime}>{item.time}</Text>
                    </View>
                    <Text style={styles.activityDesc}>{item.desc}</Text>
                  </View>
                  {item.unread && <View style={styles.unreadDot} />}
                </View>
              ))}
            </View>
          )}

          {/* SECTION 3: MESSAGE REQUESTS */}
          {section === 'requests' && (
            <View style={styles.requestsList}>
              <Text style={styles.requestsNotice}>
                Messages from people you don't follow. They won't know you read their message until you accept.
              </Text>
              {messageRequests.length === 0 ? (
                <View style={styles.emptyNotice}>
                  <Text style={styles.emptyNoticeTitle}>No pending requests</Text>
                </View>
              ) : (
                messageRequests.map((req) => (
                  <View key={req.id} style={styles.requestItem}>
                    <View style={styles.requestHeader}>
                      <Image source={{ uri: req.senderAvatar }} style={styles.convoAvatar} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.convoName}>{req.senderName}</Text>
                        <Text style={styles.requestHandle}>@{req.senderUsername} · {req.sentAt}</Text>
                      </View>
                    </View>
                    <Text style={styles.requestText}>"{req.text}"</Text>
                    <View style={styles.requestActions}>
                      <TouchableOpacity
                        style={styles.acceptBtn}
                        onPress={() => handleAcceptRequest(req)}
                      >
                        <Text style={styles.acceptBtnText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.declineBtn}
                        onPress={() => handleDeclineRequest(req.id)}
                      >
                        <Text style={styles.declineBtnText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>
          )}
        </ScrollView>
      )}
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titleWithStatus: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#09090B',
    letterSpacing: -0.5,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  onlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2563EB',
  },
  onlineText: {
    fontSize: 11,
    color: '#71717A',
    fontWeight: '500',
  },
  tabRow: {
    flexDirection: 'row',
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    paddingTop: 4,
  },
  tabBtn: {
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: '#09090B',
  },
  tabText: {
    fontSize: 13,
    color: '#71717A',
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#09090B',
    fontWeight: '700',
  },
  scrollBody: {
    padding: 16,
    paddingBottom: 30,
  },
  thoughtBox: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    marginBottom: 12,
  },
  thoughtDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  thoughtLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#71717A',
    textTransform: 'uppercase',
  },
  thoughtText: {
    flex: 1,
    fontSize: 12,
    color: '#18181B',
    fontStyle: 'italic',
  },
  thoughtAction: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2563EB',
  },
  thoughtEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  thoughtInput: {
    flex: 1,
    backgroundColor: '#F4F4F5',
    borderRadius: 6,
    paddingHorizontal: 10,
    height: 34,
    fontSize: 12,
    color: '#09090B',
  },
  saveThoughtBtn: {
    paddingHorizontal: 12,
    height: 34,
    backgroundColor: '#2563EB',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveThoughtBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  messagesList: {
    gap: 4,
  },
  convoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  convoAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: 12,
  },
  convoDetails: {
    flex: 1,
  },
  convoTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  convoName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
  },
  convoTime: {
    fontSize: 10,
    color: '#A1A1AA',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  convoSnippet: {
    fontSize: 12,
    color: '#71717A',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2563EB',
    marginLeft: 8,
  },
  activityList: {
    gap: 8,
  },
  activityRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  activityInfo: {
    flex: 1,
  },
  activityTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 2,
  },
  activityTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  activityTime: {
    fontSize: 10,
    color: '#A1A1AA',
  },
  activityDesc: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 16,
  },
  requestsList: {
    gap: 12,
  },
  requestsNotice: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 16,
    marginBottom: 8,
  },
  requestItem: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    gap: 8,
  },
  requestHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  requestHandle: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 1,
  },
  requestText: {
    fontSize: 12,
    color: '#18181B',
    lineHeight: 17,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  acceptBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#2563EB',
  },
  acceptBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  declineBtn: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#F4F4F5',
  },
  declineBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
  },
  emptyNotice: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyNoticeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 4,
  },
  emptyNoticeSub: {
    fontSize: 12,
    color: '#71717A',
  },
  chatHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    padding: 4,
  },
  chatPartnerName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
  },
  chatPartnerStatus: {
    fontSize: 10,
    color: '#2563EB',
    fontWeight: '600',
  },
  chatWrapper: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    padding: 16,
    gap: 12,
  },
  messageBubbleWrap: {
    maxWidth: '80%',
  },
  bubbleRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  bubbleLeft: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  messageBubble: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
  },
  bubbleMe: {
    backgroundColor: '#2563EB',
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: '#F4F4F5',
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 12,
    lineHeight: 17,
  },
  bubbleTextMe: {
    color: '#FFFFFF',
  },
  bubbleTextOther: {
    color: '#09090B',
  },
  sentTime: {
    fontSize: 9,
    color: '#A1A1AA',
    marginTop: 3,
  },
  chatInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  chatInput: {
    flex: 1,
    backgroundColor: '#F4F4F5',
    borderRadius: 20,
    paddingHorizontal: 14,
    height: 38,
    fontSize: 12,
    color: '#09090B',
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.4,
  },
});
