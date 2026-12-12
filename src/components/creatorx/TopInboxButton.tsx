import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

interface TopInboxButtonProps {
  variant?: 'dark' | 'light';
  className?: string;
}

export const TopInboxButton: React.FC<TopInboxButtonProps> = ({
  variant = 'light',
  className = ''
}) => {
  const { directMessages, setCurrentTab, setActiveDirectChatId } = useCreatorX();

  const unreadCount = directMessages.filter((m) => !m.read).length;
  const isDark = variant === 'dark';

  const handleOpenInbox = () => {
    setActiveDirectChatId(null);
    setCurrentTab('inbox');
  };

  return (
    <button
      id="creatorx_top_inbox_btn"
      type="button"
      onClick={handleOpenInbox}
      className={`relative w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-1 ${
        isDark
          ? 'text-white hover:bg-white/10 focus-visible:ring-white/40 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]'
          : 'text-black hover:bg-neutral-100 focus-visible:ring-neutral-400'
      } ${className}`}
      aria-label={unreadCount > 0 ? `Inbox, ${unreadCount} unread messages` : 'Inbox'}
      title="Inbox"
    >
      <MessageCircle className="w-[21px] h-[21px] stroke-[1.75]" aria-hidden="true" />
      {unreadCount > 0 && (
        <span
          className={`absolute top-1.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold tabular-nums leading-none flex items-center justify-center border ${
            isDark ? 'border-black' : 'border-white'
          }`}
        >
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );
};
