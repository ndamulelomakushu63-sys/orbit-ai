import React, { useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { useCreatorX } from '../../services/creatorxState';
import { ArenaCompetition } from '../../types';

interface CreateCompetitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCompetitionCreated?: (comp: ArenaCompetition) => void;
}

export const CreateCompetitionModal: React.FC<CreateCompetitionModalProps> = ({
  isOpen,
  onClose,
  onCompetitionCreated
}) => {
  const { createCompetition, currentUser } = useCreatorX();

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [eligibility, setEligibility] = useState('Open to all Creator X members. Videos must be original, humorous, non-hazardous, and comply with safety guidelines. Maximum length: 60 seconds.');
  const [rules, setRules] = useState<string[]>([
    'Original content only: you or your team must own the video rights.',
    'Harmless comedy only: dangerous stunts, animal distress, or graphic injuries will be disqualified.',
    'Maximum video length: 60 seconds.',
    'One official entry per creator per competition round.'
  ]);
  const [newRuleInput, setNewRuleInput] = useState('');

  // Default dates: starts today, ends in 30 days
  const nowIso = new Date().toISOString().slice(0, 16);
  const in30DaysIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);

  const [startDate, setStartDate] = useState(nowIso);
  const [endDate, setEndDate] = useState(in30DaysIso);
  const [prizePool, setPrizePool] = useState('Hall of Fame Recognition & Community Spotlight');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleAddRule = () => {
    if (!newRuleInput.trim()) return;
    setRules(prev => [...prev, newRuleInput.trim()]);
    setNewRuleInput('');
  };

  const handleRemoveRule = (index: number) => {
    setRules(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const res = createCompetition({
        title,
        subtitle: subtitle || 'Epic Fail Arena Competition',
        description,
        category: 'epic-fail',
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        rules,
        eligibility,
        prizePool
      });

      if (!res.success) {
        setErrorMessage(res.message);
        setIsSubmitting(false);
        return;
      }

      setSuccessMessage(res.message);
      if (res.competition && onCompetitionCreated) {
        onCompetitionCreated(res.competition);
      }
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to publish competition.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 select-none"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-lg bg-[#F6F7F9] rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden border border-neutral-200 text-black"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="px-5 py-3.5 border-b border-neutral-100 flex items-center justify-between shrink-0 bg-white">
          <div className="min-w-0 pr-2">
            <h2 className="text-[16px] font-semibold tracking-tight text-black">
              Create Epic Fail Competition
            </h2>
            <p className="text-xs font-normal text-neutral-900 truncate">
              Host a new tournament for community creators and voters.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 rounded-full text-neutral-900 hover:text-black hover:bg-neutral-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title="Close"
            aria-label="Close"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 space-y-4 text-xs">
          {successMessage ? (
            <div className="bg-white rounded-2xl py-12 px-4 text-center space-y-2">
              <p className="text-base font-semibold text-black">Competition Published</p>
              <p className="text-neutral-900 text-xs max-w-xs mx-auto">{successMessage}</p>
            </div>
          ) : (
            <>
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-100 text-red-700 text-xs rounded-xl font-medium">
                  {errorMessage}
                </div>
              )}

              <div className="bg-white rounded-2xl p-4 space-y-3.5">
                {/* Competition Name */}
                <div className="space-y-1">
                  <label className="block font-medium text-neutral-900 text-xs">
                    Competition Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Epic Fail Arena: Kitchen Disasters"
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs font-medium"
                  />
                </div>

                {/* Tagline / Subtitle */}
                <div className="space-y-1">
                  <label className="block font-medium text-neutral-900 text-xs">
                    Subtitle or Tagline
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Share your funniest cooking & baking fails"
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1">
                  <label className="block font-medium text-neutral-900 text-xs">
                    Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe the fail challenge, comedic focus, and what contestants should submit..."
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs leading-relaxed"
                  />
                </div>

                {/* Start & End Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-medium text-neutral-900 text-xs">
                      Start Date &amp; Time *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs tabular-nums"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block font-medium text-neutral-900 text-xs">
                      End Date &amp; Deadline *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs tabular-nums"
                    />
                  </div>
                </div>

                {/* Eligibility Requirements */}
                <div className="space-y-1">
                  <label className="block font-medium text-neutral-900 text-xs">
                    Eligibility Requirements
                  </label>
                  <textarea
                    rows={2}
                    value={eligibility}
                    onChange={(e) => setEligibility(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs"
                  />
                </div>

                {/* Prize Pool */}
                <div className="space-y-1">
                  <label className="block font-medium text-neutral-900 text-xs">
                    Prize or Award Recognition
                  </label>
                  <input
                    type="text"
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    placeholder="e.g. Hall of Fame Inductee & Homepage Feature"
                    className="w-full p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs"
                  />
                </div>
              </div>

              {/* Rules List */}
              <div className="bg-white rounded-2xl p-4 space-y-2.5">
                <label className="block font-medium text-neutral-900 text-xs">
                  Competition Rules
                </label>
                <div className="space-y-1.5">
                  {rules.map((rule, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-2 p-2.5 bg-[#F6F7F9] rounded-xl text-black text-xs">
                      <span className="leading-relaxed">• {rule}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRule(idx)}
                        className="text-neutral-900 hover:text-red-600 cursor-pointer p-1 shrink-0"
                        aria-label="Remove rule"
                      >
                        <Trash2 className="w-4 h-4 stroke-[1.75]" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add rule input */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newRuleInput}
                    onChange={(e) => setNewRuleInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRule();
                      }
                    }}
                    placeholder="Add a rule and press Enter..."
                    className="flex-1 p-2.5 rounded-xl border border-neutral-200 text-black outline-none focus:border-blue-600 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="px-3.5 py-2 bg-neutral-900 hover:bg-black text-white text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Form Buttons */}
              <div className="pt-1 flex gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 min-h-[44px] py-2.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors cursor-pointer text-center"
                >
                  {isSubmitting ? 'Publishing...' : 'Publish Competition'}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2.5 text-xs font-semibold bg-white border border-neutral-200 text-neutral-900 rounded-xl hover:bg-neutral-100 transition-colors cursor-pointer"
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
