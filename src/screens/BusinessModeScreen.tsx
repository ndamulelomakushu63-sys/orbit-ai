import React, { useState, useEffect } from 'react';
import { useAppState } from '../services/state';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  Search, 
  MapPin, 
  Phone, 
  Mail, 
  Clock, 
  PlusCircle, 
  ChevronRight, 
  CheckCircle, 
  X, 
  Building,
  Info,
  Check,
  Navigation,
  Tag,
  Share2,
  Globe
} from 'lucide-react';
import { 
  dbFetchApprovedBusinesses, 
  dbRegisterBusinessDraft,
  dbRegisterBusiness,
  dbUpsertObdiLead
} from '../services/supabase';
import { Business, ObdiLead } from '../types';
import { View, Text, SafeAreaView, TouchableOpacity, ScrollView, TextInput } from '../components/ReactNativeShim';

// High-quality South African small business listings as fallback default directory data
const MOCK_BUSINESSES: Business[] = [
  {
    id: 'sunset-lounge-demo',
    name: 'Sunset Lounge & Entertainment',
    ownerName: 'Thabo Molapo',
    category: 'Entertainment',
    description: 'Sunset Lounge & Entertainment is a premium entertainment venue offering live music, DJs, weekend events, delicious food, refreshing drinks, VIP experiences, private celebrations, and unforgettable nightlife.',
    townCity: 'Johannesburg',
    province: 'Gauteng',
    physicalAddress: 'Gwigwi Mrwebi Street, Newtown',
    villageSuburb: 'Newtown',
    phoneNumber: '+27 11 555 1234',
    whatsappNumber: '+27 11 555 1234',
    email: 'info@sunsetlounge.co.za',
    openingHours: 'Monday–Thursday: 12:00–23:00, Friday–Saturday: 12:00–02:00, Sunday: 12:00–22:00',
    startingPrice: 'R150',
    rating: 4.9,
    popularity: 145,
    isPublic: true,
    isPaid: true,
    status: 'Approved',
    socialMediaLinks: {
      website: 'https://www.sunsetlounge.co.za',
      facebook: 'https://facebook.com/sunsetloungenewtown',
      instagram: 'https://instagram.com/sunsetloungenewtown'
    },
    photos: [
      'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1490914327627-9fe8d52f4d90?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=800&q=80'
    ],
    specials: [
      'Weekend Chill: Half price cocktails every Friday from 16:00 to 19:00!',
      'Sunday Soul Sessions: Buy any platter and get a complimentary bottle of house wine.',
      'VIP Birthday Package: Free entry for up to 10 guests, 1 complimentary champagne bottle, and reserved VIP lounge booths (Booking required).'
    ],
    latitude: -26.2012,
    longitude: 28.0315
  }
];

const CATEGORY_GALLERIES: Record<string, string[]> = {
  'Services': [
    'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1521791136064-7986c2920216?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=600&q=80'
  ],
  'Retail': [
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1472851294608-062f824d296e?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?auto=format&fit=crop&w=600&q=80'
  ],
  'Food & Beverage': [
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=600&q=80'
  ],
  'Technology': [
    'https://images.unsplash.com/photo-1468495244123-6c6c332eeece?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1597872200969-2b65dffc0e35?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1531297484001-80022131f5a1?auto=format&fit=crop&w=600&q=80'
  ],
  'Automotive': [
    'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1517524206127-48bbd363f3d7?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=600&q=80'
  ],
  'Health & Beauty': [
    'https://images.unsplash.com/photo-1560750588-73207b1ef5b8?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1512290923902-8a9f81dc236c?auto=format&fit=crop&w=600&q=80'
  ],
  'Education': [
    'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=600&q=80'
  ],
  'Entertainment': [
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1486591978090-58e619d37fe7?auto=format&fit=crop&w=600&q=80'
  ],
  'Construction & Trades': [
    'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1541535650810-10d26f5c2ab3?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1581094288338-2314dddb7ecc?auto=format&fit=crop&w=600&q=80'
  ],
  'Other': [
    'https://images.unsplash.com/photo-1513151233558-d860c5398176?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=600&q=80'
  ]
};

