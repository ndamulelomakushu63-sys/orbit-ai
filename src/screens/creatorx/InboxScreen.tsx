import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  Send, 
  Search,
  X,
  ExternalLink,
  Plus,
  Check,
  MessageSquare,
  Flag
} from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { SignedOutWelcomeView } from '../../components/creatorx/SignedOutWelcomeView';

export const InboxScreen: React.FC = () => {
  const { 
    currentUser, 
    creators, 
    competitions,
    directMessages, 
    sendDirectMessage, 
    markDirectMessagesRead,
    setCurrentTab, 
    setSelectedCompetitionId,
    setViewingCreatorId,
    activeDirectChatId,
    setActiveDirectChatId,
    privacySettings,
    openAuthModal,
    recentAccounts,
    removeRecentAccount,
    blockedUsers,
    setActiveReportTarget,
    requestedInboxSection,
    setRequestedInboxSection
  } = useCreatorX();

  const isAuthenticated = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));

  useEffect(() => {
    if (activeDirectChatId) {
      markDirectMessagesRead(activeDirectChatId);
    }
  }, [activeDirectChatId, markDirectMessagesRead]);

  // Top Section: 'messages' | 'activity' | 'requests'
  const [section, setSection] = useState<'messages' | 'activity' | 'requests'>(
    requestedInboxSection || 'messages'
  );

  useEffect(() => {
    if (requestedInboxSection) {
      setSection(requestedInboxSection);
      setRequestedInboxSection(null);
    }
  }, [requestedInboxSection, setRequestedInboxSection]);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchInput, setShowSearchInput] = useState(false);

  // Status / "Share a thought" state (persisted in localStorage)
  const [userStatusThought, setUserStatusThought] = useState('');
  const [isEditingThought, setIsEditingThought] = useState(false);
  const [savedThought, setSavedThought] = useState<string>(() => {
    try {
      return localStorage.getItem('creatorx_inbox_thought') || '';
    } catch {
      return '';
    }
  });

  // Chat conversation state
  const [chatInputText, setChatInputText] = useState('');
  const [isStartingNewChat, setIsStartingNewChat] = useState(false);
  const [creatorPickerQuery, setCreatorPickerQuery] = useState('');

  // Message Requests state (persisted, starts empty — no fake request)
  const [messageRequests, setMessageRequests] = useState<Array<{
    id: string;
    senderId: string;
    senderName: string;
    senderUsername: string;
    senderAvatar: string;
    text: string;
    sentAt: string;
  }>>(() => {
    try {
      const raw = localStorage.getItem('creatorx_message_requests');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('creatorx_message_requests', JSON.stringify(messageRequests));
    } catch {}
  }, [messageRequests]);

  // Notifications / Activity (derived from live Arena competitions + persisted read IDs)
  const [activityFilter, setActivityFilter] = useState<'all' | 'competitions' | 'follows' | 'likes'>('all');
  const [readActivityIds, setReadActivityIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('creatorx_inbox_read_activities');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const activities = useMemo(() => {
    return competitions
      .filter((c) => c.status === 'live')
      .map((comp) => {
        const actId = `act-comp-${comp.id}`;
        return {
          id: actId,
          type: 'competitions' as const,
          title: `${comp.title} is open for entries`,
          desc: comp.subtitle || 'Submit your video or cast your vote in the Arena.',
          time: 'Live',
          unread: !readActivityIds.includes(actId),
          action: () => {
            setReadActivityIds((prev) => {
              if (prev.includes(actId)) return prev;
              const next = [...prev, actId];
              try {
                localStorage.setItem('creatorx_inbox_read_activities', JSON.stringify(next));
              } catch {}
              return next;
            });
            setSelectedCompetitionId(comp.id);
            setCurrentTab('arena');
          }
        };
      });
  }, [competitions, readActivityIds, setSelectedCompetitionId, setCurrentTab]);

  const markAllRead = () => {
    const allIds = activities.map((a) => a.id);
    setReadActivityIds(allIds);
    try {
      localStorage.setItem('creatorx_inbox_read_activities', JSON.stringify(allIds));
    } catch {}
  };

  const filteredActivities = activities.filter(a => {
    if (activityFilter === 'all') return true;
    return a.type === activityFilter;
  });

  const unreadActivityCount = activities.filter(a => a.unread).length;

  // Active chat partner resolution
  const activeChatPartner = activeDirectChatId 
    ? creators.find(c => c.id === activeDirectChatId || c.username === activeDirectChatId)
    : null;

  const activeChatMessages = activeDirectChatId
    ? directMessages.filter(
        m => m.conversationId === activeDirectChatId || 
             m.senderId === activeDirectChatId || 
             m.recipientId === activeDirectChatId
      )
    : [];

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInputText.trim() || !activeDirectChatId) return;
    sendDirectMessage(activeDirectChatId, chatInputText.trim());
    setChatInputText('');
  };

  // Group direct messages by conversation partner
  const conversations = useMemo(() => {
    const map = new Map<string, {
      id: string;
      partnerId: string;
      partnerName: string;
      partnerUsername: string;
      partnerAvatar: string;
      lastMessage: string;
      sentAt: string;
      unread: boolean;
    }>();

    // Start with all messages
    directMessages.forEach(msg => {
      const partnerId = msg.conversationId || msg.senderId;
      const partner = creators.find(c => c.id === partnerId || c.username === partnerId);
      
      const partnerName = partner?.displayName || (currentUser?.uid && msg.senderId !== currentUser.uid ? msg.senderName : msg.recipientUsername);
      const partnerUsername = partner?.username || msg.recipientUsername;
      const partnerAvatar = partner?.avatar || msg.senderAvatar;

      map.set(partnerId, {
        id: partnerId,
        partnerId,
        partnerName,
        partnerUsername,
        partnerAvatar,
        lastMessage: msg.text,
        sentAt: msg.sentAt,
        unread: !msg.read
      });
    });

    return Array.from(map.values()).filter(c => {
      if (blockedUsers.includes(c.partnerId) || blockedUsers.includes(c.partnerUsername)) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.partnerName.toLowerCase().includes(q) ||
        c.partnerUsername.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q)
      );
    });
  }, [directMessages, creators, currentUser, searchQuery, blockedUsers]);

  // Accept a message request
  const handleAcceptRequest = (req: typeof messageRequests[0]) => {
    setMessageRequests(prev => prev.filter(r => r.id !== req.id));
    sendDirectMessage(req.senderId, "Accepted your message request!");
    setActiveDirectChatId(req.senderId);
    setSection('messages');
  };

  const handleDeclineRequest = (id: string) => {
    setMessageRequests(prev => prev.filter(r => r.id !== id));
  };

  if (!isAuthenticated) {
    return (
      <div className="h-full w-full bg-white text-neutral-900 overflow-y-auto overflow-x-hidden pb-24 flex flex-col">
        <header className="sticky top-0 z-30 w-full bg-white border-b border-neutral-100 max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setCurrentTab('home')}
            className="min-h-[44px] flex items-center gap-1.5 text-xs font-semibold text-neutral-900 hover:text-blue-600 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.75]" />
            <span>Back</span>
          </button>
          <span className="text-sm font-semibold text-neutral-900">Inbox</span>
          <div className="w-12" />
        </header>

        <div className="max-w-lg mx-auto w-full flex-1 flex flex-col">
          <SignedOutWelcomeView
            recentAccounts={recentAccounts}
            onLogin={(prefillEmail) =>
              openAuthModal('login', prefillEmail !== undefined ? { email: prefillEmail } : undefined)
            }
            onSignup={() => openAuthModal('signup')}
            onRemoveRecentAccount={removeRecentAccount}
            title="Private messages require an account"
            subtitle="Sign in or create a Creator X account to view direct messages, creator activity, and message requests."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-white text-neutral-900 overflow-y-auto overflow-x-hidden pb-24 select-none">
      {/* ============================================================== */}
      {/* 1. TOP HEADER (Matches Reference: INBOX title, search, status) */}
      {/* ============================================================== */}
      <header className="sticky top-0 z-30 bg-white border-b border-neutral-100 max-w-xl mx-auto px-4 py-3">
        {activeDirectChatId ? (
          <div className="flex items-center justify-between gap-2">
            <button
              onClick={() => setActiveDirectChatId(null)}
              className="shrink-0 min-h-[44px] flex items-center gap-1.5 text-xs font-semibold text-neutral-900 hover:text-blue-600 transition-colors cursor-pointer py-1 pr-1"
            >
              <ArrowLeft className="w-4 h-4 shrink-0 stroke-[1.75]" />
              <span>Inbox</span>
            </button>

            <div className="flex items-center justify-center gap-2 min-w-0 flex-1">
              <span className="text-sm font-semibold text-neutral-900 truncate">
                {activeChatPartner?.displayName || `@${activeDirectChatId}`}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setActiveReportTarget({
                    type: 'user',
                    id: activeChatPartner?.id || activeDirectChatId,
                    title: activeChatPartner?.username ? `@${activeChatPartner.username}` : `@${activeDirectChatId}`
                  })
                }
                className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-900 hover:text-black transition-colors cursor-pointer rounded-full hover:bg-neutral-100"
                title="Report or block user"
                aria-label="Report or block user"
              >
                <Flag className="w-4 h-4 stroke-[1.75]" />
              </button>
              <button
                onClick={() => {
                  setViewingCreatorId(activeDirectChatId);
                  setCurrentTab('profile');
                }}
                className="px-2.5 py-2 min-h-[40px] text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Profile
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between gap-2">
              {/* Back button + Inbox heading */}
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setCurrentTab('home')}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                  aria-label="Back to Home"
                  title="Back"
                >
                  <ArrowLeft className="w-5 h-5 stroke-[1.75]" />
                </button>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                  <h1 className="text-lg sm:text-xl font-semibold text-neutral-900 tracking-tight">
                    Inbox
                  </h1>
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => openAuthModal('login')}
                      className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer text-left"
                    >
                      Log in to sync
                    </button>
                  )}
                </div>
              </div>

              {/* Actions: Search Toggle & New Message */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setShowSearchInput(!showSearchInput)}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-neutral-900 hover:text-neutral-900 rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
                  title="Search inbox"
                  aria-label="Search inbox"
                >
                  <Search className="w-[18px] h-[18px] stroke-[1.75]" />
                </button>
                <button
                  onClick={() => setIsStartingNewChat(true)}
                  className="px-3.5 min-h-[38px] bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2]" />
                  <span>Chat</span>
                </button>
              </div>
            </div>

            {/* Expandable Search Input */}
            {showSearchInput && (
              <div className="mt-2.5 flex items-center bg-neutral-100/90 rounded-lg pl-3 pr-1 min-h-[40px] gap-1.5 focus-within:bg-neutral-100 focus-within:ring-1 focus-within:ring-neutral-300 transition-colors">
                <Search className="w-4 h-4 stroke-[1.75] text-neutral-900 shrink-0 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search messages, creators, keywords..."
                  className="flex-1 min-w-0 w-full bg-transparent text-xs text-black placeholder-neutral-400 outline-none border-none p-0 focus:outline-none focus:ring-0"
                  autoFocus
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="w-8 h-8 flex items-center justify-center text-neutral-900 hover:text-black cursor-pointer shrink-0 rounded-full"
                    aria-label="Clear search"
                  >
                    <X className="w-4 h-4 stroke-[1.75]" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Section Navigation: Messages | Activity | Message Requests */}
        {!activeDirectChatId && (
          <div className="flex items-center gap-6 text-xs pt-2 border-t border-neutral-100 mt-2.5 overflow-x-auto no-scrollbar">
            <button
              onClick={() => setSection('messages')}
              className={`py-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                section === 'messages'
                  ? 'border-blue-600 text-blue-600 font-semibold'
                  : 'border-transparent text-neutral-900 hover:text-neutral-900 font-medium'
              }`}
            >
              Messages
            </button>

            <button
              onClick={() => setSection('activity')}
              className={`py-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                section === 'activity'
                  ? 'border-blue-600 text-blue-600 font-semibold'
                  : 'border-transparent text-neutral-900 hover:text-neutral-900 font-medium'
              }`}
            >
              <span>Activity</span>
              {unreadActivityCount > 0 && (
                <span className="text-[11px] text-blue-600 font-semibold tabular-nums">
                  ({unreadActivityCount})
                </span>
              )}
            </button>

            <button
              onClick={() => setSection('requests')}
              className={`py-2 border-b-2 transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                section === 'requests'
                  ? 'border-blue-600 text-blue-600 font-semibold'
                  : 'border-transparent text-neutral-900 hover:text-neutral-900 font-medium'
              }`}
            >
              <span>Message Requests</span>
              {messageRequests.length > 0 && (
                <span className="text-[11px] text-blue-600 font-semibold tabular-nums">
                  ({messageRequests.length})
                </span>
              )}
            </button>
          </div>
        )}
      </header>

      {/* ============================================================== */}
      {/* 2. MAIN CONTENT BODY */}
      {/* ============================================================== */}
      <div className="max-w-xl mx-auto px-4 py-3 space-y-4 overflow-x-hidden">
        {/* ACTIVE CHAT VIEW */}
        {activeDirectChatId ? (
          <div
            className={`flex flex-col h-[70vh] rounded-xl px-2 transition-colors ${
              privacySettings.chatWallpaper === 'dark'
                ? 'bg-neutral-950 text-white'
                : privacySettings.chatWallpaper === 'slate'
                ? 'bg-neutral-100 text-neutral-900'
                : privacySettings.chatWallpaper === 'grid'
                ? 'bg-white bg-[radial-gradient(#d4d4d4_1px,transparent_1px)] [background-size:16px_16px] text-neutral-900'
                : 'bg-white text-neutral-900'
            }`}
          >
            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              {activeChatMessages.length === 0 ? (
                <div className="py-12 text-center space-y-1">
                  <p className="text-xs font-semibold text-neutral-900">
                    Direct conversation with {activeChatPartner?.displayName || activeDirectChatId}
                  </p>
                  <p className="text-[11px] text-neutral-900">
                    Send a message to introduce yourself or discuss an Arena collaboration.
                  </p>
                </div>
              ) : (
                activeChatMessages.map((msg) => {
                  const isMe = Boolean(
                    (currentUser?.uid && msg.senderId === currentUser.uid) ||
                    msg.senderId.startsWith('guest_') ||
                    msg.senderUsername === (currentUser?.username || 'visitor')
                  );
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                          isMe
                            ? 'bg-blue-600 text-white rounded-br-xs'
                            : 'bg-neutral-100 text-neutral-900 rounded-bl-xs'
                        }`}
                      >
                        {msg.text}
                      </div>
                      <span className="text-[11px] text-neutral-900 tabular-nums mt-1 px-1">
                        {msg.sentAt}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Chat Input Bar */}
            <form 
              onSubmit={handleSendMessage}
              className="pt-2 border-t border-neutral-100 flex items-center gap-2 bg-white"
            >
              <input
                type="text"
                value={chatInputText}
                onChange={(e) => setChatInputText(e.target.value)}
                placeholder="Message..."
                className="flex-1 bg-neutral-100/90 rounded-full px-4 py-2.5 text-xs text-black placeholder-neutral-400 focus:outline-none focus:bg-neutral-100 focus:ring-1 focus:ring-neutral-300 transition-colors"
              />
              <button
                type="submit"
                disabled={!chatInputText.trim()}
                className="w-10 h-10 rounded-xl bg-blue-600 text-white disabled:opacity-40 hover:bg-blue-700 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Send"
              >
                <Send className="w-4 h-4 stroke-[1.75]" />
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* ============================================================== */}
            {/* OPTIONAL STATUS LINE: "Share a thought / status" */}
            {/* ============================================================== */}
            <div className="py-2 border-b border-neutral-100">
              {isEditingThought ? (
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="text"
                    value={userStatusThought}
                    onChange={(e) => setUserStatusThought(e.target.value)}
                    placeholder="What are you working on today?"
                    maxLength={60}
                    className="min-w-0 w-full flex-1 bg-neutral-100/90 rounded-lg px-3 py-2 text-xs text-black placeholder-neutral-400 focus:outline-none focus:bg-neutral-100 focus:ring-1 focus:ring-neutral-300"
                    autoFocus
                  />
                  <button
                    onClick={() => {
                      const nextThought = userStatusThought.trim();
                      setSavedThought(nextThought);
                      try {
                        if (nextThought) {
                          localStorage.setItem('creatorx_inbox_thought', nextThought);
                        } else {
                          localStorage.removeItem('creatorx_inbox_thought');
                        }
                      } catch {}
                      setIsEditingThought(false);
                    }}
                    className="px-3.5 py-2 min-h-[36px] bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 cursor-pointer shrink-0"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setIsEditingThought(false)}
                    className="px-2 py-2 min-h-[36px] text-neutral-900 hover:text-neutral-900 text-xs cursor-pointer shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div 
                  onClick={() => {
                    setUserStatusThought(savedThought);
                    setIsEditingThought(true);
                  }}
                  className="flex items-center justify-between text-xs cursor-pointer group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs text-neutral-900 font-medium">Status</span>
                    <p className={`truncate ${savedThought ? 'text-neutral-900' : 'text-neutral-900'}`}>
                      {savedThought ? `"${savedThought}"` : 'Share a thought...'}
                    </p>
                  </div>
                  <span className="text-xs text-blue-600 group-hover:underline shrink-0 font-medium">
                    {savedThought ? 'Update' : 'Set status'}
                  </span>
                </div>
              )}
            </div>

            {/* ============================================================== */}
            {/* SECTION 1: MESSAGES LIST (Unboxed, clean rows) */}
            {/* ============================================================== */}
            {section === 'messages' && (
              <div>
                {conversations.length === 0 ? (
                  <div className="py-16 text-center space-y-2.5">
                    <MessageSquare className="w-7 h-7 text-neutral-300 stroke-[1.75] mx-auto" />
                    <p className="text-sm font-semibold text-black">No conversations yet</p>
                    <p className="text-xs text-neutral-900 max-w-xs mx-auto">
                      Start a direct chat with registered creators or respond to competition collaborators.
                    </p>
                    <button
                      onClick={() => setIsStartingNewChat(true)}
                      className="mt-2 px-4 py-2.5 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 cursor-pointer transition-colors"
                    >
                      New conversation
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-neutral-100">
                    {conversations.map((conv) => (
                      <div
                        key={conv.id}
                        onClick={() => setActiveDirectChatId(conv.partnerId)}
                        className="py-3.5 flex items-center gap-3.5 cursor-pointer group hover:bg-neutral-50/70 transition-colors"
                      >
                        {/* Avatar */}
                        <div className="relative shrink-0">
                          <img
                            src={conv.partnerAvatar || '/avatar-default.svg'}
                            alt={conv.partnerName}
                            className="w-11 h-11 rounded-full object-cover border border-neutral-100"
                          />
                        </div>

                        {/* Display name, snippet, time */}
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className={`text-[13px] truncate transition-colors ${conv.unread ? 'font-semibold text-black' : 'font-medium text-black'} group-hover:text-blue-600`}>
                              {conv.partnerName}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {conv.unread && (
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" aria-label="Unread" />
                              )}
                              <span className={`text-[11px] tabular-nums ${conv.unread ? 'text-blue-600 font-medium' : 'text-neutral-900'}`}>
                                {conv.sentAt}
                              </span>
                            </div>
                          </div>
                          <p className={`text-xs truncate ${conv.unread ? 'font-medium text-black' : 'text-neutral-900'}`}>
                            {conv.lastMessage}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* SECTION 2: ACTIVITY / NOTIFICATIONS */}
            {/* ============================================================== */}
            {section === 'activity' && (
              <div className="space-y-2">
                {/* Clean filter line */}
                <div className="flex items-center justify-between gap-2 text-xs overflow-x-auto no-scrollbar border-b border-neutral-100 pb-2">
                  <div className="flex items-center gap-4 shrink-0">
                    {(['all', 'competitions', 'follows', 'likes'] as const).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => setActivityFilter(filter)}
                        className={`capitalize cursor-pointer transition-colors pb-1 border-b-2 ${
                          activityFilter === filter
                            ? 'text-blue-600 font-semibold border-blue-600'
                            : 'text-neutral-900 hover:text-black border-transparent font-medium'
                        }`}
                      >
                        {filter}
                      </button>
                    ))}
                  </div>

                  {unreadActivityCount > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer font-medium shrink-0"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {/* Notifications list */}
                <div className="divide-y divide-neutral-100">
                  {filteredActivities.length === 0 ? (
                    <div className="py-12 text-center text-xs text-neutral-900">
                      No notifications in this section.
                    </div>
                  ) : (
                    filteredActivities.map((act) => (
                      <div
                        key={act.id}
                        onClick={act.action}
                        className="py-3.5 flex items-start justify-between gap-3 cursor-pointer group hover:bg-neutral-50/70 transition-colors"
                      >
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-[13px] font-semibold text-black group-hover:text-blue-600 transition-colors">
                              {act.title}
                            </p>
                            <span className="text-[11px] text-neutral-900 tabular-nums shrink-0">
                              {act.time}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-900">
                            {act.desc}
                          </p>
                        </div>

                        {act.unread && (
                          <span className="text-[11px] font-medium text-blue-600 shrink-0">New</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* SECTION 3: MESSAGE REQUESTS */}
            {/* ============================================================== */}
            {section === 'requests' && (
              <div className="space-y-3">
                <p className="text-xs text-neutral-900">
                  Messages from creators you do not follow. They won't know you've read their message until you accept.
                </p>

                {messageRequests.length === 0 ? (
                  <div className="py-12 text-center text-xs text-neutral-900">
                    No pending message requests.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {messageRequests.map((req) => (
                      <div
                        key={req.id}
                        className="py-3 border-b border-neutral-100 space-y-2"
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={req.senderAvatar || '/avatar-default.svg'}
                            alt={req.senderName}
                            className="w-10 h-10 rounded-full object-cover"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-neutral-900 truncate">{req.senderName}</p>
                            <p className="text-[11px] text-neutral-900 truncate">@{req.senderUsername} · {req.sentAt}</p>
                          </div>
                        </div>

                        <p className="text-xs text-neutral-900 leading-relaxed pl-[52px]">
                          "{req.text}"
                        </p>

                        <div className="flex items-center gap-2 pl-[52px] pt-1">
                          <button
                            onClick={() => handleAcceptRequest(req)}
                            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => handleDeclineRequest(req.id)}
                            className="px-4 py-1.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* ============================================================== */}
      {/* 3. NEW MESSAGE CREATOR PICKER MODAL */}
      {/* ============================================================== */}
      {isStartingNewChat && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 select-none"
          onClick={() => setIsStartingNewChat(false)}
        >
          <div 
            className="w-full max-w-sm bg-white rounded-2xl p-4 shadow-xl space-y-3 max-h-[75vh] flex flex-col border border-neutral-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <h3 className="text-sm font-semibold text-neutral-900">New message</h3>
              <button
                onClick={() => setIsStartingNewChat(false)}
                className="w-9 h-9 flex items-center justify-center rounded-full text-neutral-900 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4 stroke-[1.75]" />
              </button>
            </div>

            <input
              type="text"
              value={creatorPickerQuery}
              onChange={(e) => setCreatorPickerQuery(e.target.value)}
              placeholder="Search creator by name or @username..."
              className="w-full bg-neutral-100/90 rounded-lg px-3.5 py-2.5 text-xs text-black placeholder-neutral-400 focus:outline-none focus:bg-neutral-100 focus:ring-1 focus:ring-neutral-300"
              autoFocus
            />

            <div className="flex-1 overflow-y-auto space-y-1">
              {creators
                .filter(c =>
                  !blockedUsers.includes(c.id) &&
                  !blockedUsers.includes(c.username) &&
                  (!creatorPickerQuery.trim() ||
                    c.username.toLowerCase().includes(creatorPickerQuery.toLowerCase()) ||
                    c.displayName.toLowerCase().includes(creatorPickerQuery.toLowerCase()))
                )
                .map((creator) => (
                  <div
                    key={creator.id}
                    onClick={() => {
                      setActiveDirectChatId(creator.id);
                      setIsStartingNewChat(false);
                      setSection('messages');
                    }}
                    className="p-2 flex items-center gap-2.5 hover:bg-neutral-50 rounded-md cursor-pointer text-left"
                  >
                    <img
                      src={creator.avatar || '/avatar-default.svg'}
                      alt={creator.displayName}
                      className="w-8 h-8 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-neutral-900 truncate">{creator.displayName}</p>
                      <p className="text-[11px] text-neutral-900 truncate">@{creator.username}</p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
