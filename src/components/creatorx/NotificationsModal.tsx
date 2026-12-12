import React from 'react';
import { X, Bell, Trophy, ChevronRight } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ isOpen, onClose }) => {
  const { competitions, setCurrentTab, setSelectedCompetitionId } = useCreatorX();

  if (!isOpen) return null;

  const liveCompetitions = competitions.filter((c) => c.status === 'live');
  const notifications = liveCompetitions.map((comp) => ({
    id: `arena-${comp.id}`,
    icon: Trophy,
    title: `${comp.title} is live`,
    desc: comp.prizePool ? `Prize pool: ${comp.prizePool} · Open for creator entries and voting.` : comp.description,
    time: 'Live',
    action: () => {
      setSelectedCompetitionId(comp.id);
      setCurrentTab('arena');
      onClose();
    }
  }));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn select-none"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#F6F7F9] text-black rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-neutral-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <Bell className="w-[19px] h-[19px] text-neutral-900 stroke-[1.75]" />
            <h2 className="text-[16px] font-semibold text-black tracking-tight">Notifications</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close notifications"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto p-4">
          {notifications.length === 0 ? (
            <div className="bg-white rounded-2xl py-12 px-6 text-center space-y-1.5">
              <Bell className="w-6 h-6 text-neutral-300 stroke-[1.5] mx-auto mb-2" />
              <p className="text-[14px] font-semibold text-black">You are all caught up</p>
              <p className="text-xs text-neutral-900">New Creator X alerts and Arena updates will appear here.</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl overflow-hidden divide-y divide-neutral-100">
              {notifications.map((n) => {
                const Icon = n.icon;
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={n.action}
                    className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    <Icon className="w-[19px] h-[19px] text-neutral-900 stroke-[1.75] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[14px] font-medium text-black truncate">{n.title}</p>
                        <span className="text-[11px] font-medium text-blue-600 whitespace-nowrap">{n.time}</span>
                      </div>
                      <p className="text-xs text-neutral-900 mt-0.5 leading-snug line-clamp-2">{n.desc}</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-900 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
