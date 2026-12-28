import React, { useState } from 'react';
import { X, Heart, Flag } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { VerifiedBadge } from './VerifiedBadge';

interface CommentsDrawerProps {}

export const CommentsDrawer: React.FC<CommentsDrawerProps> = () => {
  const {
    videos,
    comments,
    activeCommentsVideoId,
    setActiveCommentsVideoId,
    addComment,
    likeComment,
    creators,
    blockedUsers,
    setActiveReportTarget,
    currentUser
  } = useCreatorX();

  const [newCommentText, setNewCommentText] = useState('');

  if (!activeCommentsVideoId) return null;

  const targetVideo = videos.find(v => v.id === activeCommentsVideoId);
  const commentsDisabled = targetVideo?.allowComments === false;
  const videoComments = (comments[activeCommentsVideoId] || []).filter(
    (c) => !blockedUsers.includes(c.userId) && !blockedUsers.includes(c.userName)
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (commentsDisabled || !newCommentText.trim()) return;
    const isSignedIn = Boolean(currentUser && !currentUser.uid.startsWith('guest_'));
    addComment(activeCommentsVideoId, newCommentText.trim());
    if (isSignedIn) {
      setNewCommentText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm select-none transition-opacity animate-in fade-in duration-200"
      onClick={() => setActiveCommentsVideoId(null)}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-2xl max-h-[75vh] h-[75vh] flex flex-col shadow-2xl overflow-hidden border-t border-neutral-200 animate-in slide-in-from-bottom duration-250"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 h-14 border-b border-neutral-100 shrink-0">
          <div className="w-11" />
          <h3 className="text-sm font-semibold text-black tabular-nums">
            {videoComments.length} {videoComments.length === 1 ? 'comment' : 'comments'}
          </h3>
          <button
            onClick={() => setActiveCommentsVideoId(null)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close comments"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 overscroll-contain">
          {videoComments.length === 0 ? (
            <div className="py-12 text-center text-neutral-900 space-y-1">
              <p className="text-sm font-semibold text-black">No comments yet</p>
              <p className="text-xs text-neutral-900">Be the first to leave a comment.</p>
            </div>
          ) : (
            videoComments.map((c) => {
              const matchedCreator = creators.find(
                (cr) => cr.id === c.userId || cr.displayName === c.userName || cr.username === c.userName
              );
              const isVerified = Boolean(matchedCreator?.isVerified);

              return (
                <div key={c.id} className="flex items-start gap-2.5">
                  {c.userAvatar ? (
                    <img
                      src={c.userAvatar}
                      alt={c.userName}
                      className="w-7 h-7 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-neutral-900 text-white flex items-center justify-center text-[11px] font-semibold shrink-0">
                      {(c.userName || 'C').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-black">
                        {c.userName}
                      </span>
                      {isVerified && <VerifiedBadge size="xs" />}
                      <span className="text-[11px] text-neutral-900 tabular-nums ml-auto">
                        {new Date(c.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-900 mt-0.5 leading-relaxed break-words font-medium">
                      {c.text}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => likeComment(activeCommentsVideoId, c.id)}
                      className="flex flex-col items-center gap-0.5 text-neutral-900 hover:text-red-600 p-1 cursor-pointer"
                      aria-label="Like comment"
                    >
                      <Heart className={`w-3.5 h-3.5 stroke-[1.75] ${c.isLiked ? 'fill-red-600 text-red-600' : ''}`} />
                      <span className="text-[11px] tabular-nums font-medium text-neutral-900">
                        {c.likesCount || 0}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveReportTarget({
                          type: 'comment',
                          id: c.id,
                          title: c.text,
                          creatorId: c.userId,
                          creatorUsername: matchedCreator?.username || c.userName
                        })
                      }
                      className="p-1.5 text-neutral-900 hover:text-neutral-900 cursor-pointer"
                      aria-label="Report comment"
                      title="Report comment"
                    >
                      <Flag className="w-3.5 h-3.5 stroke-[1.75]" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Input Bar */}
        {commentsDisabled ? (
          <div className="p-3.5 border-t border-neutral-100 bg-neutral-50 text-center pb-safe">
            <p className="text-xs font-medium text-neutral-900">
              Comments are turned off for this post.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-neutral-100 bg-white flex items-center gap-2 pb-safe"
          >
            <input
              type="text"
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              placeholder="Add a comment..."
              className="flex-1 bg-neutral-100 text-black placeholder-neutral-500 text-xs px-3.5 py-2.5 rounded-xl border border-neutral-200 focus:outline-none focus:border-blue-600 focus:bg-white transition-colors"
            />
            <button
              type="submit"
              disabled={!newCommentText.trim()}
              className="px-4 min-h-[38px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-40 transition-colors cursor-pointer shrink-0"
              aria-label="Post"
            >
              Post
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
