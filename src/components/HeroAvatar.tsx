const HERO_REFERENCE_SRC = '/assets/aistudio/file_000000000c6892118c5cc2bfac3d4525_dc0eef02.png';

interface HeroAvatarProps {
  variant?: 'face' | 'portrait';
  className?: string;
}

/**
 * Displays the user's attached main character reference image cropped cleanly
 * either to the front close-up portrait ('face') or full standing hero ('portrait').
 */
export function HeroAvatar({ variant = 'face', className = '' }: HeroAvatarProps) {
  if (variant === 'portrait') {
    return (
      <div className={`relative overflow-hidden bg-[#1b222c] ${className}`}>
        <img
          src={HERO_REFERENCE_SRC}
          alt="Main character in black Kashmiri pheran and Kani shawl"
          draggable={false}
          className="pointer-events-none block max-w-none select-none"
          style={{
            width: '248%',
            height: 'auto',
            marginLeft: '0%',
            marginTop: '0%',
          }}
        />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#1b222c] ${className}`}>
      <img
        src={HERO_REFERENCE_SRC}
        alt="Main character portrait"
        draggable={false}
        className="pointer-events-none block max-w-none select-none"
        style={{
          width: '495%',
          height: 'auto',
          marginLeft: '-203%',
          marginTop: '-10%',
        }}
      />
    </div>
  );
}
