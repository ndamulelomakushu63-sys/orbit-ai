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
    <div className="space-y-4">
      {/* Sub-mode Toggle - Open underline tabs */}
      <div className="flex items-center gap-6 border-b border-neutral-100">
        <button
          type="button"
          onClick={() => setMode('look')}
          className={`pb-2.5 text-xs flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            mode === 'look'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-neutral-900 hover:text-black font-medium'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Look & Caption AI</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('restyle')}
          className={`pb-2.5 text-xs flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
            mode === 'restyle'
              ? 'border-blue-600 text-blue-600 font-semibold'
              : 'border-transparent text-neutral-900 hover:text-black font-medium'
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
            <span className="text-xs font-semibold text-black">
              Smart Color Grade & Caption
            </span>
            <span className="text-[11px] font-medium text-neutral-900">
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
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  lookPrompt === chip
                    ? 'bg-black text-white'
                    : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 border-b border-neutral-200 focus-within:border-blue-600 pb-1.5 transition-colors">
            <input
              type="text"
              value={lookPrompt}
              onChange={(e) => setLookPrompt(e.target.value)}
              placeholder="Describe the mood or style you want..."
              className="flex-1 py-1.5 bg-transparent text-xs text-black placeholder-neutral-400 outline-none"
            />
            <button
              type="button"
              onClick={handleRunLookAssist}
              disabled={isAnalyzingLook}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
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
            <div className="py-2 px-3 rounded-lg bg-red-50 text-[11px] text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{lookError}</span>
            </div>
          )}

          {lookSuggestion && (
            <div className="pt-3 border-t border-neutral-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-black capitalize">
                  Preset: {lookSuggestion.filterPreset} ({lookSuggestion.filterIntensity}%)
                </span>
                <span className="text-[11px] tabular-nums text-neutral-900">
                  B {lookSuggestion.brightness}% · C {lookSuggestion.contrast}% · S {lookSuggestion.saturation}%
                </span>
              </div>
              <p className="text-[11px] text-neutral-900 leading-relaxed">{lookSuggestion.rationale}</p>
              <div className="py-2 border-y border-neutral-100 space-y-1">
                <p className="text-xs font-medium text-black">"{lookSuggestion.caption}"</p>
                <p className="text-[11px] text-blue-600 font-medium">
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
                  className="flex-1 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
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
                  className="px-3 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-semibold cursor-pointer"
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
            <span className="text-xs font-semibold text-black">AI Style Transformation</span>
            {hasAcceptedRestyle && (
              <button
                type="button"
                onClick={() => {
                  onRevertRestyledImage();
                  setRestyleResultUrl(null);
                }}
                className="text-[11px] font-semibold text-red-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Revert to Original</span>
              </button>
            )}
          </div>

          {mediaType === 'video' ? (
            <div className="flex items-start gap-2.5 text-xs text-neutral-900 py-1">
              <ImageIcon className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Full-stream pixel restyling applies to still photos. For video clips, switch to{' '}
                <button
                  type="button"
                  onClick={() => setMode('look')}
                  className="font-semibold text-blue-600 underline cursor-pointer"
                >
                  Look & Caption AI
                </button>{' '}
                to color-grade the entire video cleanly.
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
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      selectedStylePreset === preset
                        ? 'bg-black text-white'
                        : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 border-b border-neutral-200 focus-within:border-blue-600 pb-1.5 transition-colors">
                <input
                  type="text"
                  value={restylePrompt}
                  onChange={(e) => setRestylePrompt(e.target.value)}
                  placeholder="Optional custom instructions (e.g. warm film grain)..."
                  className="flex-1 py-1.5 bg-transparent text-xs text-black placeholder-neutral-400 outline-none"
                />
                <button
                  type="button"
                  onClick={handleRunImageRestyle}
                  disabled={isRestyling}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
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
            <div className="py-2 px-3 rounded-lg bg-red-50 text-[11px] text-red-700 space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{restyleError.message}</span>
              </div>
              {mediaType === 'image' && (
                <button
                  type="button"
                  onClick={handleRunImageRestyle}
                  className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Try again</span>
                </button>
              )}
            </div>
          )}

          {/* Before vs After Comparison */}
          {restyleResultUrl && (
            <div className="pt-3 border-t border-neutral-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-black">Before & After Preview</span>
                <button
                  type="button"
                  onClick={() => setShowOriginalCompare((p) => !p)}
                  className="px-2.5 py-1 rounded-md bg-neutral-100 hover:bg-neutral-200 text-[11px] font-semibold text-black cursor-pointer"
                >
                  {showOriginalCompare ? 'Viewing: Original' : 'Viewing: AI Restyled'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div
                  onClick={() => setShowOriginalCompare(true)}
                  className={`rounded-lg overflow-hidden cursor-pointer ${
                    showOriginalCompare ? 'ring-2 ring-blue-600' : ''
                  }`}
                >
                  <img
                    src={originalBackupUrl || sourceUrl}
                    alt="Before"
                    className="w-full h-28 object-cover"
                  />
                  <div className="py-1 text-[11px] font-semibold text-neutral-900 text-center">
                    Original
                  </div>
                </div>
                <div
                  onClick={() => setShowOriginalCompare(false)}
                  className={`rounded-lg overflow-hidden cursor-pointer ${
                    !showOriginalCompare ? 'ring-2 ring-blue-600' : ''
                  }`}
                >
                  <img
                    src={restyleResultUrl}
                    alt="After AI Restyle"
                    className="w-full h-28 object-cover"
                  />
                  <div className="py-1 text-[11px] font-semibold text-blue-600 text-center">
                    AI Restyled
                  </div>
                </div>
              </div>

              {restyleNote && <p className="text-[11px] text-neutral-900">{restyleNote}</p>}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onAcceptRestyledImage(restyleResultUrl);
                    setRestyleResultUrl(null);
                  }}
                  className="flex-1 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Use Restyled Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRestyleResultUrl(null)}
                  className="px-3 py-2 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-semibold cursor-pointer"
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
