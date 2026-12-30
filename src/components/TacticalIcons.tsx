import { NATIONS, type BuildingType, type NationId, type UnitType } from '../game/types';

export function EntityIcon({
  id,
  nation = 'alliance',
  className = 'w-6 h-6',
}: {
  id: BuildingType | UnitType;
  nation?: NationId;
  className?: string;
}) {
  const accent = NATIONS[nation]?.accent ?? '#7ec8ff';

  switch (id) {
    case 'cy':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M3 16l9 5 9-5V9l-9-5-9 5v7z" fill="#3b4654" stroke="#0f1419" strokeWidth="1.5" />
          <path d="M3 9l9 5 9-5" stroke={accent} strokeWidth="1.5" />
          <path d="M9 11l7-6m0 0h-3m3 0v3" stroke="#ffd166" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'power':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="10" width="16" height="10" rx="1" fill="#3b4654" stroke="#0f1419" strokeWidth="1.5" />
          <circle cx="9" cy="10" r="3.5" fill="#3ef0b4" stroke="#0f1419" strokeWidth="1.2" />
          <circle cx="15" cy="10" r="3.5" fill="#3ef0b4" stroke="#0f1419" strokeWidth="1.2" />
          <path d="M12.5 3L9 8h3l-1 4 4-5h-3l.5-4z" fill="#fde047" stroke="#0f1419" strokeWidth="0.9" />
        </svg>
      );
    case 'refinery':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3" y="9" width="18" height="11" rx="1" fill="#465260" stroke="#0f1419" strokeWidth="1.5" />
          <path d="M6 9V5h5v4" fill="#d99b1e" stroke="#0f1419" strokeWidth="1.4" />
          <path d="M14 13l3-2 3 2v4l-3 2-3-2v-4z" fill="#fbbf24" stroke="#0f1419" strokeWidth="1.2" />
        </svg>
      );
    case 'barracks':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M3 12l9-6 9 6v8H3v-8z" fill="#465260" stroke="#0f1419" strokeWidth="1.5" />
          <rect x="9" y="13" width="6" height="7" fill="#182028" />
          <path d="M12 8l1.2 2.4 2.6.4-1.9 1.8.4 2.6-2.3-1.2-2.3 1.2.4-2.6-1.9-1.8 2.6-.4L12 8z" fill={accent} />
        </svg>
      );
    case 'factory':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M3 19V9l6-3v3l6-3v3l6-2v12H3z" fill="#465260" stroke="#0f1419" strokeWidth="1.5" />
          <rect x="7" y="13" width="10" height="6" fill="#182028" />
          <rect x="17" y="4" width="3" height="6" fill={accent} />
        </svg>
      );
    case 'radar':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="7" y="14" width="10" height="7" fill="#465260" stroke="#0f1419" strokeWidth="1.5" />
          <path d="M6 12a6 6 0 0112 0" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2" fill="#fde047" />
          <path d="M12 12L17 5" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'tech':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M4 19h16l-2-6H6l-2 6z" fill="#3b4654" stroke="#0f1419" strokeWidth="1.5" />
          <path d="M12 3l4 8H8l4-8z" fill={accent} stroke="#0f1419" strokeWidth="1.3" />
          <circle cx="12" cy="10" r="2.2" fill="#fff" />
        </svg>
      );
    case 'turret':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="6" y="14" width="12" height="7" rx="1" fill="#465260" stroke="#0f1419" strokeWidth="1.5" />
          <circle cx="12" cy="10" r="4.5" fill={accent} stroke="#0f1419" strokeWidth="1.4" />
          <path d="M12 7V3" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'repair':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="6" width="16" height="14" rx="2" fill="#3b4654" stroke="#0f1419" strokeWidth="1.5" />
          <path d="M12 9v8M8 13h8" stroke="#34d399" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'rifle':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="11" cy="7" r="3" fill="#f1d1b5" stroke="#0f1419" strokeWidth="1.3" />
          <path d="M7 20v-7a3 3 0 016 0v7" fill={accent} stroke="#0f1419" strokeWidth="1.3" />
          <path d="M12 13h8" stroke="#cbd5e1" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'rocket':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="9" cy="7" r="3" fill="#f1d1b5" stroke="#0f1419" strokeWidth="1.3" />
          <path d="M6 20v-6a3 3 0 016 0v6" fill={accent} stroke="#0f1419" strokeWidth="1.3" />
          <path d="M7 11l12-4" stroke="#f97316" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 'shock':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <circle cx="10" cy="7" r="3.2" fill={accent} stroke="#0f1419" strokeWidth="1.3" />
          <path d="M6 20v-6a4 4 0 018 0v6" fill="#475569" stroke="#0f1419" strokeWidth="1.3" />
          <path d="M16 4l-3 6h4l-2 6" stroke="#7dd3fc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'engineer':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <path d="M14.7 6.3a4 4 0 00-5.4 5.4l-5 5 2 2 5-5a4 4 0 005.4-5.4l-2 2-2-2 2-2z" fill="#fbbf24" stroke="#0f1419" strokeWidth="1.2" />
        </svg>
      );
    case 'harvester':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="4" y="10" width="16" height="8" rx="2" fill="#475569" stroke="#0f1419" strokeWidth="1.5" />
          <path d="M6 10l2-4h8l2 4" fill="#fbbf24" stroke="#0f1419" strokeWidth="1.3" />
          <circle cx="7" cy="18" r="2.2" fill="#0f1419" />
          <circle cx="17" cy="18" r="2.2" fill="#0f1419" />
        </svg>
      );
    case 'light_tank':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3" y="13" width="18" height="6" rx="3" fill="#1e293b" stroke="#0f1419" strokeWidth="1.2" />
          <path d="M6 13l2-4h8l2 4" fill={accent} stroke="#0f1419" strokeWidth="1.3" />
          <path d="M14 10h7" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'mbt':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="2" y="13" width="20" height="7" rx="3" fill="#1e293b" stroke="#0f1419" strokeWidth="1.2" />
          <rect x="5" y="8" width="12" height="6" rx="1.5" fill={accent} stroke="#0f1419" strokeWidth="1.3" />
          <path d="M16 10h7" stroke="#e2e8f0" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'artillery':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="3" y="14" width="18" height="6" rx="2.5" fill="#1e293b" stroke="#0f1419" strokeWidth="1.2" />
          <path d="M7 14l9-9" stroke="#f97316" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="17" cy="4" r="1.8" fill="#fde047" />
        </svg>
      );
    case 'special':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="2" y="13" width="20" height="7" rx="2.5" fill="#1e293b" stroke="#0f1419" strokeWidth="1.2" />
          <path d="M5 13l2-6h9l3 6" fill={accent} stroke="#0f1419" strokeWidth="1.4" />
          <path d="M15 8h7M15 11h7" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="11" cy="9.5" r="2.2" fill="#fff" />
        </svg>
      );
    case 'mcv':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none">
          <rect x="2" y="8" width="20" height="10" rx="1.5" fill="#475569" stroke="#0f1419" strokeWidth="1.5" />
          <rect x="4" y="10" width="10" height="6" fill={accent} />
          <circle cx="6.5" cy="18.5" r="2.2" fill="#0f1419" />
          <circle cx="17.5" cy="18.5" r="2.2" fill="#0f1419" />
        </svg>
      );
  }
}