export default function BusinessModeScreen() {
  const { currentUser, setMobileScreen, businessPaymentStatus, setBusinessPaymentStatus } = useAppState();

  // Screen layout state: 'directory' | 'profile' | 'register'
  const [currentView, setCurrentView] = useState<'directory' | 'profile' | 'register'>('directory');

  // Directory variables
  const [approvedBusinesses, setApprovedBusinesses] = useState<Business[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedLocation, setSelectedLocation] = useState('All');
  const [selectedBusiness, setSelectedBusiness] = useState<Business | null>(null);

  // Sorting and Pagination variables
  const [sortBy, setSortBy] = useState<'nearest' | 'rating' | 'popular' | 'newest'>('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  // GPS Coordinates variables
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isNearMeActive, setIsNearMeActive] = useState(false);
  const [loadingGPS, setLoadingGPS] = useState(false);
  const [showLocationPermissionModal, setShowLocationPermissionModal] = useState(false);

  // Form registration state
  const [formStep, setFormStep] = useState<1 | 2>(1); // 1 = Form fields, 2 = PayFast Checkout redirect / simulation
  const [formData, setFormData] = useState({
    businessName: '',
    ownerName: '',
    phoneNumber: '',
    whatsappNumber: '',
    emailAddress: '',
    physicalAddress: '',
    province: '',
    villageSuburb: '',
    city: '',
    category: 'Services',
    description: '',
    startingPrice: '',
    openingHours: '',
    specials: ''
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState('');
  const [pendingRegId, setPendingRegId] = useState('');
  const [successState, setSuccessState] = useState(false);

  // Gallery slider state for profile modal
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [copiedShare, setCopiedShare] = useState(false);

  const categories = [
    'All',
    'Services',
    'Retail',
    'Food & Beverage',
    'Technology',
    'Automotive',
    'Health & Beauty',
    'Education',
    'Entertainment',
    'Construction & Trades',
    'Other'
  ];

  const LOCATIONS = [
    'All',
    'Tshikota',
    'Louis Trichardt',
    'Thohoyandou',
    'Giyani',
    'Musina',
    'Polokwane',
    'Pretoria',
    'Johannesburg',
    'Cape Town',
    'Durban'
  ];

  useEffect(() => {
    loadLiveBusinesses();
  }, []);

  useEffect(() => {
    if (businessPaymentStatus === "success") {
      setCurrentView('register');
      setSuccessState(true);
      setBusinessPaymentStatus(null);
    } else if (businessPaymentStatus === "cancelled") {
      setCurrentView('register');
      setFormStep(1);
      setSuccessState(false);
      setBusinessPaymentStatus(null);
      alert("Your business registration listing fee payment was cancelled. Your application draft remains saved in an unpaid state, so you can review and try again!");
    }
  }, [businessPaymentStatus]);

  const loadLiveBusinesses = async () => {
    setLoadingDirectory(true);
    try {
      const liveData = await dbFetchApprovedBusinesses();
      if (liveData && liveData.length > 0) {
        setApprovedBusinesses(liveData);
      } else {
        setApprovedBusinesses([]);
      }
    } catch (err) {
      console.error("Error loading approved businesses:", err);
    } finally {
      setLoadingDirectory(false);
    }
  };

  // South African town/city coordinate lookup table for accurate fallback sorting
  const LOCATION_COORDINATES: Record<string, { lat: number; lng: number }> = {
    'tshikota': { lat: -23.0534, lng: 29.8893 },
    'louis trichardt': { lat: -23.0471, lng: 29.9032 },
    'makhado': { lat: -23.0471, lng: 29.9032 },
    'thohoyandou': { lat: -22.9754, lng: 30.4597 },
    'giyani': { lat: -23.3150, lng: 30.7187 },
    'musina': { lat: -22.3486, lng: 30.0521 },
    'polokwane': { lat: -23.8962, lng: 29.4486 },
    'pretoria': { lat: -25.7479, lng: 28.2293 },
    'johannesburg': { lat: -26.2041, lng: 28.0473 },
    'cape town': { lat: -33.9249, lng: 18.4241 },
    'durban': { lat: -29.8587, lng: 31.0218 }
  };

  const getBusinessCoords = (biz: Business): { lat: number; lng: number } => {
    if (biz.latitude !== undefined && biz.latitude !== null && biz.latitude !== 0) {
      return { lat: biz.latitude, lng: biz.longitude };
    }
    const town = (biz.townCity || "").trim().toLowerCase();
    for (const [key, coords] of Object.entries(LOCATION_COORDINATES)) {
      if (town.includes(key)) {
        return coords;
      }
    }
    // Default fallback is Johannesburg
    return { lat: -26.2041, lng: 28.0473 };
  };

  // Helper function to calculate GPS distance in km (Haversine Formula)
  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const handleNearMe = async () => {
    if (isNearMeActive) {
      disableNearMe();
      return;
    }

    setLoadingGPS(true);
    setShowLocationPermissionModal(false);

    if (!navigator.geolocation) {
      setLoadingGPS(false);
      setShowLocationPermissionModal(true);
      return;
    }

    const retrievePosition = (options: PositionOptions) => {
      try {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            setUserCoords({
              lat: position.coords.latitude,
              lng: position.coords.longitude
            });
            setIsNearMeActive(true);
            setSortBy('nearest'); // Automatically switch sorting to nearest
            setLoadingGPS(false);
            setShowLocationPermissionModal(false);
          },
          (error) => {
            console.warn("GPS permission or retrieval error:", error);
            setLoadingGPS(false);

            // Detect genuine permission failures (PERMISSION_DENIED = 1 or overlay/blocked messages)
            const isPermissionDenied =
              error.code === error.PERMISSION_DENIED ||
              error.code === 1 ||
              (!!error.message && (
                error.message.toLowerCase().includes('denied') ||
                error.message.toLowerCase().includes('overlay') ||
                error.message.toLowerCase().includes('permission') ||
                error.message.toLowerCase().includes('blocked')
              ));

            if (isPermissionDenied) {
              setShowLocationPermissionModal(true);
            } else {
              // For non-permission errors (e.g., POSITION_UNAVAILABLE or TIMEOUT),
              // do NOT show the permission modal. Fallback to default center location.
              setUserCoords({
                lat: -23.0471,
                lng: 29.9032
              });
              setIsNearMeActive(true);
              setSortBy('nearest');
              setShowLocationPermissionModal(false);
            }
          },
          options
        );
      } catch (err) {
        console.error("Geolocation request failed:", err);
        setLoadingGPS(false);
        setShowLocationPermissionModal(true);
      }
    };

    try {
      if (navigator.permissions && navigator.permissions.query) {
        const permissionStatus = await navigator.permissions.query({ name: 'geolocation' });
        if (permissionStatus.state === 'denied') {
          setLoadingGPS(false);
          setShowLocationPermissionModal(true);
          return;
        }
      }
    } catch (err) {
      console.warn("Permissions API check skipped or unsupported:", err);
    }

    // Permission is either 'granted' or 'prompt'.
    // Retrieve position normally without displaying custom modal.
    retrievePosition({ enableHighAccuracy: false, timeout: 8000, maximumAge: 30000 });
  };

  const disableNearMe = () => {
    setIsNearMeActive(false);
    setUserCoords(null);
    if (sortBy === 'nearest') {
      setSortBy('newest');
    }
  };

  const handleShareBusiness = () => {
    if (!selectedBusiness) return;
    const shareText = `Check out "${selectedBusiness.name}" on Creator X!\nCategory: ${selectedBusiness.category}\nAddress: ${selectedBusiness.physicalAddress}, ${selectedBusiness.townCity}\nPhone: ${selectedBusiness.phoneNumber || 'N/A'}`;
    
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText)
        .then(() => {
          setCopiedShare(true);
          setTimeout(() => setCopiedShare(false), 3000);
        })
        .catch((err) => {
          console.error("Failed to copy text: ", err);
        });
    } else {
      // Fallback for older browsers or sandboxed iframes where clipboard API is not available
      const textArea = document.createElement("textarea");
      textArea.value = shareText;
      textArea.style.position = "fixed";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand('copy');
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 3000);
      } catch (err) {
        console.error("Fallback copy failed: ", err);
      }
      document.body.removeChild(textArea);
    }
  };

  // Reset page number on search or filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, selectedLocation, sortBy]);

  // Merge loaded approved listings with our beautiful fallback mock listings
  const allBusinesses = [...approvedBusinesses];
  for (const mockBiz of MOCK_BUSINESSES) {
    if (!allBusinesses.some(b => b.id === mockBiz.id || b.name.toLowerCase() === mockBiz.name.toLowerCase())) {
      allBusinesses.push(mockBiz);
    }
  }

  // Filter listings based on multi-field search query, category, and location
  const filteredBusinesses = allBusinesses.filter(biz => {
    // 1. Expanded search matches: Name, Category, Description, Owner name, townCity (City/Town/Village/Suburb), Province, Village/Suburb, Full Address, Specials
    let matchesSearch = true;
    if (searchQuery.trim() !== '') {
      const q = searchQuery.toLowerCase().trim();
      const inName = biz.name.toLowerCase().includes(q);
      const inCategory = biz.category.toLowerCase().includes(q);
      const inDesc = biz.description.toLowerCase().includes(q);
      const inTown = biz.townCity.toLowerCase().includes(q);
      const inOwner = biz.ownerName.toLowerCase().includes(q);
      const inAddress = biz.physicalAddress.toLowerCase().includes(q);
      const inProvince = biz.province ? biz.province.toLowerCase().includes(q) : false;
      const inVillage = biz.villageSuburb ? biz.villageSuburb.toLowerCase().includes(q) : false;
      const inSpecials = biz.specials ? biz.specials.some(spec => spec.toLowerCase().includes(q)) : false;

      // Extract keywords (longer than 2 characters) for flexible query match
      const keywords = q.split(/\s+/).filter(k => k.length > 2);
      const keywordMatch = keywords.length > 0 && keywords.some(kw => 
        biz.name.toLowerCase().includes(kw) ||
        biz.category.toLowerCase().includes(kw) ||
        biz.description.toLowerCase().includes(kw) ||
        biz.townCity.toLowerCase().includes(kw) ||
        (biz.province && biz.province.toLowerCase().includes(kw)) ||
        (biz.villageSuburb && biz.villageSuburb.toLowerCase().includes(kw)) ||
        (biz.specials && biz.specials.some(s => s.toLowerCase().includes(kw)))
      );

      matchesSearch = inName || inCategory || inDesc || inTown || inOwner || inAddress || inProvince || inVillage || inSpecials || keywordMatch;
    }

    // 2. Category Pill Filter
    const matchesCategory = selectedCategory === 'All' || biz.category === selectedCategory;

    // 3. Location Pill Filter
    const matchesLocation = selectedLocation === 'All' || 
      biz.townCity.toLowerCase().includes(selectedLocation.toLowerCase()) ||
      (biz.province && biz.province.toLowerCase().includes(selectedLocation.toLowerCase()));

    return matchesSearch && matchesCategory && matchesLocation;
  });

  // Sort listings based on the user's preference
  const sortedBusinesses = [...filteredBusinesses].sort((a, b) => {
    const ratingA = a.rating || (((a.id.charCodeAt(0) || 7) % 5) * 0.1 + 4.5);
    const ratingB = b.rating || (((b.id.charCodeAt(0) || 7) % 5) * 0.1 + 4.5);

    const popA = a.popularity || ((a.id.charCodeAt(0) || 10) * 2);
    const popB = b.popularity || ((b.id.charCodeAt(0) || 10) * 2);

    if (sortBy === 'nearest') {
      if (userCoords) {
        const coordsA = getBusinessCoords(a);
        const coordsB = getBusinessCoords(b);
        
        const distA = getDistance(userCoords.lat, userCoords.lng, coordsA.lat, coordsA.lng);
        const distB = getDistance(userCoords.lat, userCoords.lng, coordsB.lat, coordsB.lng);
        return distA - distB;
      }
      return b.id.localeCompare(a.id);
    }

    if (sortBy === 'rating') {
      return ratingB - ratingA;
    }

    if (sortBy === 'popular') {
      return popB - popA;
    }

    // Newest default
    return b.id.localeCompare(a.id);
  });

  // Paginated Results Engine
  const totalItems = sortedBusinesses.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const paginatedBusinesses = sortedBusinesses.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  // Split paginated items for page 1 visual separation, or default list on page 2+
  const pageFeatured = currentPage === 1 ? paginatedBusinesses.slice(0, 2) : [];
  const pageLatest = currentPage === 1 ? paginatedBusinesses.slice(2) : paginatedBusinesses;

  // Define nearby distance threshold in km (50km)
  const NEARBY_THRESHOLD_KM = 50;

  // Check if any business is actually near the user's location
  const hasNearbyBusinesses = !userCoords ? true : allBusinesses.some(biz => {
    const coords = getBusinessCoords(biz);
    const dist = getDistance(userCoords.lat, userCoords.lng, coords.lat, coords.lng);
    return dist <= NEARBY_THRESHOLD_KM;
  });

  const getDistanceString = (biz: Business): string | null => {
    if (!userCoords) return null;
    const coords = getBusinessCoords(biz);
    const dist = getDistance(userCoords.lat, userCoords.lng, coords.lat, coords.lng);
    return dist < 1 ? `${(dist * 1000).toFixed(0)}m away` : `${dist.toFixed(1)}km away`;
  };

  const getFullLocationString = (biz: Business): string => {
    const parts = [];
    if (biz.villageSuburb) parts.push(biz.villageSuburb);
    if (biz.townCity) parts.push(biz.townCity);
    if (biz.province) parts.push(biz.province);
    return parts.join(", ") || "South Africa";
  };

  // Helper for slider
  const getBusinessPhotos = (biz: Business) => {
    if (biz.photos && biz.photos.length > 0) {
      return biz.photos;
    }
    return CATEGORY_GALLERIES[biz.category] || CATEGORY_GALLERIES['Services'];
  };

  const getCategoryFallbackImage = (category: string) => {
    const gallery = CATEGORY_GALLERIES[category] || CATEGORY_GALLERIES['Services'];
    return gallery[0];
  };

  // Form submission logic
  const handleFormSubmit = async () => {
    if (!currentUser) {
      alert("Please sign in to list your business.");
      return;
    }

    // Validate exactly the 10 requested fields
    const errors: Record<string, string> = {};
    if (!formData.businessName.trim()) errors.businessName = "Business Name is required";
    if (!formData.ownerName.trim()) errors.ownerName = "Owner Name is required";
    
    if (!formData.phoneNumber.trim()) {
      errors.phoneNumber = "Phone Number is required";
    }
    if (!formData.whatsappNumber.trim()) {
      errors.whatsappNumber = "WhatsApp Number is required";
    }
    
    if (!formData.emailAddress.trim()) {
      errors.emailAddress = "Email Address is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.emailAddress.trim())) {
      errors.emailAddress = "Invalid email format";
    }
    
    if (!formData.physicalAddress.trim()) errors.physicalAddress = "Physical Address is required";
    if (!formData.province.trim()) errors.province = "Province is required";
    if (!formData.villageSuburb.trim()) errors.villageSuburb = "Village / Suburb is required";
    if (!formData.city.trim()) errors.city = "City is required";
    if (!formData.category) errors.category = "Category is required";
    if (!formData.description.trim()) errors.description = "Short Description is required";

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      // scroll to top of error list
      return;
    }

    setFormErrors({});
    setIsSubmitting(true);
    try {
      const businessId = 'biz-' + Math.random().toString(36).substr(2, 9) + '-' + Date.now().toString(36);
      const uid = currentUser.uid || currentUser.id;

      // Prepare payload draft
      const draftRegistration = {
        id: businessId,
        business_name: formData.businessName.trim(),
        owner_name: formData.ownerName.trim(),
        phone_number: formData.phoneNumber.trim(),
        whatsapp_number: formData.whatsappNumber.trim(),
        email: formData.emailAddress.trim(),
        category: formData.category,
        town_city: formData.city.trim(),
        physical_address: formData.physicalAddress.trim(),
        description: formData.description.trim(),
        preferred_visit_date: "Anytime",
        additional_notes: JSON.stringify({
          province: formData.province.trim(),
          villageSuburb: formData.villageSuburb.trim(),
          userId: uid,
          startingPrice: formData.startingPrice.trim() || undefined,
          openingHours: formData.openingHours.trim() || undefined,
          specials: formData.specials.trim() || undefined,
          latitude: userCoords?.lat || -23.0471,
          longitude: userCoords?.lng || 29.9032
        }),
        is_paid: false,
        status: 'pending'
      };

      // Save draft into business_registrations table
      const saved = await dbRegisterBusinessDraft(draftRegistration);
      if (!saved) {
        throw new Error("Failed to save business draft in Supabase database.");
      }

      setPendingRegId(businessId);
      setFormStep(2); // Go to payfast checkout page

      // Fetch checkout session from backend
      const res = await fetch("/api/payfast/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: uid,
          plan: "business-registration",
          email: formData.emailAddress.trim(),
          name: formData.ownerName.trim(),
          businessId: businessId
        })
      });

      if (res.ok) {
        const data = await res.json();
        if (data.checkoutUrl) {
          setCheckoutUrl(data.checkoutUrl);
          // Auto-redirect to the secure PayFast payment gateway
          window.location.href = data.checkoutUrl;
        }
      }
    } catch (err: any) {
      alert("Registration Error: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };


  const getCleanNumberForWa = (num: string) => {
    // Sanitizes number to keep only digits
    const cleaned = num.replace(/[^0-9]/g, "");
    if (cleaned.startsWith("0")) {
      return "27" + cleaned.substring(1);
    }
    return cleaned;
  };

  const resetFormState = () => {
    setFormData({
      businessName: '',
      ownerName: '',
      phoneNumber: '',
      whatsappNumber: '',
      emailAddress: '',
      physicalAddress: '',
      province: '',
      villageSuburb: '',
      city: '',
      category: 'Services',
      description: '',
      startingPrice: '',
      openingHours: '',
      specials: ''
    });
    setFormStep(1);
    setPendingRegId('');
    setCheckoutUrl('');
    setFormErrors({});
    setSuccessState(false);
    setCurrentView('directory');
  };

  return (
    <SafeAreaView className="bg-slate-50 flex flex-col h-full justify-between" id="business-mode-container">
      
      {/* HEADER ACTION BAR */}
      <View className="px-5 py-4 bg-white border-b border-slate-100 flex flex-row items-center justify-between select-none shrink-0 shadow-3xs">
        <View className="flex flex-row items-center gap-3">
          <TouchableOpacity 
            onClick={() => {
              if (currentView !== 'directory') {
                setCurrentView('directory');
              } else {
                setMobileScreen('chat');
              }
            }}
            className="p-1.5 hover:bg-slate-100 active:scale-95 rounded-full text-slate-700 cursor-pointer transition"
            id="back-arrow-btn"
          >
            <ArrowLeft className="w-5 h-5 text-slate-700" />
          </TouchableOpacity>
          <View className="text-left">
            <Text className="text-base font-extrabold text-slate-900 tracking-tight block">Business Mode</Text>
            <Text className="text-[10px] text-slate-400 font-bold block uppercase tracking-wider">Creator X Directory</Text>
          </View>
        </View>

        {currentView === 'directory' && (
          <TouchableOpacity
            onClick={() => {
              setFormStep(1);
              setSuccessState(false);
              setCurrentView('register');
            }}
            className="bg-blue-600 hover:bg-blue-700 active:scale-97 text-white px-4 py-2 rounded-full flex flex-row items-center gap-1.5 shadow-2xs cursor-pointer transition"
            id="list-my-business-header-btn"
          >
            <PlusCircle className="w-4 h-4 text-white" />
            <Text className="text-white text-xs font-bold font-sans">List My Business</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* CORE SCREENS SCROLL AREA */}
      <ScrollView 
        className="flex-1"
        contentContainerClassName="p-4 space-y-6"
        showsVerticalScrollIndicator={false}
      >
        
        {/* VIEW 1: DIRECTORY HOMEPAGE */}
        {currentView === 'directory' && (
          <View className="space-y-6">
            
            {/* Search Input Bar & Advanced Filters */}
            <View className="space-y-4 text-left">
              <View className="flex flex-col sm:flex-row gap-2.5">
                <View className="relative flex-1 flex flex-row items-center bg-white border border-slate-200 rounded-xl px-4 py-2.5 focus-within:border-blue-500 focus-within:bg-white transition-all shadow-2xs">
                  <Search className="w-4 h-4 text-slate-400 shrink-0 mr-3" />
                  <TextInput
                    placeholder="Search by name, category, service, location..."
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    className="flex-1 text-xs bg-transparent outline-none font-sans text-slate-800 placeholder-slate-400"
                    id="directory-search-input-field"
                  />
                </View>

                {/* Near Me GPS Button */}
                <TouchableOpacity
                  onClick={handleNearMe}
                  disabled={loadingGPS}
                  className={`px-5 py-2.5 rounded-xl border flex flex-row items-center justify-center gap-2 transition-all duration-200 cursor-pointer shadow-2xs ${
                    isNearMeActive
                      ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                  id="directory-near-me-btn"
                >
                  <Navigation className={`w-4 h-4 ${isNearMeActive ? 'text-white animate-pulse' : 'text-slate-450'}`} />
                  <Text className={`text-xs font-semibold font-sans ${isNearMeActive ? 'text-white' : 'text-slate-700'}`}>
                    {loadingGPS ? 'Locating...' : isNearMeActive ? 'Near Me Active' : 'Near Me'}
                  </Text>
                  {isNearMeActive && (
                    <Text className="text-[9px] font-bold uppercase tracking-wider bg-white/20 text-white px-1.5 py-0.5 rounded-md ml-1 font-mono">
                      GPS ON
                    </Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* Filter by Location (supports townCity, Suburb, Village, Province) */}
              <View id="location-filter-section" className="space-y-2">
                <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-0.5 block">Filter by Location</Text>
                <View className="flex flex-row overflow-x-auto pb-1 gap-2 scrollbar-none">
                  {LOCATIONS.map((loc) => (
                    <TouchableOpacity
                      key={loc}
                      onClick={() => setSelectedLocation(loc)}
                      className={`px-4 py-1.5 rounded-full border whitespace-nowrap transition-all duration-150 cursor-pointer ${
                        selectedLocation === loc
                          ? 'bg-blue-600 border-blue-600 text-white shadow-xs font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <Text className={`text-xs font-medium font-sans ${selectedLocation === loc ? 'text-white' : 'text-slate-600'}`}>
                        {loc === 'All' ? 'All Locations' : loc}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Category Filter Pills */}
              <View className="space-y-2">
                <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider pl-0.5 block">Filter by Category</Text>
                <View className="flex flex-row overflow-x-auto pb-1 gap-2 scrollbar-none">
                  {categories.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-4 py-1.5 rounded-full border whitespace-nowrap transition-all duration-150 cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-blue-600 border-blue-600 text-white shadow-xs font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <Text className={`text-xs font-medium font-sans ${selectedCategory === cat ? 'text-white' : 'text-slate-600'}`}>
                        {cat === 'All' ? 'Browse All' : cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Sorting & Stats bar */}
            <View className="flex flex-row items-center justify-between px-1 select-none">
              <Text className="text-[11px] font-bold text-slate-500 font-sans block">
                {totalItems} {totalItems === 1 ? 'listing' : 'listings'} found
              </Text>
              
              <View className="flex flex-row items-center gap-1.5">
                <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">Sort by:</Text>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-white border border-slate-200 text-slate-700 text-[11px] font-bold py-1.5 px-2.5 rounded-xl outline-none focus:border-blue-400 cursor-pointer"
                  id="directory-sort-select"
                >
                  <option value="newest">Newest Listings</option>
                  <option value="rating">Highest Rated</option>
                  <option value="popular">Most Popular</option>
                  <option value="nearest">Nearest First</option>
                </select>
              </View>
            </View>

            {/* DIRECTORY EMPTY STATE */}
            {totalItems === 0 ? (
              <View className="bg-white rounded-[32px] border border-slate-200/55 p-12 items-center justify-center space-y-4 shadow-3xs text-center">
                <View className="bg-slate-50 p-4 rounded-full border border-slate-100">
                  <Building className="w-8 h-8 text-slate-400" />
                </View>
                <Text className="text-sm font-extrabold text-slate-800 block">No listings match filters</Text>
                <Text className="text-xs text-slate-400 max-w-[280px] leading-relaxed block">
                  There are currently no published listings matching this search. Try selecting another location or category.
                </Text>
              </View>
            ) : (
              <View className="space-y-6">
                
                {/* NEAR ME WARNING IF NO NEARBY LISTINGS */}
                {isNearMeActive && userCoords && !hasNearbyBusinesses && (
                  <View className="bg-amber-50/75 border border-amber-200/60 rounded-2xl p-5 flex flex-col items-center text-center space-y-2 select-none">
                    <MapPin className="w-5 h-5 text-amber-500 shrink-0" />
                    <Text className="text-sm font-extrabold text-amber-900 block">No businesses found near your current location.</Text>
                    <Text className="text-xs text-amber-750/90 leading-relaxed max-w-[320px] block font-sans">
                      There are no registered venues within {NEARBY_THRESHOLD_KM}km of your location. You can browse listings in other areas below, or disable Near Me to see all listings.
                    </Text>
                    <TouchableOpacity
                      onClick={disableNearMe}
                      className="bg-white border border-amber-200/80 hover:bg-amber-150/30 px-4 py-1.5 rounded-full active:scale-97 transition cursor-pointer mt-1"
                    >
                      <Text className="text-xs font-bold text-amber-900 font-sans text-amber-950">Show All Businesses</Text>
                    </TouchableOpacity>
                  </View>
                )}
                
                {/* FEATURED BUSINESSES */}
                {pageFeatured.length > 0 && (
                  <View className="space-y-3">
                    <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 block text-left font-mono">
                      ✦ Featured Businesses
                    </Text>
                    <View className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {pageFeatured.map((biz) => {
                        const scoreRating = biz.rating || (((biz.id.charCodeAt(0) || 7) % 5) * 0.1 + 4.5);
                        const distanceStr = getDistanceString(biz);
                        return (
                          <TouchableOpacity
                            key={biz.id}
                            onClick={() => {
                              setSelectedBusiness(biz);
                              setActivePhotoIdx(0);
                              setCurrentView('profile');
                            }}
                            className="bg-white rounded-xl overflow-hidden border border-slate-100 shadow-sm hover:shadow-md transition-all duration-350 hover:-translate-y-0.5 text-left cursor-pointer group flex flex-col"
                          >
                            <div className="h-44 w-full bg-slate-100 overflow-hidden relative shrink-0">
                              <img 
                                src={biz.photos?.[0] || getCategoryFallbackImage(biz.category)} 
                                alt={biz.name} 
                                className="w-full h-full object-cover group-hover:scale-102 transition duration-500"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute top-3 right-3 bg-blue-600 text-white px-2.5 py-1 rounded-lg shadow-sm">
                                <span className="text-[9px] font-bold uppercase tracking-wider">{biz.category}</span>
                              </div>
                            </div>
                            <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                              <div className="space-y-1">
                                <Text className="text-base font-semibold text-slate-900 group-hover:text-blue-600 transition truncate block">{biz.name}</Text>
                                <div className="flex items-center gap-1.5 my-1 select-none">
                                  <span className="text-amber-500 font-bold text-[11px]">★★★★★</span>
                                  <span className="text-[11px] font-extrabold text-slate-700">{scoreRating.toFixed(1)}</span>
                                  <span className="text-[10px] text-slate-400 font-medium">({biz.popularity || 145})</span>
                                </div>
                                <Text className="text-xs text-slate-500 line-clamp-2 leading-relaxed block">{biz.description}</Text>
                              </div>
                              <div className="pt-3 border-t border-slate-100 flex items-center justify-between shrink-0">
                                <div className="flex flex-col text-left">
                                  <div className="flex items-center gap-1 text-slate-500">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                    <span className="text-xs font-semibold text-slate-600 truncate max-w-[120px] sm:max-w-none">{getFullLocationString(biz)}</span>
                                  </div>
                                  {distanceStr && (
                                    <span className="text-[9.5px] font-bold text-blue-600 font-mono mt-0.5 ml-4.5 block">{distanceStr}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-0.5 text-blue-600 font-semibold text-xs group-hover:translate-x-0.5 transition-all">
                                  <span>View Profile</span>
                                  <ChevronRight className="w-3.5 h-3.5 text-blue-600" />
                                </div>
                              </div>
                            </div>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* LATEST BUSINESSES */}
                {pageLatest.length > 0 && (
                  <View className="space-y-3">
                    <Text className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1 block text-left font-mono">
                      ✦ Latest Businesses
                    </Text>
                    <View className="space-y-3">
                      {pageLatest.map((biz) => {
                        const scoreRating = biz.rating || (((biz.id.charCodeAt(0) || 12) % 4) * 0.1 + 4.5);
                        const distanceStr = getDistanceString(biz);
                        return (
                          <TouchableOpacity
                            key={biz.id}
                            onClick={() => {
                              setSelectedBusiness(biz);
                              setActivePhotoIdx(0);
                              setCurrentView('profile');
                            }}
                            className="bg-white rounded-xl p-4 border border-slate-100 shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 cursor-pointer flex flex-col sm:flex-row gap-4 items-stretch text-left group"
                          >
                            <div className="w-full sm:w-32 h-24 bg-slate-50 rounded-lg overflow-hidden relative shrink-0">
                              <img 
                                src={biz.photos?.[0] || getCategoryFallbackImage(biz.category)} 
                                alt={biz.name} 
                                className="w-full h-full object-cover group-hover:scale-102 transition duration-500"
                                referrerPolicy="no-referrer"
                              />
                            </div>
                            <div className="flex-1 flex flex-col justify-between py-0.5 text-left min-w-0">
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-slate-50 border border-slate-100 text-slate-500 uppercase tracking-wider">{biz.category}</span>
                                </div>
                                <Text className="text-sm font-semibold text-slate-900 group-hover:text-blue-600 transition block truncate">{biz.name}</Text>
                                <div className="flex items-center gap-1 my-0.5 select-none">
                                  <span className="text-amber-500 font-bold text-[10px]">★</span>
                                  <span className="text-[10.5px] font-extrabold text-slate-700">{scoreRating.toFixed(1)}</span>
                                  <span className="text-[10px] text-slate-400">({biz.popularity || 145})</span>
                                </div>
                                <Text className="text-[11px] text-slate-450 font-sans block truncate font-semibold">Owner: {biz.ownerName}</Text>
                                <Text className="text-xs text-slate-500 line-clamp-1 leading-relaxed block font-sans">{biz.description}</Text>
                              </div>
                              
                              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                                <div className="flex flex-col text-left">
                                  <div className="flex items-center gap-1 text-slate-500">
                                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                    <span className="text-xs font-semibold text-slate-600 truncate max-w-[130px] sm:max-w-none">{getFullLocationString(biz)}</span>
                                  </div>
                                  {distanceStr && (
                                    <span className="text-[9.5px] font-bold text-blue-600 font-mono mt-0.5 ml-4.5 block">{distanceStr}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-0.5 text-blue-600 font-semibold text-xs group-hover:translate-x-0.5 transition-all">
                                  <span>View Profile</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </div>
                              </div>
                            </div>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}

                {/* PAGINATION CONTROLS */}
                {totalPages > 1 && (
                  <View className="flex flex-row items-center justify-between bg-white border border-slate-150 p-3 rounded-2xl shadow-3xs select-none">
                    <TouchableOpacity
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className={`px-3 py-1.5 rounded-xl border transition flex flex-row items-center gap-1 ${
                        currentPage === 1
                          ? 'bg-slate-50 border-slate-150 text-slate-300 cursor-not-allowed'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <Text className={`text-[10px] font-extrabold ${currentPage === 1 ? 'text-slate-300' : 'text-slate-600'}`}>Previous</Text>
                    </TouchableOpacity>

                    <Text className="text-[11px] font-bold text-slate-500 font-sans">
                      Page <strong className="text-slate-800">{currentPage}</strong> of {totalPages}
                    </Text>

                    <TouchableOpacity
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      className={`px-3 py-1.5 rounded-xl border transition flex flex-row items-center gap-1 ${
                        currentPage === totalPages
                          ? 'bg-slate-50 border-slate-150 text-slate-300 cursor-not-allowed'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <Text className={`text-[10px] font-extrabold ${currentPage === totalPages ? 'text-slate-300' : 'text-slate-600'}`}>Next</Text>
                    </TouchableOpacity>
                  </View>
                )}

              </View>
            )}

          </View>
        )}

        {/* VIEW 2: BUSINESS APPLICATION FORM */}
        {currentView === 'register' && (
          <View className="space-y-4">
            
            {!successState ? (
              <View className="bg-white p-5 border border-slate-200/55 rounded-[28px] space-y-5 shadow-3xs text-left">
                <View className="border-b border-slate-100 pb-3">
                  <Text className="text-base font-extrabold text-slate-900 block">List My Business Application</Text>
                  <Text className="text-xs text-slate-400 mt-1 block leading-relaxed font-sans">
                    Complete this quick form to register your business draft. A physical inspection listing fee of <strong className="text-blue-600 font-bold">R159</strong> is required to submit.
                  </Text>
                </View>

                {formStep === 1 ? (
                  <View className="space-y-6">
                    
                    {/* SECTION 1: Business Information */}
                    <View className="bg-slate-50/50 p-5 border border-slate-200/60 rounded-[20px] space-y-4">
                      <View className="border-b border-slate-200 pb-2 mb-2">
                        <Text className="text-[10px] font-extrabold text-blue-600 uppercase tracking-widest block">SECTION 1</Text>
                        <Text className="text-sm font-black text-slate-850 block mt-0.5">Business Information</Text>
                      </View>
                      
                      {/* Business Name */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Business Name *</Text>
                        <TextInput
                          placeholder="e.g. Cape Town Artisan Bakers"
                          value={formData.businessName}
                          onChangeText={(t) => setFormData(p => ({ ...p, businessName: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                        {formErrors.businessName && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.businessName}</Text>}
                      </View>

                      {/* Business Category */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Business Category *</Text>
                        <select
                          value={formData.category}
                          onChange={(e) => setFormData(p => ({ ...p, category: e.target.value }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans cursor-pointer h-[46px] text-slate-800"
                        >
                          {categories.filter(c => c !== 'All').map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </View>

                      {/* Description */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Short Business Description *</Text>
                        <TextInput
                          multiline
                          numberOfLines={4}
                          placeholder="What services or products do you offer? Share a brief background..."
                          value={formData.description}
                          onChangeText={(t) => setFormData(p => ({ ...p, description: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800 block"
                        />
                        {formErrors.description && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.description}</Text>}
                      </View>
                    </View>

                    {/* SECTION 2: Owner Information */}
                    <View className="bg-slate-50/50 p-5 border border-slate-200/60 rounded-[20px] space-y-4">
                      <View className="border-b border-slate-200 pb-2 mb-2">
                        <Text className="text-[10px] font-extrabold text-blue-600 uppercase tracking-widest block">SECTION 2</Text>
                        <Text className="text-sm font-black text-slate-850 block mt-0.5">Owner Information</Text>
                      </View>

                      {/* Owner Name */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Owner Name *</Text>
                        <TextInput
                          placeholder="e.g. John Doe"
                          value={formData.ownerName}
                          onChangeText={(t) => setFormData(p => ({ ...p, ownerName: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                        {formErrors.ownerName && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.ownerName}</Text>}
                      </View>

                      {/* Grid for Contacts */}
                      <View className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Phone Number */}
                        <View className="space-y-1.5">
                          <Text className="text-xs font-bold text-slate-700 block">Phone Number *</Text>
                          <TextInput
                            placeholder="e.g. +27 82 123 4567"
                            value={formData.phoneNumber}
                            onChangeText={(t) => setFormData(p => ({ ...p, phoneNumber: t }))}
                            className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                          />
                          {formErrors.phoneNumber && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.phoneNumber}</Text>}
                        </View>

                        {/* WhatsApp Number */}
                        <View className="space-y-1.5">
                          <Text className="text-xs font-bold text-slate-700 block">WhatsApp Number *</Text>
                          <TextInput
                            placeholder="e.g. +27 82 123 4567"
                            value={formData.whatsappNumber}
                            onChangeText={(t) => setFormData(p => ({ ...p, whatsappNumber: t }))}
                            className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                          />
                          {formErrors.whatsappNumber && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.whatsappNumber}</Text>}
                        </View>
                      </View>

                      {/* Email */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Email Address *</Text>
                        <TextInput
                          placeholder="owner@mybusiness.co.za"
                          value={formData.emailAddress}
                          onChangeText={(t) => setFormData(p => ({ ...p, emailAddress: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                        {formErrors.emailAddress && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.emailAddress}</Text>}
                      </View>
                    </View>

                    {/* SECTION 3: Business Location */}
                    <View className="bg-slate-50/50 p-5 border border-slate-200/60 rounded-[20px] space-y-4">
                      <View className="border-b border-slate-200 pb-2 mb-2">
                        <Text className="text-[10px] font-extrabold text-blue-600 uppercase tracking-widest block">SECTION 3</Text>
                        <Text className="text-sm font-black text-slate-850 block mt-0.5">Business Location</Text>
                      </View>

                      {/* Grid for Province and City */}
                      <View className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Province */}
                        <View className="space-y-1.5">
                          <Text className="text-xs font-bold text-slate-700 block">Province *</Text>
                          <TextInput
                            placeholder="e.g. Limpopo"
                            value={formData.province}
                            onChangeText={(t) => setFormData(p => ({ ...p, province: t }))}
                            className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                          />
                          {formErrors.province && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.province}</Text>}
                        </View>

                        {/* City / Town */}
                        <View className="space-y-1.5">
                          <Text className="text-xs font-bold text-slate-700 block">Town / City *</Text>
                          <TextInput
                            placeholder="e.g. Makhado"
                            value={formData.city}
                            onChangeText={(t) => setFormData(p => ({ ...p, city: t }))}
                            className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                          />
                          {formErrors.city && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.city}</Text>}
                        </View>
                      </View>

                      {/* Village / Suburb */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Village / Suburb *</Text>
                        <TextInput
                          placeholder="e.g. Madombidzha"
                          value={formData.villageSuburb}
                          onChangeText={(t) => setFormData(p => ({ ...p, villageSuburb: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                        {formErrors.villageSuburb && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.villageSuburb}</Text>}
                      </View>

                      {/* Full Address */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Full Address *</Text>
                        <TextInput
                          placeholder="e.g. Stand 123, Madombidzha, Makhado"
                          value={formData.physicalAddress}
                          onChangeText={(t) => setFormData(p => ({ ...p, physicalAddress: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                        {formErrors.physicalAddress && <Text className="text-red-500 text-[10px] pl-1 block font-bold">{formErrors.physicalAddress}</Text>}
                      </View>

                      {/* GPS Location Indicator */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">GPS Location</Text>
                        <View className="bg-white p-3.5 border border-slate-200/75 rounded-xl flex flex-row items-center justify-between">
                          <View className="flex flex-row items-center gap-2">
                            <Navigation className="w-4 h-4 text-blue-500 shrink-0" />
                            <Text className="text-[11px] text-slate-550 font-sans">
                              {userCoords ? `Lat: ${userCoords.lat.toFixed(4)}, Lng: ${userCoords.lng.toFixed(4)}` : "Click capture to secure GPS coords"}
                            </Text>
                          </View>
                          <TouchableOpacity 
                            onClick={handleNearMe}
                            className="bg-blue-50 border border-blue-100 hover:bg-blue-100 px-3 py-1.5 rounded-lg active:scale-97 cursor-pointer"
                          >
                            <Text className="text-[10px] text-blue-700 font-bold font-sans">
                              {loadingGPS ? "Fetching GPS..." : userCoords ? "Re-fetch GPS" : "Capture Location"}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>

                    {/* SECTION 4: Business Details */}
                    <View className="bg-slate-50/50 p-5 border border-slate-200/60 rounded-[20px] space-y-4">
                      <View className="border-b border-slate-200 pb-2 mb-2">
                        <Text className="text-[10px] font-extrabold text-blue-600 uppercase tracking-widest block">SECTION 4</Text>
                        <Text className="text-sm font-black text-slate-850 block mt-0.5">Business Details</Text>
                      </View>

                      {/* Opening Hours */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Opening Hours (Optional)</Text>
                        <TextInput
                          placeholder="e.g. Monday–Friday: 08:00–17:00, Saturday: 08:00–14:00"
                          value={formData.openingHours}
                          onChangeText={(t) => setFormData(p => ({ ...p, openingHours: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                      </View>

                      {/* Starting Price */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Starting Price (Optional)</Text>
                        <TextInput
                          placeholder="e.g. Starting from R150"
                          value={formData.startingPrice}
                          onChangeText={(t) => setFormData(p => ({ ...p, startingPrice: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                      </View>

                      {/* Current Specials */}
                      <View className="space-y-1.5">
                        <Text className="text-xs font-bold text-slate-700 block">Current Specials (Optional)</Text>
                        <TextInput
                          placeholder="e.g. Hair wash + braids from R350"
                          value={formData.specials}
                          onChangeText={(t) => setFormData(p => ({ ...p, specials: t }))}
                          className="w-full text-xs p-3.5 bg-white border border-slate-200/70 rounded-xl outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all font-sans text-slate-800"
                        />
                      </View>
                    </View>

                    <TouchableOpacity
                      onClick={handleFormSubmit}
                      disabled={isSubmitting}
                      className={`w-full py-4 rounded-xl flex flex-row items-center justify-center mt-4 cursor-pointer select-none ${
                        isSubmitting ? 'bg-blue-400' : 'bg-blue-600 hover:bg-blue-700 active:scale-98'
                      }`}
                      id="form-submit-next-btn"
                    >
                      <Text className="text-white font-bold text-xs font-sans">
                        {isSubmitting ? 'Saving Draft...' : 'Proceed to Payment (R159)'}
                      </Text>
                    </TouchableOpacity>

                  </View>
                ) : (
                  
                  /* GATEWAY AND SIMULATOR SCREEN */
                  <View className="py-8 items-center justify-center space-y-6 text-center">
                    <View className="bg-blue-50 p-4 rounded-full">
                      <Building className="w-10 h-10 text-blue-600" />
                    </View>
                    <View className="space-y-2">
                      <Text className="text-lg font-black text-slate-900 block font-sans">Business Listing Fee</Text>
                      <Text className="text-xs text-slate-400 leading-normal max-w-sm block font-sans">
                        Your application for <strong className="text-slate-700 font-bold">{formData.businessName}</strong> has been registered. Listing is priced at <strong className="text-blue-600 font-black">R159</strong> one-off.
                      </Text>
                    </View>

                    <View className="w-full space-y-3 pt-3">
                      {checkoutUrl ? (
                        <TouchableOpacity
                          onClick={() => { window.location.href = checkoutUrl; }}
                          className="w-full bg-blue-600 hover:bg-blue-700 py-3.5 rounded-full text-center cursor-pointer flex flex-row justify-center items-center gap-2"
                        >
                          <Text className="text-white text-xs font-bold font-sans">Redirect to PayFast Gate</Text>
                        </TouchableOpacity>
                      ) : (
                        <View className="flex flex-row items-center justify-center gap-2 py-2">
                          <View className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                          <Text className="text-xs text-slate-500 font-medium font-sans">Creating secure PayFast gateway...</Text>
                        </View>
                      )}
                    </View>

                    <TouchableOpacity
                      onClick={() => setFormStep(1)}
                      className="pt-2 text-slate-400 hover:text-slate-650 cursor-pointer"
                    >
                      <Text className="text-xs font-bold underline font-sans">Edit application details</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ) : (
              
              /* SUCCESS MESSAGE SCREEN */
              <View className="bg-white p-6 border border-slate-250/60 rounded-[32px] shadow-md text-center py-10 space-y-6">
                <div className="mx-auto bg-emerald-50 border border-emerald-100 p-4 rounded-full w-16 h-16 flex items-center justify-center shadow-2xs">
                  <Check className="w-8 h-8 text-emerald-600 stroke-[3]" />
                </div>
                
                <View className="space-y-4">
                  <Text className="text-lg font-black text-slate-900 block leading-tight font-sans">
                    Thank you for listing your business.
                  </Text>
                  
                  <View className="bg-slate-50 border border-slate-100 p-5 rounded-2xl text-left">
                    <Text className="text-xs text-slate-600 leading-relaxed block font-sans">
                      Our Creator X Business Team will contact you within 24 hours.
                    </Text>
                    <Text className="text-xs text-slate-600 leading-relaxed block font-sans mt-3">
                      We will personally visit your business, interview you, take professional photographs, verify your business information and prepare your listing before publishing it.
                    </Text>
                  </View>

                  <div className="bg-amber-50/65 border border-amber-200 p-4 rounded-xl text-left flex gap-2.5 items-start">
                    <Info className="w-4.5 h-4.5 text-amber-600 shrink-0 mt-0.5" />
                    <View className="flex-1">
                      <Text className="text-[10px] font-bold uppercase tracking-widest text-amber-800 block">Verification Status: Pending</Text>
                      <Text className="text-[11px] text-amber-700 mt-0.5 leading-relaxed block font-sans">
                        As requested, photos are not uploaded by owners. The Orbit staff team will take care of all media, copywriting, and geolocating before making it public.
                      </Text>
                    </View>
                  </div>
                </View>

                <TouchableOpacity
                  onClick={resetFormState}
                  className="w-full bg-blue-600 hover:bg-blue-700 py-3.5 rounded-full text-center cursor-pointer shadow-2xs transition"
                >
                  <Text className="text-white text-xs font-bold font-sans">Return to Business Directory</Text>
                </TouchableOpacity>
              </View>
            )}

          </View>
        )}
                {/* VIEW 3: DETAILED BUSINESS PROFILE SCREEN */}
        {currentView === 'profile' && selectedBusiness && (
          <div className="space-y-8 text-left max-w-4xl mx-auto" id="detailed-business-profile-view">
            
            {/* Top Navigation Bar / Breadcrumb */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 select-none">
              <button
                type="button"
                onClick={() => {
                  setCurrentView('directory');
                  setActivePhotoIdx(0);
                }}
                className="flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-slate-500" />
                <span>Back to Directory</span>
              </button>
              
              <span className="text-[11px] font-medium text-slate-400">
                {selectedBusiness.townCity}, {selectedBusiness.province || 'South Africa'}
              </span>
            </div>

            {/* Photo Gallery & Main Hero Image */}
            <div className="space-y-3">
              <div className="relative h-72 sm:h-96 w-full bg-slate-100 rounded-2xl overflow-hidden shadow-xs">
                <img 
                  src={getBusinessPhotos(selectedBusiness)[activePhotoIdx]} 
                  alt={selectedBusiness.name} 
                  className="w-full h-full object-cover transition-all duration-300"
                  referrerPolicy="no-referrer"
                />
                
                {/* Category badge */}
                <div className="absolute top-4 left-4 bg-slate-900/80 backdrop-blur-md text-white px-3.5 py-1 rounded-full shadow-sm">
                  <span className="text-[10px] font-bold uppercase tracking-wider">{selectedBusiness.category}</span>
                </div>

                {/* Verified badge */}
                <div className="absolute top-4 right-4 bg-emerald-600/90 backdrop-blur-md text-white px-3 py-1 rounded-full shadow-sm flex items-center gap-1.5">
                  <CheckCircle className="w-3.5 h-3.5 text-white" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Verified Business</span>
                </div>
              </div>

              {/* Photo Gallery Thumbnail Row */}
              {getBusinessPhotos(selectedBusiness).length > 1 && (
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                  {getBusinessPhotos(selectedBusiness).map((photo, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      className={`relative w-20 h-14 rounded-xl overflow-hidden cursor-pointer transition shrink-0 ${
                        activePhotoIdx === idx 
                          ? 'ring-2 ring-blue-600 ring-offset-2 opacity-100' 
                          : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img src={photo} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Business Header Info: No cards, clear typography and generous whitespace */}
            <div className="pb-6 border-b border-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 uppercase tracking-wider">
                    <span>{selectedBusiness.category}</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-slate-500 capitalize">{selectedBusiness.villageSuburb || selectedBusiness.townCity}</span>
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                    {selectedBusiness.name}
                  </h1>

                  <div className="flex items-center gap-2 select-none pt-1">
                    <span className="text-amber-500 font-bold text-sm">★★★★★</span>
                    <span className="text-xs font-bold text-slate-800">
                      {(selectedBusiness.rating || 4.9).toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400">
                      ({selectedBusiness.popularity || 145} reviews)
                    </span>
                    {selectedBusiness.ownerName && (
                      <>
                        <span className="text-slate-300">•</span>
                        <span className="text-xs text-slate-500 font-medium">
                          Managed by {selectedBusiness.ownerName}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Quick Action Bar (Call / WhatsApp) */}
                <div className="flex items-center gap-2 flex-wrap shrink-0 pt-2 sm:pt-0">
                  {(selectedBusiness.whatsappNumber || selectedBusiness.phoneNumber) && (
                    <a
                      href={`https://wa.me/${getCleanNumberForWa(selectedBusiness.whatsappNumber || selectedBusiness.phoneNumber || "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs cursor-pointer"
                    >
                      <svg className="w-4 h-4 fill-current text-white shrink-0" viewBox="0 0 24 24">
                        <path d="M12.012 2c-5.506 0-9.985 4.479-9.985 9.985 0 1.758.459 3.411 1.259 4.867l-1.337 4.89 5.011-1.315c1.4.761 2.986 1.191 4.671 1.191 5.506 0 9.985-4.479 9.985-9.985 0-5.506-4.479-9.985-9.985-9.985zm0 1.624c4.61 0 8.361 3.75 8.361 8.361s-3.751 8.361-8.361 8.361c-1.564 0-3.023-.432-4.279-1.183l-.307-.184-3.181.834.849-3.102-.202-.321c-.815-1.298-1.242-2.808-1.242-4.405 0-4.611 3.75-8.361 8.361-8.361zm-3.411 4.84c-.187 0-.395.037-.562.186-.167.149-.637.624-.637 1.524 0 .901.656 1.77.747 1.895.092.125 1.263 1.93 3.061 2.705.428.185.762.294 1.022.378.43.136.822.117 1.131.071.344-.051 1.06-.433 1.209-.851.15-.418.15-.776.105-.851-.045-.075-.165-.12-.345-.21-.18-.09-1.06-.524-1.224-.584-.165-.06-.285-.09-.395.075-.12.165-.435.54-.539.66-.105.119-.21.134-.39.045-.18-.09-.76-.28-1.448-.894-.535-.477-.896-1.066-1.001-1.246-.105-.18-.011-.277.079-.366.081-.08.18-.21.27-.315.09-.105.12-.18.18-.3.06-.12.03-.225-.015-.315-.045-.09-.395-.953-.541-1.306-.142-.343-.287-.297-.395-.302-.102-.005-.221-.005-.34-.005z"/>
                      </svg>
                      <span>WhatsApp</span>
                    </a>
                  )}

                  {selectedBusiness.phoneNumber && (
                    <a
                      href={`tel:${selectedBusiness.phoneNumber}`}
                      className="px-4 py-2.5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 text-white" />
                      <span>Call</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleShareBusiness}
                    className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                    title="Share Business"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {copiedShare && (
                <div className="mt-3 text-xs text-emerald-600 font-semibold flex items-center gap-1.5 animate-fade-in">
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Business details copied to clipboard!</span>
                </div>
              )}
            </div>

            {/* Profile Content: Flowing layout with whitespace & subtle dividers */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pt-1">
              
              {/* Left Column: About, Hours, Pricing & Specials (7 cols) */}
              <div className="md:col-span-7 space-y-8 text-left">
                
                {/* About Section */}
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                    About the Business
                  </h2>
                  <p className="text-sm text-slate-700 leading-relaxed font-sans">
                    {selectedBusiness.description}
                  </p>
                </div>

                {/* Pricing & Specials: Clean typography, no card containers */}
                {(selectedBusiness.startingPrice || (selectedBusiness.specials && selectedBusiness.specials.length > 0)) && (
                  <div className="pt-6 border-t border-slate-100 space-y-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                      Pricing & Promotions
                    </h2>

                    {selectedBusiness.startingPrice && (
                      <div className="flex items-center gap-3">
                        <Tag className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="text-xs text-slate-500 font-medium">Starting from:</span>
                        <span className="text-sm font-bold text-slate-900">
                          {selectedBusiness.startingPrice.toUpperCase().includes("R") 
                            ? selectedBusiness.startingPrice 
                            : `R${selectedBusiness.startingPrice}`}
                        </span>
                      </div>
                    )}

                    {selectedBusiness.specials && selectedBusiness.specials.length > 0 && (
                      <div className="space-y-2 pt-1">
                        <span className="text-xs font-semibold text-amber-700 block">Current Specials:</span>
                        <div className="space-y-2">
                          {selectedBusiness.specials.map((special, index) => (
                            <div key={index} className="flex items-start gap-2.5 text-xs text-slate-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                              <span className="leading-relaxed font-medium">{special}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Business Hours: Clean schedule list, no box */}
                <div className="pt-6 border-t border-slate-100 space-y-4">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                      Business Hours
                    </h2>
                  </div>

                  <div className="space-y-2 pl-6">
                    {(() => {
                      const hoursStr = selectedBusiness.openingHours || "Monday–Friday: 08:00–17:00, Saturday: 08:00–14:00, Sunday: Closed";
                      const lines = hoursStr.split(/[,\n]/).map(l => l.trim()).filter(Boolean);
                      return lines.map((line, lidx) => {
                        const parts = line.split(':');
                        const day = parts[0];
                        const time = parts.slice(1).join(':').trim();
                        return (
                          <div key={lidx} className="flex items-center justify-between text-xs py-1 border-b border-slate-50">
                            <span className="font-semibold text-slate-700">{day}</span>
                            <span className="text-slate-500">{time || 'Open'}</span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

              </div>

              {/* Right Column: Contact info, Location & Map, Channels (5 cols) */}
              <div className="md:col-span-5 space-y-8 text-left">
                
                {/* Contact Channels: Clean list, no boxed container */}
                <div className="space-y-4">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                    Direct Contact
                  </h2>

                  <div className="space-y-3 text-xs">
                    {selectedBusiness.phoneNumber && (
                      <a 
                        href={`tel:${selectedBusiness.phoneNumber}`}
                        className="flex items-center gap-3 text-slate-700 hover:text-blue-600 transition group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-blue-50 text-slate-600 group-hover:text-blue-600 flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Phone</span>
                          <span className="font-bold text-slate-900">{selectedBusiness.phoneNumber}</span>
                        </div>
                      </a>
                    )}

                    {(selectedBusiness.whatsappNumber || selectedBusiness.phoneNumber) && (
                      <a 
                        href={`https://wa.me/${getCleanNumberForWa(selectedBusiness.whatsappNumber || selectedBusiness.phoneNumber || "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 text-slate-700 hover:text-emerald-600 transition group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                            <path d="M12.012 2c-5.506 0-9.985 4.479-9.985 9.985 0 1.758.459 3.411 1.259 4.867l-1.337 4.89 5.011-1.315c1.4.761 2.986 1.191 4.671 1.191 5.506 0 9.985-4.479 9.985-9.985 0-5.506-4.479-9.985-9.985-9.985zm0 1.624c4.61 0 8.361 3.75 8.361 8.361s-3.751 8.361-8.361 8.361c-1.564 0-3.023-.432-4.279-1.183l-.307-.184-3.181.834.849-3.102-.202-.321c-.815-1.298-1.242-2.808-1.242-4.405 0-4.611 3.75-8.361 8.361-8.361zm-3.411 4.84c-.187 0-.395.037-.562.186-.167.149-.637.624-.637 1.524 0 .901.656 1.77.747 1.895.092.125 1.263 1.93 3.061 2.705.428.185.762.294 1.022.378.43.136.822.117 1.131.071.344-.051 1.06-.433 1.209-.851.15-.418.15-.776.105-.851-.045-.075-.165-.12-.345-.21-.18-.09-1.06-.524-1.224-.584-.165-.06-.285-.09-.395.075-.12.165-.435.54-.539.66-.105.119-.21.134-.39.045-.18-.09-.76-.28-1.448-.894-.535-.477-.896-1.066-1.001-1.246-.105-.18-.011-.277.079-.366.081-.08.18-.21.27-.315.09-.105.12-.18.18-.3.06-.12.03-.225-.015-.315-.045-.09-.395-.953-.541-1.306-.142-.343-.287-.297-.395-.302-.102-.005-.221-.005-.34-.005z"/>
                          </svg>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">WhatsApp</span>
                          <span className="font-bold text-slate-900">{selectedBusiness.whatsappNumber || selectedBusiness.phoneNumber}</span>
                        </div>
                      </a>
                    )}

                    {selectedBusiness.email && (
                      <a 
                        href={`mailto:${selectedBusiness.email}`}
                        className="flex items-center gap-3 text-slate-700 hover:text-blue-600 transition group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-blue-50 text-slate-600 group-hover:text-blue-600 flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">Email</span>
                          <span className="font-bold text-slate-900 truncate block">{selectedBusiness.email}</span>
                        </div>
                      </a>
                    )}

                    {selectedBusiness.socialMediaLinks?.website && (
                      <a 
                        href={selectedBusiness.socialMediaLinks.website}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-3 text-slate-700 hover:text-blue-600 transition group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <Globe className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] text-slate-400 block">Website</span>
                          <span className="font-bold text-blue-600 truncate block">Visit Official Website</span>
                        </div>
                      </a>
                    )}
                  </div>
                </div>

                {/* Location & Navigation Map */}
                <div className="pt-6 border-t border-slate-100 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-mono">
                      Location & Directions
                    </h2>
                    <a
                      href={
                        selectedBusiness.latitude !== undefined && selectedBusiness.longitude !== undefined
                          ? `https://www.google.com/maps/search/?api=1&query=${selectedBusiness.latitude},${selectedBusiness.longitude}`
                          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              [selectedBusiness.name, selectedBusiness.physicalAddress, selectedBusiness.villageSuburb, selectedBusiness.townCity, selectedBusiness.province].filter(Boolean).join(', ')
                            )}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Open in Maps</span>
                    </a>
                  </div>

                  {/* Clean Visual Map Section */}
                  <div className="rounded-2xl overflow-hidden bg-slate-100 relative h-40 flex items-center justify-center">
                    <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
                      backgroundImage: "radial-gradient(#2563eb 1.2px, transparent 1.2px), radial-gradient(#2563eb 1.2px, transparent 1.2px)",
                      backgroundSize: "20px 20px",
                      backgroundPosition: "0 0, 10px 10px"
                    }} />
                    
                    <div className="relative z-10 flex flex-col items-center text-center p-3">
                      <div className="w-9 h-9 bg-blue-600 rounded-full flex items-center justify-center shadow-md text-white mb-1.5">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-slate-900 bg-white/90 backdrop-blur-xs px-2.5 py-0.5 rounded-md shadow-xs">
                        {selectedBusiness.villageSuburb ? `${selectedBusiness.villageSuburb}, ${selectedBusiness.townCity}` : selectedBusiness.townCity}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 font-medium leading-relaxed">
                    {[selectedBusiness.physicalAddress, selectedBusiness.villageSuburb, selectedBusiness.townCity, selectedBusiness.province].filter(Boolean).join(", ")}
                  </p>
                </div>

                {/* Back to directory button */}
                <div className="pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentView('directory');
                      setActivePhotoIdx(0);
                    }}
                    className="w-full py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition cursor-pointer"
                  >
                    Back to All Businesses
                  </button>
                </div>

              </div>

            </div>

          </div>
        )}

      </ScrollView>

      {/* Location Permission Modal for Android / Overlay / Permission Failures */}
      <AnimatePresence>
        {showLocationPermissionModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-fade-in">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              className="bg-white border border-slate-200/80 rounded-2xl max-w-md w-full p-6 shadow-2xl relative overflow-hidden space-y-5 text-left"
            >
              <div className="flex items-start justify-between">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                  <Navigation className="w-6 h-6 text-blue-600" />
                </div>
                <button
                  onClick={() => setShowLocationPermissionModal(false)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2">
                <Text className="text-lg font-black text-slate-900 tracking-tight font-sans block">
                  Location Permission Needed
                </Text>
                <div className="text-xs text-slate-600 leading-relaxed font-sans space-y-2 block">
                  <p className="block">
                    Creator X couldn't request your location because another app is displaying over your screen.
                  </p>
                  <p className="block">
                    Please close any floating bubbles, chat heads, screen overlays, or screen recording tools and try again.
                  </p>
                  <p className="block font-medium text-slate-700">
                    You can also continue by selecting your city manually.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-2">
                <button
                  onClick={() => {
                    setShowLocationPermissionModal(false);
                    setTimeout(() => {
                      handleNearMe();
                    }, 200);
                  }}
                  className="w-full sm:flex-1 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold py-3 px-4 rounded-xl text-xs transition cursor-pointer shadow-xs text-center flex items-center justify-center gap-2"
                >
                  <Navigation className="w-4 h-4 text-white" />
                  <span>Try Again</span>
                </button>

                <button
                  onClick={() => {
                    setShowLocationPermissionModal(false);
                    setTimeout(() => {
                      document.getElementById('location-filter-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 200);
                  }}
                  className="w-full sm:flex-1 bg-slate-100 hover:bg-slate-200 active:scale-98 text-slate-700 border border-slate-200 font-bold py-3 px-4 rounded-xl text-xs transition cursor-pointer text-center flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4 text-slate-500" />
                  <span>Choose City Instead</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </SafeAreaView>
  );
}
