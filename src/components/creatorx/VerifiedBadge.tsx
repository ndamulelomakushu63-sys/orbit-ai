import React from 'react';

interface VerifiedBadgeProps {
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({ 
  size = 'sm',
  className = '' 
}) => {
  const sizeClasses = {
    xs: 'w-3 h-3',
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4'
  };

  const iconSizes = {
    xs: 'w-2 h-2 stroke-[3.5]',
    sm: 'w-2.5 h-2.5 stroke-[3]',
    md: 'w-2.5 h-2.5 stroke-[3]'
  };

  return (
    <span 
      className={`inline-flex items-center justify-center rounded-full bg-blue-600 text-white shrink-0 select-none ${sizeClasses[size]} ${className}`}
      title="Verified Creator"
      aria-label="Verified Creator"
    >
      <svg 
        className={`${iconSizes[size]} text-white fill-none`} 
        viewBox="0 0 24 24"
      >
        <path 
          strokeLinecap="round" 
          strokeLinejoin="round" 
          stroke="currentColor" 
          d="M4.5 12.75l6 6 9-13.5" 
        />
      </svg>
    </span>
  );
};
