import React, { useState } from 'react';
import { X, Play, Trash2, CheckCircle2, Globe, Lock } from 'lucide-react';
import { useCreatorX } from '../../../services/creatorxState';
import { CreatorVideo } from '../../../types';

interface CreatorStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  creatorVideos: CreatorVideo[];
}

export const CreatorStudioModal: React.FC<CreatorStudioModalProps> = ({
  isOpen,
  onClose,
  creatorVideos
}) => {
  const { 
    privateVideos, 
    drafts, 
    publishDraft, 
    deleteDraft, 
    deleteVideo, 
    makePrivateVideoPublic,
    makePublicVideoPrivate,
    playVideoById
  } = useCreatorX();

  const [activeTab, setActiveTab] = useState<'all' | 'public' | 'private' | 'drafts'>('all');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    type: 'video' | 'private' | 'draft';
    id: string;
    title: string;
  } | null>(null);

  if (!isOpen) return null;

  const realCreatorVideos = creatorVideos.filter((v) => !v.isSample);
  const totalContentCount = realCreatorVideos.length + privateVideos.length + drafts.length;

  const showFeedback = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 2800);
  };

  const handlePublishDraft = async (draftId: string) => {
    const res = await publishDraft(draftId);
    if (res.success) {
      showFeedback('Draft published to your public feed.');
    }
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'draft') {
      deleteDraft(pendingDelete.id);
    } else {
      deleteVideo(pendingDelete.id);
    }
    setPendingDelete(null);
    showFeedback('Item deleted.');
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-xl bg-white rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-neutral-100 bg-white shrink-0">
          <div className="min-w-0 pr-2">
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-black">
              Creator <span className="text-red-600">X</span> Studio
            </h2>
            <p className="text-xs text-neutral-900 mt-0.5 tabular-nums">
              {totalContentCount} total creations
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback Alert */}
        {successMsg && (
          <div className="bg-black text-white px-4 sm:px-6 py-2.5 flex items-center gap-2 text-xs font-semibold shrink-0">
            <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-6 px-4 sm:px-6 pt-2.5 pb-1.5 border-b border-neutral-100 shrink-0 text-xs overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('all')}
            className={`py-2 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeTab === 'all'
                ? 'font-semibold text-blue-600 border-blue-600'
                : 'font-medium text-neutral-900 border-transparent hover:text-black'
            }`}
          >
            All ({totalContentCount})
          </button>
          <button
            onClick={() => setActiveTab('public')}
            className={`py-2 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeTab === 'public'
                ? 'font-semibold text-blue-600 border-blue-600'
                : 'font-medium text-neutral-900 border-transparent hover:text-black'
            }`}
          >
            Public ({realCreatorVideos.length})
          </button>
          <button
            onClick={() => setActiveTab('private')}
            className={`py-2 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeTab === 'private'
                ? 'font-semibold text-blue-600 border-blue-600'
                : 'font-medium text-neutral-900 border-transparent hover:text-black'
            }`}
          >
            Private ({privateVideos.length})
          </button>
          <button
            onClick={() => setActiveTab('drafts')}
            className={`py-2 min-h-[40px] cursor-pointer transition-colors whitespace-nowrap tabular-nums border-b-2 ${
              activeTab === 'drafts'
                ? 'font-semibold text-blue-600 border-blue-600'
                : 'font-medium text-neutral-900 border-transparent hover:text-black'
            }`}
          >
            Drafts ({drafts.length})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 sm:px-6 py-4 divide-y divide-neutral-100">
          {totalContentCount === 0 && (
            <div className="py-12 text-center space-y-1">
              <p className="text-[13px] font-semibold text-black">No creations yet</p>
              <p className="text-xs text-neutral-900">Videos and drafts you create will appear here.</p>
            </div>
          )}

          {/* Public Videos */}
          {(activeTab === 'all' || activeTab === 'public') && realCreatorVideos.map((v) => (
            <div key={v.id} className="py-3.5 flex items-center justify-between gap-2.5 sm:gap-3">
              <div 
                onClick={() => {
                  playVideoById(v.id);
                  onClose();
                }}
                className="flex items-center gap-3 min-w-0 cursor-pointer group flex-1"
              >
                <div className="relative w-12 h-16 rounded overflow-hidden shrink-0 bg-neutral-100">
                  <img
                    src={v.thumbnailUrl || '/og-creatorx.svg'}
                    alt={v.caption}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play className="w-4 h-4 text-white fill-white" />
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-black group-hover:underline truncate">{v.caption || 'Public Drop'}</p>
                  <p className="text-xs text-neutral-900 tabular-nums mt-0.5">
                    {v.viewsCount} views · {v.likesCount} likes
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    makePublicVideoPrivate(v.id);
                    showFeedback('Video moved to Private.');
                  }}
                  className="px-2.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 rounded-lg text-xs font-semibold text-black flex items-center gap-1 cursor-pointer"
                  title="Make Private"
                >
                  <Lock className="w-3 h-3" />
                  <span>Private</span>
                </button>
                <button
                  onClick={() => setPendingDelete({ type: 'video', id: v.id, title: v.caption || 'Public Drop' })}
                  className="w-8 h-8 flex items-center justify-center text-neutral-900 hover:text-red-600 rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                  title="Delete video"
                  aria-label="Delete video"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {/* Private Videos */}
          {(activeTab === 'all' || activeTab === 'private') && privateVideos.map((v) => (
            <div key={v.id} className="py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-12 h-16 rounded overflow-hidden shrink-0 bg-neutral-100">
                  <img
                    src={v.thumbnailUrl || '/og-creatorx.svg'}
                    alt={v.caption}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3 h-3 text-black shrink-0" />
                    <p className="text-[13px] font-semibold text-black truncate">{v.caption || 'Private Drop'}</p>
                  </div>
                  <p className="text-xs text-neutral-900 mt-0.5">Private · Only you can view</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    makePrivateVideoPublic(v.id);
                    showFeedback('Video published to Public.');
                  }}
                  className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 rounded-lg text-xs font-semibold text-white flex items-center gap-1 cursor-pointer"
                  title="Make Public"
                >
                  <Globe className="w-3 h-3" />
                  <span>Make Public</span>
                </button>
                <button
                  onClick={() => setPendingDelete({ type: 'private', id: v.id, title: v.caption || 'Private Drop' })}
                  className="w-8 h-8 flex items-center justify-center text-neutral-900 hover:text-red-600 rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                  title="Delete private video"
                  aria-label="Delete private video"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}

          {/* Drafts */}
          {(activeTab === 'all' || activeTab === 'drafts') && drafts.map((d) => (
            <div key={d.id} className="py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-12 h-16 rounded overflow-hidden shrink-0 bg-neutral-100">
                  <img
                    src={d.thumbnailUrl || '/og-creatorx.svg'}
                    alt={d.caption}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-black truncate">{d.caption || 'Draft Video'}</p>
                  <p className="text-xs text-neutral-900 tabular-nums mt-0.5">Saved {d.savedAt}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => handlePublishDraft(d.id)}
                  className="px-3 py-1.5 bg-blue-600 text-white hover:bg-blue-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Publish
                </button>
                <button
                  onClick={() => setPendingDelete({ type: 'draft', id: d.id, title: d.caption || 'Draft Video' })}
                  className="w-8 h-8 flex items-center justify-center text-neutral-900 hover:text-red-600 rounded hover:bg-neutral-100 transition-colors cursor-pointer"
                  title="Delete draft"
                  aria-label="Delete draft"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* In-App Delete Confirmation Overlay */}
        {pendingDelete && (
          <div className="absolute inset-0 z-20 bg-black/50 flex items-center justify-center p-5">
            <div className="w-full max-w-xs bg-white rounded-2xl p-5 shadow-2xl space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-black">Delete item?</h3>
                <p className="text-xs text-neutral-900 leading-relaxed">
                  &ldquo;{pendingDelete.title}&rdquo; will be permanently removed.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setPendingDelete(null)}
                  className="flex-1 py-2.5 bg-neutral-100 rounded-xl text-xs font-semibold text-black hover:bg-neutral-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
