import React from 'react';
import { useCreatorX } from '../services/creatorxState';
import { FeedScreen } from '../screens/creatorx/FeedScreen';
import { CommunityScreen } from '../screens/creatorx/CommunityScreen';
import { CreateVideoScreen } from '../screens/creatorx/CreateVideoScreen';
import { InboxScreen } from '../screens/creatorx/InboxScreen';
import { ProfileScreen } from '../screens/creatorx/ProfileScreen';
import { ArenaScreen } from '../screens/creatorx/ArenaScreen';
import { BrandCampaignsScreen } from '../screens/creatorx/BrandCampaignsScreen';
import { MobileDataScreen } from '../screens/creatorx/MobileDataScreen';
import { CreatorXBottomNav } from '../components/creatorx/BottomNav';
import { SearchModal } from '../components/creatorx/SearchModal';
import { CommentsDrawer } from '../components/creatorx/CommentsDrawer';
import { ShareModal } from '../components/creatorx/ShareModal';
import { ReportModal } from '../components/creatorx/ReportModal';
import { AuthModal } from '../components/creatorx/AuthModal';
import { PublicPagesScreen, NotFoundScreen } from '../screens/creatorx/PublicPagesScreen';
import { CreatorXLoader } from '../components/creatorx/CreatorXLoader';
import { CookieConsentBanner } from '../components/creatorx/CookieConsentBanner';
import { AdSenseRouteGuard } from '../components/creatorx/AdSenseRouteGuard';
import { AdsterraGlobalScripts } from '../components/creatorx/AdsterraGlobalScripts';

export const AppNavigator: React.FC = () => {
  const { currentTab, setCurrentTab, isAppInitializing, finishAppInitializing } = useCreatorX();

  const isPublicInfoPage =
    currentTab === 'about' ||
    currentTab === 'contact' ||
    currentTab === 'privacy' ||
    currentTab === 'terms' ||
    currentTab === 'guidelines' ||
    currentTab === 'copyright' ||
    currentTab === 'reporting' ||
    currentTab === 'cookies' ||
    currentTab === 'guides' ||
    currentTab === 'not_found';

  const renderActiveScreen = () => {
    switch (currentTab) {
      case 'home':
        return <FeedScreen />;
      case 'search':
        return <SearchModal isOpen={true} embedded onClose={() => setCurrentTab('home')} />;
      case 'community':
      case 'discover':
        return <CommunityScreen />;
      case 'create':
        return <CreateVideoScreen />;
      case 'inbox':
        return <InboxScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'arena':
        return <ArenaScreen />;
      case 'campaigns':
        return <BrandCampaignsScreen />;
      case 'mobile':
        return <MobileDataScreen />;
      case 'mobile_admin':
        return <MobileDataScreen adminMode />;
      case 'about':
      case 'contact':
      case 'privacy':
      case 'terms':
      case 'guidelines':
      case 'copyright':
      case 'reporting':
      case 'cookies':
      case 'guides':
        return <PublicPagesScreen page={currentTab} />;
      case 'not_found':
        return <NotFoundScreen />;
      default:
        return <NotFoundScreen />;
    }
  };

  return (
    <div className={`relative w-full h-full flex flex-col justify-between overflow-hidden ${
      currentTab === 'home' ? 'bg-black text-white' : 'bg-white text-neutral-900'
    }`}>
      {/* Active Destination View */}
      <main className="flex-1 w-full h-full relative overflow-hidden">
        {renderActiveScreen()}
      </main>

      {/* Global Bottom Navigation on Core App Views (hidden in full-screen Create workflow) */}
      {!isPublicInfoPage && currentTab !== 'create' && <CreatorXBottomNav />}

      {/* Global Modals, Consent Banner & Controlled AdSense Route Guard */}
      <AdSenseRouteGuard />
      <AdsterraGlobalScripts />
      <CookieConsentBanner />
      <CommentsDrawer />
      <ShareModal />
      <ReportModal />
      <AuthModal />

      {/* Branded Startup Loader with Bounded Timeout Recovery (never blocks public editorial/discovery routes) */}
      {isAppInitializing &&
        !isPublicInfoPage &&
        currentTab !== 'community' &&
        currentTab !== 'discover' &&
        currentTab !== 'arena' && (
        <CreatorXLoader
          variant="fullscreen"
          theme={currentTab === 'home' ? 'dark' : 'light'}
          showWordmark
          label="Loading Creator X..."
          timeoutMs={3500}
          onSkip={finishAppInitializing}
          skipLabel="Continue"
        />
      )}
    </div>
  );
};
