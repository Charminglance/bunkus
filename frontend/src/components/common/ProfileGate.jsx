import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AlertTriangle, ArrowRight } from 'lucide-react';

/** True when a student is logged in and their profile is not 100% complete. */
export const isProfileBlocked = (user, profileCompletion) =>
  user?.user_type === 'student' && !!profileCompletion && profileCompletion.percentage < 100;

/** Inline notice shown on action forms that require a complete profile. */
export function ProfileGateNotice({ action = 'this action' }) {
  const { user, profileCompletion } = useAuth();
  const navigate = useNavigate();
  if (!isProfileBlocked(user, profileCompletion)) return null;
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 flex items-start gap-3">
      <AlertTriangle size={18} className="text-amber-500 flex-shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-semibold">Complete your profile first</p>
        <p className="text-xs mt-0.5">Your profile is {profileCompletion.percentage}% complete. Finish it before you use {action}.</p>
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
