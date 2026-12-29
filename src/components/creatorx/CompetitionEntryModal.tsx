import React, { useState, useRef, useEffect } from 'react';
import { X, Video, Camera, StopCircle, RefreshCw, Upload, Film } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { ArenaCompetition, CompetitionEntry } from '../../types';
import { captureVideoThumbnail } from '../../utils/mediaThumbnail';
import { supabase } from '../../services/supabase';
import {
  getAdaptiveCameraProfile,
  getAdaptiveRecorderOptions,
  requestCameraVideoOnlyStream,
  requestMicrophoneAudioOnlyStream,
  stopMediaStreamTracks
} from '../../utils/cameraPermissions';

interface CompetitionEntryModalProps {
  competition: ArenaCompetition;
  isOpen: boolean;
  onClose: () => void;
}

export const CompetitionEntryModal: React.FC<CompetitionEntryModalProps> = ({
  competition,
  isOpen,
  onClose
}) => {
  const { 
    currentUser, 
    videos, 
    competitionEntries,
    publishVideo, 
    setCompetitionEntries,
    setCompetitions,
    syncServerContent
  } = useCreatorX();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const liveVideoPreviewRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const cameraRequestGenRef = useRef(0);

  const [videoSourceType, setVideoSourceType] = useState<'upload' | 'record' | 'existing'>('upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [selectedExistingVideoId, setSelectedExistingVideoId] = useState<string | null>(null);
  
  // Camera Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [recordDuration, setRecordDuration] = useState(0);
  const timerRef = useRef<any>(null);

  const [entryTitle, setEntryTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [agreedToRules, setAgreedToRules] = useState(false);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filter creator's own published videos
  const userPublishedVideos = videos.filter(v => 
    v.creatorId === currentUser?.uid || v.creatorUsername === currentUser?.username
  );

  // Clean up camera & mic stream and timer on unmount or mode switch
  const stopCameraStream = () => {
    cameraRequestGenRef.current += 1;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaStreamRef.current = stopMediaStreamTracks(mediaStreamRef.current);
    micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
    if (liveVideoPreviewRef.current) {
      liveVideoPreviewRef.current.srcObject = null;
    }
    setIsCameraActive(false);
    setIsRecording(false);
    setRecordDuration(0);
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    const el = liveVideoPreviewRef.current;
    if (isCameraActive && el && mediaStreamRef.current) {
      if (el.srcObject !== mediaStreamRef.current) {
        el.srcObject = mediaStreamRef.current;
      }
      el.play().catch(() => {});
    }
  }, [isCameraActive]);

  const startCamera = async () => {
    setErrorMessage(null);
    mediaStreamRef.current = stopMediaStreamTracks(mediaStreamRef.current);
    const reqId = ++cameraRequestGenRef.current;
    const result = await requestCameraVideoOnlyStream({ facingMode: 'user' });
    if (reqId !== cameraRequestGenRef.current) {
      stopMediaStreamTracks(result.stream);
      return;
    }
    if (result.stream) {
      mediaStreamRef.current = result.stream;
      setIsCameraActive(true);
      if (liveVideoPreviewRef.current) {
        liveVideoPreviewRef.current.srcObject = result.stream;
        liveVideoPreviewRef.current.play().catch(() => {});
      }
    } else {
      setErrorMessage(result.errorMessage || 'Camera unavailable. You can launch your device camera or upload a video.');
      cameraInputRef.current?.click();
    }
  };

  const startRecording = async () => {
    if (!mediaStreamRef.current) return;
    recordedChunksRef.current = [];
    const profile = getAdaptiveCameraProfile();

    let combinedTracks: MediaStreamTrack[] = [...mediaStreamRef.current.getVideoTracks()];
    micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
    const micResult = await requestMicrophoneAudioOnlyStream();
    if (micResult.stream) {
      micStreamRef.current = micResult.stream;
      combinedTracks = [...combinedTracks, ...micResult.stream.getAudioTracks()];
    }

    try {
      const recordStream = new MediaStream(combinedTracks);
      const hasAudio = recordStream.getAudioTracks().length > 0;
      const recorderOpts = getAdaptiveRecorderOptions(hasAudio, profile);
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(recordStream, recorderOpts);
      } catch {
        recorder = recorderOpts.mimeType
          ? new MediaRecorder(recordStream, { mimeType: recorderOpts.mimeType })
          : new MediaRecorder(recordStream);
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        setVideoPreviewUrl((prev) => {
          if (prev && prev.startsWith('blob:')) {
            try { URL.revokeObjectURL(prev); } catch {}
          }
          return url;
        });
        micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
        stopCameraStream();
        if (!entryTitle) {
          setEntryTitle(`${competition.title} Entry ${new Date().toLocaleDateString()}`);
        }
      };

      recorder.start(profile.recorderTimesliceMs);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      setRecordDuration(0);

      timerRef.current = setInterval(() => {
        setRecordDuration((prev) => {
          if (prev >= 60) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      micStreamRef.current = stopMediaStreamTracks(micStreamRef.current);
      setErrorMessage("Could not record in this browser. Please upload a video or launch your Device App.");
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.type.startsWith('video/')) {
        setErrorMessage("Please select a valid video file.");
        return;
      }
      stopCameraStream();
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setVideoPreviewUrl(url);
      if (!entryTitle) {
        setEntryTitle(file.name.replace(/\.[^/.]+$/, '').slice(0, 40));
      }
    }
  };

  const handleSelectExistingVideo = (vidId: string) => {
    stopCameraStream();
    setSelectedExistingVideoId(vidId);
    const chosen = userPublishedVideos.find(v => v.id === vidId);
    if (chosen) {
      setVideoPreviewUrl(chosen.videoUrl);
      if (!entryTitle) setEntryTitle(chosen.caption.slice(0, 40));
      if (!caption) setCaption(chosen.caption);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!videoPreviewUrl) {
      setErrorMessage("Please select or record a video first.");
      return;
    }

    if (!entryTitle.trim()) {
      setErrorMessage("Please provide a title for your competition entry.");
      return;
    }

    if (!agreedToRules) {
      setErrorMessage("You must accept the competition rules to submit an entry.");
      return;
    }

    setIsSubmitting(true);

    try {
      // Check for duplicate existing video entry in the same competition
      if (selectedExistingVideoId) {
        const alreadyEntered = competitionEntries.some(
          (entry) => entry.competitionId === competition.id && entry.videoId === selectedExistingVideoId
        );
        if (alreadyEntered) {
          setErrorMessage("This video is already entered in this competition.");
          setIsSubmitting(false);
          return;
        }
      }

      const generatedThumb = await captureVideoThumbnail(videoPreviewUrl);

      if (!selectedExistingVideoId) {
        // publishVideo already uploads media, inserts into creator_videos + competition_entries,
        // updates competitionEntries state, and increments competition.entriesCount.
        await publishVideo({
          videoUrl: videoPreviewUrl,
          thumbnailUrl: generatedThumb,
          caption: caption.trim() || entryTitle.trim(),
          hashtags: [competition.slug || 'Arena', 'CreatorX'],
          category: competition.category,
          competitionId: competition.id,
          arenaCategory: competition.category,
          entryTitle: entryTitle.trim()
        });
      } else {
        const existingVid = userPublishedVideos.find((v) => v.id === selectedExistingVideoId);
        const newEntryId = `entry_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const creatorId = currentUser?.uid || `guest_${Date.now()}`;
        const creatorUsername = currentUser?.username || 'creator';
        const creatorName = currentUser?.name || 'Creator X User';
        const creatorAvatar = currentUser?.avatarUrl || '/avatar-default.svg';
        const resolvedThumb = existingVid?.thumbnailUrl || generatedThumb;

        const newEntry: CompetitionEntry = {
          id: newEntryId,
          competitionId: competition.id,
          videoId: selectedExistingVideoId,
          creatorId,
          creatorUsername,
          creatorName,
          creatorAvatar,
          videoUrl: videoPreviewUrl,
          thumbnailUrl: resolvedThumb,
          title: entryTitle.trim(),
          caption: caption.trim(),
          submittedAt: new Date().toISOString(),
          votesCount: 0,
          upvotesCount: 0,
          hasVoted: false,
          status: 'approved'
        };

        setCompetitionEntries((prev) => [newEntry, ...prev]);
        syncServerContent('add_entry', newEntry);

        setCompetitions((prev) =>
          prev.map((c) => {
            if (c.id === competition.id) {
              return { ...c, entriesCount: (c.entriesCount || 0) + 1 };
            }
            return c;
          })
        );

        if (currentUser && !currentUser.uid.startsWith('guest_')) {
          try {
            await supabase.from('competition_entries').insert({
              id: newEntry.id,
              competition_id: newEntry.competitionId,
              video_id: newEntry.videoId,
              creator_id: currentUser.uid,
              creator_username: newEntry.creatorUsername,
              creator_name: newEntry.creatorName,
              creator_avatar: newEntry.creatorAvatar,
              video_url: newEntry.videoUrl,
              thumbnail_url: newEntry.thumbnailUrl || null,
              title: newEntry.title,
              caption: newEntry.caption,
              votes_count: 0,
              status: 'approved'
            });
          } catch {}
        }
      }

      setSuccessMessage("Your entry has been submitted and approved for live voting!");
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to submit entry. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 select-none"
      onClick={() => {
        stopCameraStream();
        onClose();
      }}
    >
      <div 
        className="w-full max-w-lg bg-[#F6F7F9] rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col max-h-[92vh] overflow-hidden border border-neutral-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-white">
          <div className="min-w-0 pr-2">
            <h2 className="text-[16px] font-semibold tracking-tight text-black">
              Enter Competition
            </h2>
            <p className="text-xs font-normal text-neutral-900 truncate max-w-xs">
              {competition.title}
            </p>
          </div>
          <button
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Hidden File & Camera Inputs */}
        <input 
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="video/*"
          className="hidden"
        />
        <input 
          type="file"
          ref={cameraInputRef}
          onChange={handleFileChange}
          accept="video/*"
          capture="environment"
          className="hidden"
        />

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 space-y-4 text-xs">
          {successMessage ? (
            <div className="bg-white rounded-2xl py-12 px-4 text-center space-y-2">
              <p className="text-base font-semibold text-neutral-900">Submission Confirmed</p>
              <p className="text-neutral-900 max-w-xs mx-auto">{successMessage}</p>
            </div>
          ) : (
            <>
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-100 text-red-700 rounded-xl text-xs font-medium">
                  {errorMessage}
                </div>
              )}

              {/* Step 1: Select or Record Video Options */}
              <div className="bg-white rounded-2xl p-4 space-y-3">
                <span className="text-xs font-medium text-neutral-900 block">
                  Video source
                </span>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      setVideoSourceType('upload');
                      setSelectedExistingVideoId(null);
                    }}
                    className={`min-h-[38px] py-2 px-2 text-center text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                      videoSourceType === 'upload'
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                    }`}
                  >
                    Upload Video
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setVideoSourceType('record');
                      setSelectedExistingVideoId(null);
                      setSelectedFile(null);
                      if (!isCameraActive) {
                        startCamera();
                      }
                    }}
                    className={`min-h-[38px] py-2 px-2 text-center text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                      videoSourceType === 'record'
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                    }`}
                  >
                    Record Video
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopCameraStream();
                      setVideoSourceType('existing');
                      setSelectedFile(null);
                    }}
                    className={`min-h-[38px] py-2 px-2 text-center text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                      videoSourceType === 'existing'
                        ? 'bg-blue-600 text-white'
                        : 'bg-neutral-100 text-neutral-900 hover:bg-neutral-200'
                    }`}
                  >
                    My Videos ({userPublishedVideos.length})
                  </button>
                </div>

                {/* Sub-Panel: Upload */}
                {videoSourceType === 'upload' && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-5 px-4 border border-dashed border-neutral-300 rounded-xl text-center hover:border-blue-600 transition-colors cursor-pointer bg-neutral-50/50"
                  >
                    {selectedFile ? (
                      <span className="text-neutral-900 font-medium">Selected: {selectedFile.name}</span>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-neutral-900">
                        <Upload className="w-5 h-5 text-neutral-900 stroke-[1.75]" />
                        <span>Tap to browse and select a video file</span>
                      </div>
                    )}
                  </button>
                )}

                {/* Sub-Panel: Record Video */}
                {videoSourceType === 'record' && (
                  <div className="space-y-2 border border-neutral-100 rounded-xl p-3 bg-neutral-50">
                    {isCameraActive ? (
                      <div className="space-y-2">
                        <div className="relative aspect-9/16 max-h-56 mx-auto rounded-xl overflow-hidden bg-black">
                          <video
                            ref={liveVideoPreviewRef}
                            autoPlay
                            playsInline
                            muted
                            className="w-full h-full object-cover"
                          />
                          {isRecording && (
                            <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-red-600 text-white tabular-nums font-semibold text-[11px] flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-white" />
                              <span>00:{recordDuration < 10 ? `0${recordDuration}` : recordDuration}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-center gap-3 pt-1">
                          {!isRecording ? (
                            <button
                              type="button"
                              onClick={startRecording}
                              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-full flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Start Recording</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={stopRecording}
                              className="px-4 py-2 bg-neutral-900 hover:bg-black text-white font-semibold text-xs rounded-full flex items-center gap-1.5 transition-colors cursor-pointer shadow-sm"
                            >
                              <StopCircle className="w-4 h-4 text-red-500" />
                              <span>Finish Recording</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-4 space-y-3">
                        <p className="text-neutral-900 text-xs">
                          Record directly with your camera or launch your device camera app.
                        </p>
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={startCamera}
                            className="px-3.5 py-2 bg-neutral-900 hover:bg-black text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                          >
                            <Camera className="w-4 h-4 stroke-[1.75]" />
                            <span>Open Camera</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            className="px-3.5 py-2 border border-neutral-200 hover:border-neutral-400 text-neutral-900 font-semibold text-xs rounded-xl transition-colors cursor-pointer bg-white"
                          >
                            Launch Device App
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Sub-Panel: Existing Videos */}
                {videoSourceType === 'existing' && (
                  <div>
                    {userPublishedVideos.length === 0 ? (
                      <p className="text-neutral-900 py-3 text-center">
                        You have not published any videos yet. Please upload or record a video.
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2 max-h-36 overflow-y-auto p-1">
                        {userPublishedVideos.map((vid) => (
                          <div
                            key={vid.id}
                            onClick={() => handleSelectExistingVideo(vid.id)}
                            className={`relative aspect-9/16 rounded-xl overflow-hidden cursor-pointer border-2 transition-all ${
                              selectedExistingVideoId === vid.id
                                ? 'border-blue-600 ring-2 ring-blue-600/20'
                                : 'border-transparent opacity-75 hover:opacity-100'
                            }`}
                          >
                            {vid.thumbnailUrl ? (
                              <img 
                                src={vid.thumbnailUrl} 
                                alt={vid.caption} 
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <video
                                src={vid.videoUrl}
                                muted
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover"
                              />
                            )}
                            <div className="absolute inset-x-0 bottom-0 p-1 bg-black/60 text-[10px] text-white truncate">
                              {vid.caption || "Video"}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Step 2: Video Preview */}
              {videoPreviewUrl && (
                <div className="bg-white rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-neutral-900">
                      Entry preview
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoPreviewUrl(null);
                        setSelectedFile(null);
                        setSelectedExistingVideoId(null);
                      }}
                      className="text-blue-600 hover:underline text-[11px] font-medium cursor-pointer"
                    >
                      Change video
                    </button>
                  </div>
                  <div className="w-full max-w-[190px] mx-auto aspect-9/16 rounded-xl overflow-hidden bg-black shadow">
                    <video
                      src={videoPreviewUrl}
                      controls
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              )}

              {/* Step 3: Title & Caption */}
              <div className="bg-white rounded-2xl p-4 space-y-3">
                <div>
                  <label className="block font-medium text-neutral-900 mb-1">
                    Entry Title
                  </label>
                  <input
                    type="text"
                    required
                    value={entryTitle}
                    onChange={(e) => setEntryTitle(e.target.value)}
                    placeholder="E.g., My Gwijo Performance"
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block font-medium text-neutral-900 mb-1">
                    Description &amp; Caption
                  </label>
                  <textarea
                    rows={2}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Tell voters about your performance..."
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs"
                  />
                </div>
              </div>

              {/* Step 4: Rules Review & Agreement */}
              <div className="bg-white rounded-2xl p-4 space-y-2.5">
                <span className="text-xs font-medium text-neutral-900 block">
                  Competition rules
                </span>
                <ol className="text-xs text-neutral-900 space-y-1.5 leading-relaxed">
                  {(competition.rules && competition.rules.length > 0
                    ? competition.rules
                    : [
                        'Original submissions only; no stolen or copyrighted material.',
                        'Submissions must comply with Creator X community guidelines.',
                        'Each registered user is allowed one verified vote per competition (no self-voting).',
                        'Fake votes, automated voting, or duplicate accounts are prohibited.'
                      ]
                  ).map((rule, idx) => (
                    <li key={idx}>{idx + 1}. {rule}</li>
                  ))}
                </ol>
                <label className="flex items-start gap-2.5 cursor-pointer pt-2 border-t border-neutral-100">
                  <input
                    type="checkbox"
                    checked={agreedToRules}
                    onChange={(e) => setAgreedToRules(e.target.checked)}
                    className="mt-0.5 rounded border-neutral-300 text-blue-600 accent-blue-600 focus:ring-0 cursor-pointer"
                  />
                  <span className="text-neutral-900 leading-relaxed text-[11px]">
                    I confirm this is my original video and I accept the competition rules for {competition.title}.
                  </span>
                </label>
              </div>

              {/* Step 5: Submit Action */}
              <div className="pt-1 flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className={`flex-1 min-h-[44px] py-2.5 text-xs font-semibold rounded-xl transition-colors ${
                    isSubmitting
                      ? 'bg-neutral-200 text-neutral-900 cursor-not-allowed'
                      : 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                  }`}
                >
                  {isSubmitting ? "Submitting..." : "Submit Entry"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    onClose();
                  }}
                  className="min-h-[44px] px-4 py-2.5 bg-white border border-neutral-200 text-neutral-900 hover:bg-neutral-100 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
