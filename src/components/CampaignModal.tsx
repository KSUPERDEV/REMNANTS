import { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Lock, Play, Shield, Target, X } from 'lucide-react';
import {
  CAMPAIGN_MISSIONS,
  FACTION_LORE,
  isMissionUnlocked,
  STORY_CHARACTERS,
  WORLD_LORE,
  type CampaignMission,
  type CampaignProgress,
} from '../game/campaign';
import { getMapMeta } from '../game/maps';
import { ALL_NATIONS, NATIONS, type Difficulty, type NationId } from '../game/types';

interface CampaignModalProps {
  progress: CampaignProgress;
  defaultNation: NationId;
  onClose: () => void;
  onStartMission: (mission: CampaignMission, chosenNation?: NationId) => void;
}

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'ง่าย',
  normal: 'ปานกลาง',
  hard: 'ยาก',
};

function formatBestTime(sec?: number): string {
  if (!sec || sec <= 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function CampaignModal({
  progress,
  defaultNation,
  onClose,
  onStartMission,
}: CampaignModalProps) {
  const initialMissionId = useMemo(() => {
    if (progress.lastPlayedId && isMissionUnlocked(progress.lastPlayedId, progress)) {
      return progress.lastPlayedId;
    }
    const nextUnfinished = CAMPAIGN_MISSIONS.find(
      (m) => isMissionUnlocked(m.id, progress) && !progress.completedIds.includes(m.id)
    );
    return nextUnfinished?.id ?? CAMPAIGN_MISSIONS[0].id;
  }, [progress]);

  const [tab, setTab] = useState<'missions' | 'codex'>('missions');
  const [selectedId, setSelectedId] = useState<string>(initialMissionId);
  const [chosenNation, setChosenNation] = useState<NationId>(defaultNation);

  const selectedMission =
    CAMPAIGN_MISSIONS.find((m) => m.id === selectedId) ?? CAMPAIGN_MISSIONS[0];
  const unlocked = isMissionUnlocked(selectedMission.id, progress);
  const completed = progress.completedIds.includes(selectedMission.id);
  const speaker = STORY_CHARACTERS[selectedMission.briefingSpeaker];
  const mapMeta = getMapMeta(selectedMission.mapId);
  const bestTime = progress.bestTimeSec[selectedMission.id];
  const completedCount = CAMPAIGN_MISSIONS.filter((m) =>
    progress.completedIds.includes(m.id)
  ).length;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-2.5 sm:p-5">
      <div
        role="dialog"
        aria-label="โหมดเนื้อเรื่อง เถ้าถ่านแห่งยุโรป"
        className="ra2-panel rounded w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white leading-none truncate">
              โหมดเนื้อเรื่อง
            </h2>
            <span className="hidden sm:inline text-xs text-[#9aa5b1] font-mono-num whitespace-nowrap">
              {WORLD_LORE.titleTh} · ผ่านแล้ว {completedCount}/{CAMPAIGN_MISSIONS.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('missions')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tab === 'missions'
                  ? 'bg-[#d99b1e] text-[#11161b]'
                  : 'ra2-btn-secondary text-[#cbd5e1] hover:text-white'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              ภารกิจเนื้อเรื่อง
            </button>
            <button
              type="button"
              onClick={() => setTab('codex')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tab === 'codex'
                  ? 'bg-[#d99b1e] text-[#11161b]'
                  : 'ra2-btn-secondary text-[#cbd5e1] hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              แฟ้มข้อมูล
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-[#9aa5b1] hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {tab === 'missions' ? (
          <div className="flex-1 overflow-y-auto ra2-scroll p-3 sm:p-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left Mission List */}
              <div className="lg:col-span-4 space-y-2">
                {CAMPAIGN_MISSIONS.map((m) => {
                  const mUnlocked = isMissionUnlocked(m.id, progress);
                  const mDone = progress.completedIds.includes(m.id);
                  const active = m.id === selectedMission.id;
                  const mMap = getMapMeta(m.mapId);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedId(m.id)}
                      className={`w-full text-left p-3 rounded transition-all cursor-pointer ${
                        active
                          ? 'ra2-slot ra2-slot-active'
                          : 'ra2-slot hover:opacity-100 opacity-90'
                      } ${!mUnlocked ? 'opacity-65' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <span className="text-[11px] font-semibold text-[#ffd86b] whitespace-nowrap">
                          {m.chapterTh}
                        </span>
                        <span className="flex items-center gap-1 text-[11px] font-mono-num whitespace-nowrap">
                          {mDone ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#3ef0b4]" />
                              <span className="text-[#3ef0b4]">
                                {formatBestTime(progress.bestTimeSec[m.id])}
                              </span>
                            </>
                          ) : mUnlocked ? (
                            <span className="text-[#9aa5b1]">
                              {DIFFICULTY_LABEL[m.difficulty]}
                            </span>
                          ) : (
                            <>
                              <Lock className="w-3.5 h-3.5 text-[#9aa5b1]" />
                              <span className="text-[#9aa5b1]">ล็อก</span>
                            </>
                          )}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white leading-snug">
                        {m.titleTh}
                      </div>
                      <div className="text-[11px] text-[#9aa5b1] mt-0.5 truncate">
                        {mMap.nameTh} ·{' '}
                        {m.allowNationChoice
                          ? 'เลือกชาติได้'
                          : NATIONS[m.playerNation].nameTh}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Right Detailed Briefing */}
              <div className="lg:col-span-8 flex flex-col gap-3">
                {/* Mission Backdrop */}
                <div className="relative h-36 sm:h-44 rounded overflow-hidden border border-white/10 bg-[#1a222b]">
                  <img
                    src={selectedMission.backdropPath}
                    alt={selectedMission.titleTh}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(16,21,26,0.22) 0%, rgba(16,21,26,0.72) 55%, rgba(16,21,26,0.96) 100%)',
                    }}
                  />
                  <div className="relative z-10 h-full flex flex-col justify-end p-4">
                    <div className="text-xs font-semibold text-[#ffd86b] mb-0.5">
                      {selectedMission.chapterTh} · {selectedMission.locationTh}
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                      {selectedMission.titleTh}
                    </h3>
                    <div className="text-[11px] text-[#cbd5e1] mt-1 font-mono-num">
                      แผนที่: {mapMeta.nameTh} · ความยาก: {DIFFICULTY_LABEL[selectedMission.difficulty]} · เงินเริ่มต้น: ${selectedMission.startingCredits.toLocaleString()}
                      {completed && bestTime ? ` · สถิติเร็วสุด: ${formatBestTime(bestTime)}` : ''}
                    </div>
                  </div>
                </div>

                {/* Speaker & Briefing Text */}
                <div className="ra2-slot rounded p-3.5 flex flex-col sm:flex-row gap-3.5">
                  <div className="flex sm:flex-col items-center sm:items-start gap-2.5 sm:w-28 shrink-0">
                    <div className="w-16 h-16 sm:w-24 sm:h-24 rounded overflow-hidden border border-[#d9a441]/50 bg-[#1e2630] shrink-0">
                      <img
                        src={speaker.portraitPath}
                        alt={speaker.nameTh}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white leading-tight">
                        {speaker.nameTh}
                      </div>
                      <div className="text-[10px] text-[#9aa5b1] leading-tight mt-0.5">
                        {speaker.roleTh}
                      </div>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-xs sm:text-sm text-[#e2e8f0] leading-relaxed">
                      {selectedMission.briefingTextTh}
                    </p>
                    <div className="text-[11px] text-[#ffd86b]/90 pt-2 border-t border-white/10">
                      ข่าวกรอง: {selectedMission.intelNoteTh}
                    </div>
                  </div>
                </div>

                {/* Forces & Objectives */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="ra2-slot rounded p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Target className="w-3.5 h-3.5 text-[#ffd86b]" />
                      เป้าหมายภารกิจ
                    </div>
                    <ul className="space-y-1.5">
                      {selectedMission.objectives.map((obj) => (
                        <li
                          key={obj.id}
                          className="flex items-start gap-2 text-xs text-[#cbd5e1]"
                        >
                          <span
                            className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                              obj.primary ? 'bg-[#d99b1e]' : 'bg-[#64748b]'
                            }`}
                          />
                          <span>
                            {obj.labelTh}
                            {obj.primary ? ' (หลัก)' : ' (รอง)'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="ra2-slot rounded p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                      <Shield className="w-3.5 h-3.5 text-[#7ec8ff]" />
                      กำลังรบในสมรภูมิ
                    </div>
                    <div className="space-y-1.5">
                      {selectedMission.forces.map((f, idx) => {
                        const fn = NATIONS[f.nation];
                        return (
                          <div
                            key={`${f.name}-${idx}`}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={fn.emblemPath}
                                alt={fn.name}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded object-cover border border-black/40 shrink-0"
                              />
                              <span className="text-[#e2e8f0] truncate">{f.name}</span>
                            </div>
                            <span
                              className={`text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                                f.isAlly ? 'text-[#3ef0b4]' : 'text-[#ff8a75]'
                              }`}
                            >
                              {f.isAlly ? 'พันธมิตร' : 'ศัตรู'} · {DIFFICULTY_LABEL[f.difficulty]}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Nation Selector for Final Mission */}
                {selectedMission.allowNationChoice && (
                  <div className="ra2-slot rounded p-3 space-y-2">
                    <div className="text-xs font-bold text-white">
                      เลือกชาติที่คุณต้องการนำทัพในบทสรุป
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {ALL_NATIONS.map((nid) => {
                        const spec = NATIONS[nid];
                        const active = chosenNation === nid;
                        return (
                          <button
                            key={nid}
                            type="button"
                            onClick={() => setChosenNation(nid)}
                            className={`ra2-slot flex flex-col items-center p-1.5 rounded cursor-pointer transition-all ${
                              active ? 'ra2-slot-active' : 'opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={spec.emblemPath}
                              alt={spec.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded object-cover mb-1 border border-black/40"
                            />
                            <span className="text-[10px] font-bold text-white truncate max-w-full">
                              {spec.nameTh}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Launch Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs text-[#9aa5b1]">
                    {unlocked
                      ? `เล่นเป็นฝ่าย ${
                          NATIONS[
                            selectedMission.allowNationChoice
                              ? chosenNation
                              : selectedMission.playerNation
                          ].nameTh
                        }`
                      : 'ผ่านภารกิจก่อนหน้าเพื่อปลดล็อกบทนี้'}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="ra2-btn-secondary px-4 py-2.5 rounded text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                    >
                      ปิด
                    </button>
                    <button
                      type="button"
                      disabled={!unlocked}
                      onClick={() =>
                        onStartMission(
                          selectedMission,
                          selectedMission.allowNationChoice ? chosenNation : undefined
                        )
                      }
                      className="ra2-btn-primary px-6 py-2.5 rounded text-sm font-bold text-white flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {unlocked ? (
                        <Play className="w-4 h-4 fill-current" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                      เริ่มภารกิจ
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Lore Codex Tab */
          <div className="flex-1 overflow-y-auto ra2-scroll p-4 space-y-5">
            <div className="ra2-slot rounded p-4 sm:p-5 space-y-2.5">
              <div className="text-xs font-semibold text-[#ffd86b]">
                บันทึกประวัติศาสตร์ · {WORLD_LORE.era}
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                {WORLD_LORE.titleTh}
              </h3>
              <div className="space-y-2 pt-1">
                {WORLD_LORE.paragraphs.map((p, i) => (
                  <p key={i} className="text-xs sm:text-sm text-[#cbd5e1] leading-relaxed">
                    {p}
                  </p>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#ffd86b] mb-3">
                ประวัติและอุดมการณ์ทั้ง 5 ฝ่าย
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ALL_NATIONS.map((nid) => {
                  const spec = NATIONS[nid];
                  const lore = FACTION_LORE[nid];
                  return (
                    <div
                      key={nid}
                      className="ra2-slot rounded p-3.5 flex gap-3.5 items-start"
                    >
                      <div className="w-14 h-14 rounded overflow-hidden border border-white/15 bg-[#1e2630] shrink-0">
                        <img
                          src={spec.emblemPath}
                          alt={spec.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-sm font-bold text-white">
                            {spec.nameTh}
                          </span>
                          <span className="text-[11px] text-[#9aa5b1]">
                            {spec.name}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#ffd86b]">
                          “{lore.mottoTh}” · ยูนิตพิเศษ: {spec.specialUnitNameTh}
                        </div>
                        <p className="text-xs text-[#cbd5e1] leading-relaxed">
                          {lore.summaryTh}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
