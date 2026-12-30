import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Radio, X } from 'lucide-react';
import {
  STORY_CHARACTERS,
  type CampaignMission,
  type EvaluatedObjective,
  type RadioTransmission,
} from '../game/campaign';

interface StoryOverlayProps {
  mission: CampaignMission;
  objectives: EvaluatedObjective[];
  transmission: RadioTransmission | null;
  onDismissTransmission: () => void;
}

export function StoryOverlay({
  mission,
  objectives,
  transmission,
  onDismissTransmission,
}: StoryOverlayProps) {
  const [collapsed, setCollapsed] = useState(false);
  const doneCount = objectives.filter((o) => o.done).length;
  const speaker = transmission ? STORY_CHARACTERS[transmission.speaker] : null;

  return (
    <>
      {/* Collapsible Mission Objectives Panel below Top-Left Telemetry */}
      <div className="pointer-events-auto fixed top-[62px] left-2.5 z-20 w-[238px] sm:w-[258px] ra2-panel rounded overflow-hidden">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-white/5 cursor-pointer"
        >
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-[#ffd86b] leading-none">
              {mission.chapterTh} · ภารกิจ
            </div>
            <div className="text-xs font-bold text-white truncate mt-0.5">
              {mission.titleTh}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0 text-[11px] font-mono-num text-[#cbd5e1]">
            <span>
              {doneCount}/{objectives.length}
            </span>
            {collapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </div>
        </button>

        {!collapsed && (
          <ul className="px-3 pb-2.5 pt-1.5 space-y-1.5 border-t border-white/10">
            {objectives.map((obj) => (
              <li
                key={obj.id}
                className="flex items-start justify-between gap-2 text-[11px] leading-snug"
              >
                <span className="flex items-start gap-1.5 min-w-0">
                  {obj.done ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#3ef0b4] shrink-0 mt-0.5" />
                  ) : (
                    <Circle
                      className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                        obj.primary ? 'text-[#ffd86b]' : 'text-[#64748b]'
                      }`}
                    />
                  )}
                  <span
                    className={
                      obj.done ? 'text-[#9aa5b1] line-through' : 'text-[#e2e8f0]'
                    }
                  >
                    {obj.labelTh}
                  </span>
                </span>
                <span
                  className={`font-mono-num text-[10px] shrink-0 mt-0.5 ${
                    obj.done ? 'text-[#3ef0b4]' : 'text-[#9aa5b1]'
                  }`}
                >
                  {obj.progressText}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Bottom-Center Radio Transmission Bar */}
      {transmission && speaker && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2 z-30 w-[92vw] max-w-lg ra2-panel rounded p-2.5 sm:p-3 flex items-start gap-3 shadow-2xl border border-[#d9a441]/60"
        >
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded overflow-hidden border border-[#d9a441]/50 bg-[#1e2630] shrink-0">
            <img
              src={speaker.portraitPath}
              alt={speaker.nameTh}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Radio className="w-3.5 h-3.5 text-[#ffd86b] shrink-0" />
                <span className="text-xs font-bold text-[#ffd86b] truncate">
                  {speaker.nameTh}
                </span>
                <span className="hidden sm:inline text-[10px] text-[#9aa5b1] truncate">
                  · {speaker.roleTh}
                </span>
              </div>
              <button
                type="button"
                onClick={onDismissTransmission}
                aria-label="รับทราบข้อความวิทยุ"
                className="flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold text-[#cbd5e1] hover:text-white rounded hover:bg-white/10 cursor-pointer whitespace-nowrap shrink-0"
              >
                รับทราบ
                <X className="w-3 h-3" />
              </button>
            </div>
            <p className="text-xs text-[#e2e8f0] leading-relaxed">
              {transmission.textTh}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
