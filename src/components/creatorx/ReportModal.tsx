import React, { useState } from 'react';
import { X, Flag, ShieldAlert, UserX, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';

export const ReportModal: React.FC = () => {
  const { activeReportTarget, setActiveReportTarget, submitReport, blockUser } = useCreatorX();
  const [reason, setReason] = useState<'prohibited_content' | 'harassment' | 'copyright' | 'dangerous_acts' | 'spam'>('prohibited_content');
  const [details, setDetails] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [blocked, setBlocked] = useState(false);

  if (!activeReportTarget) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitReport({
      targetType: activeReportTarget.type,
      targetId: activeReportTarget.id,
      targetTitle: activeReportTarget.title,
      targetCreatorHandle: activeReportTarget.creatorUsername,
      reason,
      details: details.trim()
    });
    setSubmitted(true);
    setTimeout(() => {
      setActiveReportTarget(null);
      setSubmitted(false);
      setDetails("");
    }, 2000);
  };

  const handleBlock = () => {
    const targetBlockId = activeReportTarget.creatorId || (activeReportTarget.type === 'user' ? activeReportTarget.id : '');
    if (targetBlockId) {
      blockUser(targetBlockId);
    }
    if (activeReportTarget.creatorUsername) {
      blockUser(activeReportTarget.creatorUsername);
    }
    setBlocked(true);
    setTimeout(() => {
      setActiveReportTarget(null);
      setBlocked(false);
    }, 1500);
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4 animate-fade-in select-none"
      onClick={() => setActiveReportTarget(null)}
    >
      <div 
        className="w-full max-w-md bg-[#F6F7F9] border border-neutral-200 rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between bg-white border-b border-neutral-100 px-5 h-14 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-neutral-900 stroke-[1.75]" />
            <h3 className="text-[16px] font-semibold text-black tracking-tight">
              Report {activeReportTarget.type === 'video' ? 'video' : activeReportTarget.type === 'comment' ? 'comment' : 'creator'}
            </h3>
          </div>
          <button
            onClick={() => setActiveReportTarget(null)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-neutral-900 hover:text-black rounded-full hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {submitted ? (
            <div className="bg-white rounded-2xl py-10 px-6 text-center space-y-2.5">
              <CheckCircle2 className="w-10 h-10 text-blue-600 stroke-[1.5] mx-auto" />
              <h4 className="text-sm font-semibold text-black">Report submitted</h4>
              <p className="text-xs text-neutral-900 max-w-xs mx-auto leading-relaxed">
                Thank you for keeping Creator X safe. Our moderation team reviews flagged submissions against platform guidelines.
              </p>
            </div>
          ) : blocked ? (
            <div className="bg-white rounded-2xl py-10 px-6 text-center space-y-2.5">
              <UserX className="w-10 h-10 text-neutral-900 stroke-[1.5] mx-auto" />
              <h4 className="text-sm font-semibold text-black">Creator blocked</h4>
              <p className="text-xs text-neutral-900 max-w-xs mx-auto leading-relaxed">
                You will no longer see content from this creator on Creator X.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-neutral-900 px-1 block">
                  Select reason
                </label>
                <div className="bg-white rounded-2xl overflow-hidden divide-y divide-neutral-100">
                  {[
                    { id: 'prohibited_content' as const, label: 'Prohibited, nudity or harmful content' },
                    { id: 'harassment' as const, label: 'Harassment, bullying or hate speech' },
                    { id: 'dangerous_acts' as const, label: 'Dangerous acts or physical harm' },
                    { id: 'copyright' as const, label: 'Copyright or intellectual property infringement' },
                    { id: 'spam' as const, label: 'Spam, fraud or misleading impersonation' },
                  ].map((item) => (
                    <label
                      key={item.id}
                      className={`flex items-center gap-3 px-4 py-3 text-xs cursor-pointer transition-colors ${
                        reason === item.id 
                          ? 'text-black font-semibold bg-neutral-50/60' 
                          : 'text-neutral-900 hover:bg-neutral-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="reportReason"
                        value={item.id}
                        checked={reason === item.id}
                        onChange={() => setReason(item.id)}
                        className="accent-blue-600"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-neutral-900 px-1 block">
                  Additional details (optional)
                </label>
                <div className="bg-white rounded-2xl p-3">
                  <textarea
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Help us understand the issue..."
                    rows={3}
                    className="w-full bg-transparent text-xs text-black placeholder-neutral-400 focus:outline-none resize-none"
                  />
                </div>
              </div>

              <div className="px-1 flex items-start gap-2 text-[11px] text-neutral-900 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-neutral-900 stroke-[1.75] shrink-0 mt-0.5" />
                <span>
                  Creator X operates under community safety standards. Submitting false reports violates our terms of service.
                </span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleBlock}
                  className="px-4 min-h-[44px] rounded-xl bg-white border border-neutral-200 hover:bg-neutral-100 text-neutral-900 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <UserX className="w-4 h-4 text-neutral-900 stroke-[1.75]" />
                  <span>Block user</span>
                </button>

                <button
                  type="submit"
                  className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Flag className="w-4 h-4 stroke-[1.75]" />
                  <span>Submit report</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
