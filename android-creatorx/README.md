# Creator X — Android Application Project (React Native / Expo SDK 52)

A native Android mobile application for **Creator X**: a modern social entertainment platform for vertical short videos, creator discovery, and verified Arena talent tournaments.

This project is architected as an isolated, standalone native mobile application project. It connects to the shared Supabase backend project with persistent native sessions managed by `@react-native-async-storage/async-storage`.

---

## 🎨 Creator X Design Principles
- **White Backgrounds** (`#FFFFFF`) with dark, high-contrast typography.
- **Black Primary Text** (`#09090B`) and neutral grey secondary metadata (`#71717A`).
- **Blue Primary Accent** (`#2563EB`) for selected bottom navigation tabs, follow actions, and submission buttons.
- **Bright Red Accent** (`#EF4444`) exclusively for the **X** in the Creator X brand logo.
- Zero clutter: No unnecessary boxes, cards, shadows, gold trophies, or fake viewer indicators.

---

## 📱 Navigation & Application Screens

### 1. Home Feed (`FeedScreen.tsx`)
- Full-bleed vertical video feed using native `expo-av` with paging (`FlatList` with `pagingEnabled`).
- Tap-to-pause, volume mute/unmute floating toggle.
- Creator identity: avatar, @username, caption, and hashtag row.
- Right-side action strip: Like (with live count), Comments drawer, Bookmark/Save in blue, native Android share (`Share.share`).
- Floating top bar with `CREATOR X` logo, Search icon (opens search modal with Top, Videos, Photos, Users, Sounds, Arena categories), and direct Profile access.

### 2. Community (`DiscoverScreen.tsx`)
- Single search field with real-time creator and content filtering.
- Filter chips: `All | Comedy | Music | Dance | Talent | Action`.
- Unboxed "Creators to Follow" list with native follow/unfollow toggle.
- Clean 2-column video explore grid with play counts.
- Seamless navigation link to Arena.

### 3. Create (`CreateScreen.tsx`)
- **Record Video**: Native camera capture using `expo-camera` (`CameraView`) with front/back camera toggle, countdown timer, and permission handling.
- **Upload Media**: Multi-format media picker (`expo-image-picker`) supporting video (MP4, MOV, WebM) and photos (JPG, PNG, WebP) from the device gallery.
- **Preview & Metadata**: Real-time media preview with discard option, caption input, dynamic hashtag manager, category picker, and optional Arena tournament entry.
- **Post Actions**: `Publish Post`, `Save Private`, and `Save Draft` (persisted to device storage).
- *No fake live streaming or unsupported broadcasting claims.*

### 4. Arena (`ArenaScreen.tsx`)
- Open tournaments with live status tabs: `Live Battles | Upcoming | Completed`.
- Honest prize pools and deadlines without gold badges or fake claims.
- Competition modal: official contestant entries with verified 1-vote-per-user enforcement, tournament rules, and direct entry submission.

### 5. Inbox (`InboxScreen.tsx`)
- Bold `INBOX` header with "Active now" presence indicator.
- Status prompt: "Share a thought / status" line.
- 3 Dedicated sections:
  - `Messages`: active conversation threads with partner avatar, display name, latest snippet, timestamp, and unread dot.
  - `Activity`: notification feed for follows, likes, and competitions.
  - `Message Requests`: incoming direct chat requests with Accept and Decline actions.
- Active 1-on-1 direct chat view with speech bubbles (blue for sender, grey for partner) and real-time messaging.

### 6. Profile (`ProfileScreen.tsx`)
- Avatar, display name, `@username`, bio, and real counts for Following, Followers, and Likes.
- Action row: `Edit Profile`, `Share Profile` (native share), `Creator Dashboard`, and `Monetisation`.
- Content tabs: `Videos | Private | Saved | Liked` with black text and simple underline indicator.
- 3-column unboxed video grid with play counts.
- Modals for Edit Profile, Creator Analytics, Monetisation (payout configuration), and Supabase Authentication (Sign In & Sign Up).

---

## 🚀 Quick Start (Local Development)

### 1. Prerequisites
- Node.js 18+ or 20+
- An Android device with the **Expo Go** app installed from Google Play, or an Android Studio emulator.

### 2. Install Dependencies
```bash
npm install
```

### 3. Start Expo Development Server
```bash
npm start
# or target Android directly
npm run android
```
- Press `a` in the terminal to launch on a running Android emulator.
- Scan the displayed QR code with the Expo Go app on your physical Android phone.

---

## 📦 Building Standalone APK (For Direct Android Testing)

To generate a standalone `.apk` file that can be downloaded and installed directly on any Android phone (without publishing to the Google Play Store):

### Using EAS Cloud Build:
1. Install EAS CLI globally:
   ```bash
   npm install -g eas-cli
   ```
2. Log in to your Expo account:
   ```bash
   eas login
   ```
3. Run the preview APK build command:
   ```bash
   npm run build:apk
   # Executes: eas build -p android --profile preview
   ```
4. EAS Build compiles the native code in the cloud and outputs a direct `.apk` download link and QR code to download straight to your Android phone.

---

## 🚀 Building Android App Bundle (AAB for Google Play Store)

To generate the `.aab` (Android App Bundle) required for submission to the Google Play Console:
```bash
npm run build:aab
# Executes: eas build -p android --profile production
```

---

## 🛠️ Local Native Android Build (Using Android Studio & Gradle)

If you prefer building the `.apk` on your own machine without cloud services:
1. Generate the native `/android` project folder:
   ```bash
   npx expo prebuild --platform android
   ```
2. Navigate to the generated Android folder:
   ```bash
   cd android
   ./gradlew assembleRelease
   ```
3. The compiled `.apk` will be output at:
   `android/app/build/outputs/apk/release/app-release.apk`
