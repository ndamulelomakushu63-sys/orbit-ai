import React from 'react';
import { Home, Search, Plus, Shield, User, LucideIcon } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

type BottomNavTabId = 'home' | 'search' | 'create' | 'arena' | 'profile';

export const CreatorXBottomNav: React.FC = () => {
  const {
    currentTab,
    feedFilter,
    setCurrentTab,
    setViewingCreatorId,
    setSelectedCompetitionId,
    openCreateStudio
  } = useCreatorX();

  const isDarkNav = (currentTab === 'home' && feedFilter !== 'community') || currentTab === 'create';

  const tabs: Array<{
    id: BottomNavTabId;
    label: string;
    Icon: LucideIcon;
  }> = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'search', label: 'Search', Icon: Search },
    { id: 'create', label: 'Create', Icon: Plus },
    { id: 'arena', label: 'Arena', Icon: Shield },
    { id: 'profile', label: 'Profile', Icon: User }
  ];

  const handleTabClick = (tabId: BottomNavTabId) => {
    if (tabId === 'create') {
      openCreateStudio({ initialStage: 'gallery' });
    } else if (tabId === 'profile') {
      setViewingCreatorId(null);
      setCurrentTab('profile');
    } else if (tabId === 'arena') {
      setSelectedCompetitionId(null);
      setCurrentTab('arena');
    } else {
      setCurrentTab(tabId);
    }
  };

  return (
    <nav
      id="creatorx_bottom_nav"
      className={`fixed bottom-0 left-0 right-0 z-40 px-1 pb-safe select-none max-w-lg mx-auto pointer-events-auto transition-colors duration-200 ${
        isDarkNav
          ? 'bg-black/95 backdrop-blur-xl border-t border-neutral-900/90 text-white'
          : 'bg-white/95 backdrop-blur-xl border-t border-neutral-200/90 text-neutral-900'
      }`}
      aria-label="Creator X Main Navigation"
    >
      <div className="grid grid-cols-5 items-center h-14">
        {tabs.map((tab) => {
          const isActive = currentTab === tab.id;
          const Icon = tab.Icon;

          return (
            <button
              key={tab.id}
              id={`creatorx_nav_${tab.id}`}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              className="flex flex-col items-center justify-center w-full min-h-[44px] py-1 cursor-pointer transition-colors duration-150 active:scale-95 min-w-0 relative focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-lg"
              aria-label={tab.label}
              aria-current={isActive ? 'page' : undefined}
            >
              <div
                className={`relative flex items-center justify-center transition-colors duration-150 ${
                  isDarkNav
                    ? (isActive ? 'text-white' : 'text-neutral-400 hover:text-neutral-200')
                    : (isActive ? 'text-black' : 'text-neutral-600 hover:text-black')
                }`}
              >
                <Icon
                  className="w-[21px] h-[21px]"
                  strokeWidth={isActive ? 2.2 : 1.75}
                  aria-hidden="true"
                />
              </div>
              <span
                className={`text-[10px] leading-none mt-1 tracking-tight whitespace-nowrap truncate max-w-full transition-colors duration-150 ${
                  isDarkNav
                    ? (isActive ? 'text-white font-semibold' : 'text-neutral-400 font-medium')
                    : (isActive ? 'text-black font-semibold' : 'text-neutral-600 font-medium')
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
