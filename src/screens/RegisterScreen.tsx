import React, { useState } from 'react';
import { View, Text, SafeAreaView, TouchableOpacity, TextInput } from '../components/ReactNativeShim';
import { Compass, Mail, Lock, User, AlertCircle } from '../components/Icons';
import { useAppState } from '../services/state';
import { UserPlan, UserProfile, ReferralRecord } from '../types';
import { supabase, dbUpsertProfile, dbUpsertReferral, generateAgentId, dbFetchProfileByAgentId, getReferralLink } from '../services/supabase';

export const RegisterScreen: React.FC = () => {
  const { users, setUsers, referrals, setReferrals, setCurrentUser, setMobileScreen, invitedByCode } = useAppState();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleSignUp = async () => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            prompt: 'select_account',
            access_type: 'offline'
          }
        }
      });
      if (error) {
        console.error('Google signup error:', error);
        setError(error.message);
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Google Sign-Up failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email.trim() || !password.trim() || !name.trim() || !username.trim()) {
      setError("Please fill out all input credentials.");
      return;
    }
    const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (cleanUsername.length < 3) {
      setError("Username must be at least 3 characters.");
      return;
    }
    if (password.length < 5) {
      setError("Password must be at least 5 characters.");
      return;
    }

    // Check if user already exists locally
    if (users.some(u => u.email.toLowerCase() === email.toLowerCase() || u.username === cleanUsername)) {
      setError("Email or username already registered. Tap Sign In.");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      // 1. Attempt Supabase Auth Sign Up
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password: password.trim(),
        options: {
          data: {
            name: name.trim(),
            username: cleanUsername
          }
        }
      });

      if (signUpError) {
        throw signUpError;
      }

      const registeredUid = data.user?.id || "usr-" + Date.now();
      const agentId = generateAgentId();
      const refLink = getReferralLink(agentId);
      
      const newProf: UserProfile = {
        uid: registeredUid,
        name: name.trim(),
        username: cleanUsername,
        email: email.trim(),
        plan: UserPlan.FREE,
        subscription_status: 'free',
        chat_count_today: 0,
        image_count_today: 0,
        file_upload_count_today: 0,
        camera_upload_count_today: 0,
        last_reset_time: new Date().toISOString(),
        subscription_start_date: "",
        subscription_end_date: "",
        cancelled_at: "",
        refund_requested: false,
        refund_request_date: "",
        agentStatus: true,
        balance: 0,
        referralCode: agentId,
        agent_id: agentId,
        agentId: agentId,
        referral_link: refLink,
        referralLink: refLink,
        referredBy: null,
        referred_by: null,
        verifiedReferrals: 0,
        verified_referrals: 0,
        createdAt: new Date().toISOString()
      };

      // Trace invitedBy referral
      const refCodeToTrace = (invitedByCode || localStorage.getItem("orbit_invited_by_code") || "").trim();
      if (refCodeToTrace) {
        let matchReferrer = users.find(u => u.agent_id === refCodeToTrace || u.referralCode === refCodeToTrace);
        if (!matchReferrer) {
          matchReferrer = await dbFetchProfileByAgentId(refCodeToTrace);
        }
        if (matchReferrer) {
          const referrerAgentId = matchReferrer.agent_id || matchReferrer.referralCode || refCodeToTrace;
          newProf.referredBy = referrerAgentId;
          newProf.referred_by = referrerAgentId;

          const newRefLog: ReferralRecord = {
            id: "ref-" + Date.now(),
            referrerId: matchReferrer.uid,
            referredUserId: registeredUid,
            referredName: name.trim(),
            reward: 10.00,
            status: "Verified",
            timestamp: new Date().toISOString()
          };
          setReferrals(prev => [newRefLog, ...prev]);
          await dbUpsertReferral(newRefLog);

          // Credit referring agent
          const currentVerified = Number(matchReferrer.verified_referrals ?? matchReferrer.verifiedReferrals ?? 0);
          const newVerified = currentVerified + 1;
          const currentBal = Number(matchReferrer.balance || 0);
          const newBal = currentBal + 10.00;

          await supabase.from('profiles').update({
            verified_referrals: newVerified,
            verified_referrals_count: newVerified,
            balance: newBal
          }).eq('id', matchReferrer.uid);

          setUsers(prev => prev.map(u => u.uid === matchReferrer.uid ? {
            ...u,
            verified_referrals: newVerified,
            verifiedReferrals: newVerified,
            balance: newBal
          } : u));
        }
      }

      // Upsert profile directly into Supabase Profiles
      await dbUpsertProfile(newProf);

      setUsers(prev => [newProf, ...prev]);
      setCurrentUser(newProf);
      setMobileScreen("chat");
    } catch (err: any) {
      console.warn("Supabase auth signUp error, falling back to local registration: ", err);
      // Fallback
      const newUid = "usr-" + Date.now();
      const agentId = generateAgentId();
      const refLink = getReferralLink(agentId);

      const newProf: UserProfile = {
        uid: newUid,
        name: name.trim(),
        username: cleanUsername,
        email: email.trim(),
        plan: UserPlan.FREE,
        subscription_status: 'free',
        chat_count_today: 0,
        image_count_today: 0,
        file_upload_count_today: 0,
        camera_upload_count_today: 0,
        last_reset_time: new Date().toISOString(),
        subscription_start_date: "",
        subscription_end_date: "",
        cancelled_at: "",
        refund_requested: false,
        refund_request_date: "",
        agentStatus: true,
        balance: 0,
        referralCode: agentId,
        agent_id: agentId,
        agentId: agentId,
        referral_link: refLink,
        referralLink: refLink,
        referredBy: null,
        referred_by: null,
        verifiedReferrals: 0,
        verified_referrals: 0,
        createdAt: new Date().toISOString()
      };

      const refCodeToTrace = (invitedByCode || localStorage.getItem("orbit_invited_by_code") || "").trim();
      if (refCodeToTrace) {
        let matchReferrer = users.find(u => u.agent_id === refCodeToTrace || u.referralCode === refCodeToTrace);
        if (!matchReferrer) {
          matchReferrer = await dbFetchProfileByAgentId(refCodeToTrace);
        }
        if (matchReferrer) {
          const referrerAgentId = matchReferrer.agent_id || matchReferrer.referralCode || refCodeToTrace;
          newProf.referredBy = referrerAgentId;
          newProf.referred_by = referrerAgentId;

          const newRefLog: ReferralRecord = {
            id: "ref-" + Date.now(),
            referrerId: matchReferrer.uid,
            referredUserId: newUid,
            referredName: name.trim(),
            reward: 10.00,
            status: "Verified",
            timestamp: new Date().toISOString()
          };
          setReferrals(prev => [newRefLog, ...prev]);
          await dbUpsertReferral(newRefLog);

          const currentVerified = Number(matchReferrer.verified_referrals ?? matchReferrer.verifiedReferrals ?? 0);
          const newVerified = currentVerified + 1;
          const currentBal = Number(matchReferrer.balance || 0);
          const newBal = currentBal + 10.00;

          await supabase.from('profiles').update({
            verified_referrals: newVerified,
            verified_referrals_count: newVerified,
            balance: newBal
          }).eq('id', matchReferrer.uid);

          setUsers(prev => prev.map(u => u.uid === matchReferrer.uid ? {
            ...u,
            verified_referrals: newVerified,
            verifiedReferrals: newVerified,
            balance: newBal
          } : u));
        }
      }

      await dbUpsertProfile(newProf);
      setUsers(prev => [newProf, ...prev]);
      setCurrentUser(newProf);
      setMobileScreen("chat");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            prompt: 'select_account',
            access_type: 'offline'
          }
        }
      });
      if (error) {
        console.error('Google login error:', error);
        setError(error.message);
      }
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Google Sign-In failed.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView className="bg-white flex-1 p-6 flex flex-col justify-between h-full">
      <View className="flex-1 flex flex-col items-center justify-center my-4 w-full">
        {/* Logo Icon */}
        <div className="w-14 h-14 rounded-3xl bg-blue-50 flex items-center justify-center mb-3 shadow-sm">
          <Compass className="w-8 h-8 text-blue-600 animate-spin-slow" />
        </div>
        <Text className="text-2xl font-black text-neutral-900 tracking-tight font-sans">
          CREATOR <span className="text-red-600">X</span>
        </Text>
        <Text className="text-neutral-900 text-xs mt-1 mb-6 font-medium text-center max-w-xs">Your creativity deserves to be discovered.</Text>

        {/* Continue with Google button */}
        <TouchableOpacity 
          onClick={handleGoogleSignUp}
          className="w-full py-2.5 border border-neutral-200 hover:bg-neutral-50 rounded-full flex flex-row items-center justify-center gap-2.5 text-xs bg-white cursor-pointer shadow-2xs transition"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
          <Text className="font-sans font-bold text-neutral-900 text-xs">Continue with Google</Text>
        </TouchableOpacity>

        {/* Separator */}
        <View className="w-full flex flex-row items-center my-4">
          <View className="flex-1 h-px bg-neutral-100" />
          <Text className="px-4 text-[11px] text-neutral-900 font-bold uppercase tracking-widest bg-white">or</Text>
          <View className="flex-1 h-px bg-neutral-100" />
        </View>

        {error && (
          <View className="w-full p-2.5 mb-3 bg-red-50 border border-red-100 rounded-2xl flex flex-row items-center gap-1.5 align-middle">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <Text className="text-xs text-red-700 font-semibold">{error}</Text>
          </View>
        )}

        {/* Inputs */}
        <View className="w-full space-y-3.5">
          <View className="w-full px-4 py-2.5 border border-neutral-200 bg-white rounded-full flex flex-row items-center gap-2">
            <User className="w-4 h-4 text-neutral-900" />
            <TextInput 
              type="text"
              placeholder="Full name"
              placeholderTextColor="#737373"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="text-neutral-900 text-xs"
            />
          </View>

          <View className="w-full px-4 py-2.5 border border-neutral-200 bg-white rounded-full flex flex-row items-center gap-2">
            <span className="text-xs font-bold text-neutral-900 px-0.5">@</span>
            <TextInput 
              type="text"
              placeholder="Username"
              placeholderTextColor="#737373"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="text-neutral-900 text-xs"
            />
          </View>

          <View className="w-full px-4 py-2.5 border border-neutral-200 bg-white rounded-full flex flex-row items-center gap-2">
            <Mail className="w-4 h-4 text-neutral-900" />
            <TextInput 
              type="email"
              placeholder="Email address"
              placeholderTextColor="#737373"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="text-neutral-900 text-xs"
            />
          </View>

          <View className="w-full px-4 py-2.5 border border-neutral-200 bg-white rounded-full flex flex-row items-center gap-2">
            <Lock className="w-4 h-4 text-neutral-900" />
            <TextInput 
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              placeholderTextColor="#737373"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="text-neutral-900 text-xs flex-1"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="text-[11px] font-semibold text-neutral-900 hover:text-black cursor-pointer px-1"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </View>

          
          <TouchableOpacity 
            onClick={() => handleSignUp()}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full mt-1 shadow-xs"
          >
            <Text className="text-white font-bold text-xs text-center">Create account</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View className="text-center pt-2">
        <TouchableOpacity 
          onClick={() => { setError(""); setMobileScreen("login"); }}
          className="mx-auto"
        >
          <Text className="text-xs text-neutral-900 font-medium">
            Already have an account? <Text className="text-blue-600 font-bold underline">Sign in</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};
