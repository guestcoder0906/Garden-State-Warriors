import React from 'react';

interface MilitaryBranchCrestProps {
  branchId: string;
  className?: string;
}

const BRANCH_SEAL_IMAGES: Record<string, { src: string; alt: string }> = {
  army: {
    src: '/assets/aistudio/Army_logo_5437dd13.webp',
    alt: 'U.S. Army Seal',
  },
  marines: {
    src: '/assets/aistudio/marine_corps_cc55b8fc.webp',
    alt: 'U.S. Marine Corps Seal',
  },
  navy: {
    src: '/assets/aistudio/Navy_logo_b5b4699a.webp',
    alt: 'U.S. Navy Seal',
  },
  airforce: {
    src: '/assets/aistudio/airforce_144ea403.png',
    alt: 'Department of the Air Force Seal',
  },
  spaceforce: {
    src: '/assets/aistudio/space_force_d33c30d9.webp',
    alt: 'U.S. Space Force Seal',
  },
  coastguard: {
    src: '/assets/aistudio/coastguard_a049c537.png',
    alt: 'U.S. Coast Guard Seal',
  },
};

/**
 * Official U.S. Armed Forces branch seals for all 6 branches:
 * Army, Marine Corps, Navy, Air Force, Space Force, and Coast Guard.
 */
export const MilitaryBranchCrest: React.FC<MilitaryBranchCrestProps> = ({
  branchId,
  className = 'w-12 h-12',
}) => {
  const seal = BRANCH_SEAL_IMAGES[branchId] || BRANCH_SEAL_IMAGES.coastguard;

  return (
    <img
      src={seal.src}
      alt={seal.alt}
      width={48}
      height={48}
      loading="eager"
      decoding="async"
      className={`${className} rounded-full object-contain shrink-0`}
    />
  );
};
