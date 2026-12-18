import React, { useState } from 'react';
import {
  Sparkles,
  Wand2,
  Loader2,
  AlertCircle,
  Check,
  RotateCcw,
  RefreshCw,
  Image as ImageIcon
} from 'lucide-react';
import {
  MediaEditState,
  StudioFilterPreset,
  captureFrameDataUrl
} from '../../../utils/mediaProcessor';
import { useCreatorX } from '../../../services/creatorxState';
import { supabase } from '../../../services/supabase';

interface AiLookSuggestion {
  filterPreset: StudioFilterPreset;
  filterIntensity: number;
  brightness: number;
  contrast: number;
  saturation: number;
  caption: string;
  hashtags: string[];
  rationale: string;
}

interface AiRestylePanelProps {
  sourceUrl: string;
  originalBackupUrl: string;
  mediaType: 'video' | 'image';
  editState: MediaEditState;
  onApplyLookSuggestion: (suggestion: {
    filterPreset: StudioFilterPreset;
    filterIntensity: number;
    brightness: number;
    contrast: number;
    saturation: number;
    caption: string;
    hashtags: string[];
  }) => void;
  onAcceptRestyledImage: (newImageDataUrl: string) => void;
  onRevertRestyledImage: () => void;
  hasAcceptedRestyle: boolean;
}

const STYLE_PRESETS = [
  'Studio Portrait',
  'Neon Cyberpunk',
  'Film Noir',
  'Golden Hour',
  'Watercolor Art'
];

