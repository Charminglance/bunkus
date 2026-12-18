import React from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AlertTriangle, ArrowRight } from 'lucide-react';

export function useProfileGate(onBlocked) {
  const { user, refreshStudentProfile } = useAuth();
  const { completion, showProfileRequirement } = useOutletContext();
  const blocked = user?.user_type === 'student' && completion?.percentage < 100;

  const revealRequirement = (requiredCompletion) => {
    onBlocked?.();
    showProfileRequirement(requiredCompletion);
  };

  function canProceed() {
    if (!blocked) return true;
    revealRequirement(completion);
    return false;
  }

  function handleProfileError(error) {
    const response = error.response?.data;
    if (response?.code !== 'PROFILE_INCOMPLETE') return false;
    revealRequirement(response.completion);
    refreshStudentProfile();
    return true;
  }

  return { blocked, completion, canProceed, handleProfileError };
}

/** Inline notice shown on action forms that require a complete profile. */
export function ProfileGateNotice({ action = 'this action' }) {
  const { blocked, completion } = useProfileGate();
  const navigate = useNavigate();
  if (!blocked) return null;
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 flex items-start gap-3">
      <AlertTriangle size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-semibold">Complete your profile first</p>
        <p className="text-xs mt-0.5">Your profile is {completion.percentage}% complete. Reach 100% before you can submit {action}.</p>
      </div>
      <button
        type="button"
        onClick={() => navigate('/profile')}
        className="text-xs font-semibold text-amber-900 hover:underline flex items-center gap-1 flex-shrink-0"
      >
        Complete <ArrowRight size={13} />
      </button>
    </div>
  );
}