export const AiRestylePanel: React.FC<AiRestylePanelProps> = ({
  sourceUrl,
  originalBackupUrl,
  mediaType,
  editState,
  onApplyLookSuggestion,
  onAcceptRestyledImage,
  onRevertRestyledImage,
  hasAcceptedRestyle
}) => {
  const { authSessionToken, openAuthModal } = useCreatorX();
  const [mode, setMode] = useState<'look' | 'restyle'>(mediaType === 'image' ? 'restyle' : 'look');

  const getAiHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let token = authSessionToken || '';
    if (!token) {
      try {
        const { data } = await supabase.auth.getSession();
        if (data?.session?.access_token) token = data.session.access_token;
      } catch {}
    }
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  // Look & Caption state (gemini-4-hydrogen)
  const [lookPrompt, setLookPrompt] = useState('');
  const [isAnalyzingLook, setIsAnalyzingLook] = useState(false);
  const [lookSuggestion, setLookSuggestion] = useState<AiLookSuggestion | null>(null);
  const [lookError, setLookError] = useState<string | null>(null);
  const [lookApplied, setLookApplied] = useState(false);

  // Pixel Image Restyle state (gemini-3.1-flash-lite-image)
  const [selectedStylePreset, setSelectedStylePreset] = useState('Studio Portrait');
  const [restylePrompt, setRestylePrompt] = useState('');
  const [isRestyling, setIsRestyling] = useState(false);
  const [restyleResultUrl, setRestyleResultUrl] = useState<string | null>(null);
  const [restyleNote, setRestyleNote] = useState<string | null>(null);
  const [restyleError, setRestyleError] = useState<{ code?: string; message: string } | null>(null);
  const [showOriginalCompare, setShowOriginalCompare] = useState(false);

  const handleRunLookAssist = async () => {
    setLookError(null);
    setLookApplied(false);
    setIsAnalyzingLook(true);

    try {
      const frameUrl = await captureFrameDataUrl(
        sourceUrl,
        mediaType,
        mediaType === 'video' ? Math.max(0.2, editState.trimStart || 0.2) : 0,
        editState
      );

      const headers = await getAiHeaders();
      const res = await fetch('/api/studio/ai-assist', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          imageDataUrl: frameUrl,
          prompt: lookPrompt.trim(),
          mediaType
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        openAuthModal('login');
        throw new Error('Please sign in to use Studio AI Assist.');
      }
      if (!res.ok || !data?.success || !data?.suggestion) {
        throw new Error(data?.error || 'Gemini analysis failed.');
      }

      setLookSuggestion(data.suggestion as AiLookSuggestion);
    } catch (err: any) {
      setLookError(err?.message || 'Unable to reach Gemini creative assist.');
    } finally {
      setIsAnalyzingLook(false);
    }
  };

  const handleRunImageRestyle = async () => {
    setRestyleError(null);
    setRestyleNote(null);

    if (mediaType === 'video') {
      setRestyleError({
        code: 'VIDEO_DIRECT_RESTYLE_UNSUPPORTED',
        message:
          'Pixel-level Gemini image restyling transforms still photos rather than full video streams. Use "Look & Caption AI" above to color-grade and style your video.'
      });
      return;
    }

    setIsRestyling(true);
    try {
      const baseFrameUrl = await captureFrameDataUrl(originalBackupUrl || sourceUrl, 'image', 0, editState);
      const headers = await getAiHeaders();

      const res = await fetch('/api/studio/ai-restyle', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({
          imageDataUrl: baseFrameUrl,
          stylePreset: selectedStylePreset,
          prompt: restylePrompt.trim(),
          aspectRatio: editState.aspectRatio,
          mediaType: 'image'
        })
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        openAuthModal('login');
        setRestyleError({
          code: 'AUTH_REQUIRED',
          message: 'Please sign in to use Gemini image restyling.'
        });
        return;
      }
      if (!res.ok || !data?.success || !data?.imageDataUrl) {
        setRestyleError({
          code: data?.code,
          message: data?.error || 'Gemini image restyling did not succeed.'
        });
        return;
      }

      setRestyleResultUrl(data.imageDataUrl);
      setRestyleNote(data.note || null);
      setShowOriginalCompare(false);
    } catch (err: any) {
      setRestyleError({
        message: err?.message || 'Network error while requesting Gemini image restyle.'
      });
    } finally {
      setIsRestyling(false);
    }
  };

  return (
    <div className="space-y-4 text-[#FFFFFF]">
      {/* Sub-mode Toggle - Open underline tabs */}
      <div className="flex items-center gap-6 border-b border-white/[0.07]">
        <button
          type="button"
          onClick={() => setMode('look')}
          className={`pb-2 text-xs flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            mode === 'look'
              ? 'border-[#2463EB] text-[#FFFFFF] font-semibold'
              : 'border-transparent text-white/55 hover:text-[#FFFFFF] font-medium'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Look &amp; Caption AI</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('restyle')}
          className={`pb-2 text-xs flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            mode === 'restyle'
              ? 'border-[#2463EB] text-[#FFFFFF] font-semibold'
              : 'border-transparent text-white/55 hover:text-[#FFFFFF] font-medium'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5" />
          <span>Image Restyle</span>
        </button>
      </div>

      {/* Mode 1: AI Look, Color Grade & Caption */}
      {mode === 'look' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">
              Smart Color Grade &amp; Caption
            </span>
            <span className="text-[11px] text-white/50">
              {mediaType === 'video' ? 'Analyzes video frame' : 'Analyzes photo'}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              'Warm cinematic vlog',
              'Crisp studio portrait',
              'Moody high contrast',
              'Classic black & white'
            ].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setLookPrompt(chip)}
                className={`px-2.5 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                  lookPrompt === chip
                    ? 'bg-white text-[#090A0D] border-white font-semibold'
                    : 'bg-white/[0.04] border-white/[0.08] text-white/80 hover:bg-white/[0.09] font-medium'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 border-b border-white/12 focus-within:border-[#2463EB] pb-1.5 transition-colors">
            <input
              type="text"
              value={lookPrompt}
              onChange={(e) => setLookPrompt(e.target.value)}
              placeholder="Describe the mood or style you want..."
              className="flex-1 py-1.5 bg-transparent text-xs text-[#FFFFFF] placeholder-white/40 outline-none"
            />
            <button
              type="button"
              onClick={handleRunLookAssist}
              disabled={isAnalyzingLook}
              className="px-3 py-1.5 rounded-md bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
            >
              {isAnalyzingLook ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isAnalyzingLook ? 'Analyzing...' : 'Suggest'}</span>
            </button>
          </div>

          {lookError && (
            <div className="py-2 px-3 rounded-md bg-[#E32636]/12 border border-[#E32636]/35 text-[11px] text-[#FFFFFF] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" />
              <span>{lookError}</span>
            </div>
          )}

          {lookSuggestion && (
            <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#FFFFFF] capitalize">
                  Preset · {lookSuggestion.filterPreset} ({lookSuggestion.filterIntensity}%)
                </span>
                <span className="text-[11px] tabular-nums text-white/55">
                  B {lookSuggestion.brightness}% · C {lookSuggestion.contrast}% · S {lookSuggestion.saturation}%
                </span>
              </div>
              <p className="text-[11px] text-white/60 leading-relaxed">{lookSuggestion.rationale}</p>
              <div className="py-2 border-y border-white/[0.07] space-y-1">
                <p className="text-xs font-medium text-[#FFFFFF]">"{lookSuggestion.caption}"</p>
                <p className="text-[11px] text-[#2463EB] font-medium">
                  {lookSuggestion.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ')}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onApplyLookSuggestion(lookSuggestion);
                    setLookApplied(true);
                  }}
                  className="flex-1 py-2 rounded-md bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{lookApplied ? 'Applied to Studio' : 'Apply Look & Caption'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLookSuggestion(null);
                    setLookApplied(false);
                  }}
                  className="px-3 py-2 rounded-md border border-white/12 hover:bg-white/[0.08] text-[#FFFFFF] text-xs font-medium cursor-pointer transition-colors"
                >
                  Discard
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Pixel-level Gemini Image Restyling */}
      {mode === 'restyle' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/85">AI Style Transformation</span>
            {hasAcceptedRestyle && (
              <button
                type="button"
                onClick={() => {
                  onRevertRestyledImage();
                  setRestyleResultUrl(null);
                }}
                className="text-[11px] font-medium text-[#E32636] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Revert to Original</span>
              </button>
            )}
          </div>

          {mediaType === 'video' ? (
            <div className="flex items-start gap-2.5 text-xs text-white/60 py-1">
              <ImageIcon className="w-4 h-4 text-[#2463EB] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Pixel restyling applies to still photos. For video clips, switch to{' '}
                <button
                  type="button"
                  onClick={() => setMode('look')}
                  className="font-medium text-[#2463EB] underline cursor-pointer"
                >
                  Look &amp; Caption AI
                </button>{' '}
                to color-grade your video.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {STYLE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSelectedStylePreset(preset)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                      selectedStylePreset === preset
                        ? 'bg-white text-[#090A0D] border-white font-semibold'
                        : 'bg-white/[0.04] border-white/[0.08] text-white/80 hover:bg-white/[0.09] font-medium'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 border-b border-white/12 focus-within:border-[#2463EB] pb-1.5 transition-colors">
                <input
                  type="text"
                  value={restylePrompt}
                  onChange={(e) => setRestylePrompt(e.target.value)}
                  placeholder="Optional custom instructions (e.g. warm film grain)..."
                  className="flex-1 py-1.5 bg-transparent text-xs text-[#FFFFFF] placeholder-white/40 outline-none"
                />
                <button
                  type="button"
                  onClick={handleRunImageRestyle}
                  disabled={isRestyling}
                  className="px-3 py-1.5 rounded-md bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition-colors"
                >
                  {isRestyling ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isRestyling ? 'Restyling...' : 'Restyle'}</span>
                </button>
              </div>
            </>
          )}

          {restyleError && (
            <div className="py-2 px-3 rounded-md bg-[#E32636]/12 border border-[#E32636]/35 text-[11px] text-[#FFFFFF] space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-[#E32636] shrink-0 mt-0.5" />
                <span>{restyleError.message}</span>
              </div>
              {mediaType === 'image' && (
                <button
                  type="button"
                  onClick={handleRunImageRestyle}
                  className="inline-flex items-center gap-1 font-medium text-[#FFFFFF] underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Try again</span>
                </button>
              )}
            </div>
          )}

          {/* Before vs After Comparison */}
          {restyleResultUrl && (
            <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#FFFFFF]">Before &amp; After</span>
                <button
                  type="button"
                  onClick={() => setShowOriginalCompare((p) => !p)}
                  className="px-2.5 py-1 rounded-md border border-white/12 hover:bg-white/[0.08] text-[11px] font-medium text-[#FFFFFF] cursor-pointer transition-colors"
                >
                  {showOriginalCompare ? 'Viewing: Original' : 'Viewing: Restyled'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div
                  onClick={() => setShowOriginalCompare(true)}
                  className={`rounded-md overflow-hidden cursor-pointer bg-[#090A0D] ${
                    showOriginalCompare ? 'ring-1 ring-[#2463EB]' : 'border border-white/10'
                  }`}
                >
                  <img
                    src={originalBackupUrl || sourceUrl}
                    alt="Before"
                    className="w-full h-28 object-cover"
                  />
                  <div className="py-1 text-[11px] font-medium text-white/55 text-center">
                    Original
                  </div>
                </div>
                <div
                  onClick={() => setShowOriginalCompare(false)}
                  className={`rounded-md overflow-hidden cursor-pointer bg-[#090A0D] ${
                    !showOriginalCompare ? 'ring-1 ring-[#2463EB]' : 'border border-white/10'
                  }`}
                >
                  <img
                    src={restyleResultUrl}
                    alt="After AI Restyle"
                    className="w-full h-28 object-cover"
                  />
                  <div className="py-1 text-[11px] font-medium text-[#2463EB] text-center">
                    AI Restyled
                  </div>
                </div>
              </div>

              {restyleNote && <p className="text-[11px] text-white/55">{restyleNote}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onAcceptRestyledImage(restyleResultUrl);
                    setRestyleResultUrl(null);
                  }}
                  className="flex-1 py-2 rounded-md bg-[#2463EB] hover:bg-[#1d54d4] text-[#FFFFFF] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Use Restyled Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRestyleResultUrl(null)}
                  className="px-3 py-2 rounded-md border border-white/12 hover:bg-white/[0.08] text-[#FFFFFF] text-xs font-medium cursor-pointer transition-colors"
                >
                  Discard
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
