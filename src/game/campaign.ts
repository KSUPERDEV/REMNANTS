import type { BuildingType, Difficulty, MapId, NationId, UnitType } from './types';

export type CharacterId = 'crane' | 'novak' | 'volkov';

export interface StoryCharacter {
  id: CharacterId;
  nameTh: string;
  roleTh: string;
  factionHintTh: string;
  portraitPath: string;
}

export const STORY_CHARACTERS: Record<CharacterId, StoryCharacter> = {
  crane: {
    id: 'crane',
    nameTh: 'พล.อ. มาร์คัส เครน',
    roleTh: 'ผู้บัญชาการสูงสุดกองบัญชาการกลาง',
    factionHintTh: 'พันธมิตร / G.T.I',
    portraitPath: '/src/assets/images/commander_briefing_hq_1798616334729.jpg',
  },
  novak: {
    id: 'novak',
    nameTh: 'ร.อ. เอเลนา โนวัค',
    roleTh: 'เจ้าหน้าที่ข่าวกรองและยุทธการ',
    factionHintTh: 'หน่วยวิเคราะห์ภาคสนาม',
    portraitPath: '/src/assets/images/intel_officer_radio_1798616334738.jpg',
  },
  volkov: {
    id: 'volkov',
    nameTh: 'พ.อ. วิคเตอร์ วอลคอฟ',
    roleTh: 'ผู้บังคับการกองพลแนวรบเหล็ก',
    factionHintTh: 'แนวรบเหล็ก / ฝ่ายตรงข้าม',
    portraitPath: '/src/assets/images/enemy_warlord_brief_1798616334621.jpg',
  },
};

export const WORLD_LORE = {
  era: 'ปี 2034',
  titleTh: 'เถ้าถ่านแห่งยุโรป (Ashes of Europe)',
  paragraphs: [
    'หลังวิกฤตโครงข่ายพลังงานและฤดูหนาวรุนแรงในปี 2032 แหล่งแร่โลหะผสมและสายแร่หายากกลายเป็นทรัพยากรเดียวที่หล่อเลี้ยงโรงไฟฟ้าและอุตสาหกรรมป้องกันประเทศได้ทั่วทวีป',
    'รัฐบาลเก่าล่มสลายลง เหลือเพียงเศษซากกองทัพที่รวมตัวกันใหม่ในนาม 5 กลุ่มอำนาจ แย่งชิงสะพานยุทธศาสตร์ หุบเขา และแหล่งแร่สุดท้ายที่ยังเหลืออยู่',
    'ในฐานะผู้บัญชาการภาคสนาม คำสั่งของคุณไม่ใช่แค่ชัยชนะทางยุทธวิธี แต่คือการตัดสินว่าใครจะได้เป็นผู้เขียนบทสรุปของสงครามครั้งนี้',
  ],
};

export const FACTION_LORE: Record<NationId, { mottoTh: string; summaryTh: string }> = {
  alliance: {
    mottoTh: 'ความแม่นยำเหนือกำลัง',
    summaryTh: 'เศษซากกองทัพยุโรปตะวันตกที่ยึดมั่นในระบบสื่อสารดาวเทียม อาวุธโซลาร์แม่นยำสูง และการประสานกำลังเคลื่อนที่เร็ว',
  },
  iron: {
    mottoTh: 'เหล็กกล้าไม่เคยสั่นคลอน',
    summaryTh: 'กองพลยานเกราะหนักทางตะวันออกที่เน้นปืนใหญ่คู่ เกราะหนา ป้อมเทสลา และรถถังแมมมอธที่ซ่อมแซมตัวเองในสนามรบได้',
  },
  dominion: {
    mottoTh: 'พายุเหล็กจากสันเขา',
    summaryTh: 'แนวร่วมเมืองอุตสาหกรรมภาคใต้ที่ทุ่มงบกับปืนใหญ่พลาสม่าและหุ่นรบโชกุนเพื่อทำลายแนวป้องกันศัตรูจากระยะไกล',
  },
  gti: {
    mottoTh: 'เจาะทะลุทุกแนวต้าน',
    summaryTh: 'กองกำลังปฏิบัติการยุทธศาสตร์ข้ามชาติที่ครอบครองเทคโนโลยีเรลกันความเร็วเหนือเสียงและยุทธวิธีการซุ่มยิงเกราะหนัก',
  },
  haavk: {
    mottoTh: 'เงาที่คุมสมรภูมิ',
    summaryTh: 'องค์กรอิสระลึกลับที่แทรกซึมเข้าทุกแนวรบด้วยรถถังโฮเวอร์สเปกเตอร์และคลื่นแม่เหล็กไฟฟ้าตัดระบบข้าศึก',
  },
};

export type ObjectiveCondition =
  | { kind: 'build_building'; building: BuildingType; target: number }
  | { kind: 'train_unit'; unit: UnitType; target: number }
  | { kind: 'harvest_ore'; target: number }
  | { kind: 'destroy_units'; target: number }
  | { kind: 'defeat_all_enemies' };

export interface MissionObjectiveSpec {
  id: string;
  labelTh: string;
  primary: boolean;
  condition: ObjectiveCondition;
}

export type TransmissionTrigger =
  | { kind: 'tick'; minTick: number }
  | { kind: 'has_building'; building: BuildingType }
  | { kind: 'has_unit'; unit: UnitType }
  | { kind: 'ore_harvested'; amount: number }
  | { kind: 'units_destroyed'; count: number }
  | { kind: 'enemy_defeated'; count: number };

export interface RadioTransmission {
  id: string;
  speaker: CharacterId;
  textTh: string;
  trigger: TransmissionTrigger;
}

export interface CampaignForce {
  name: string;
  nation: NationId;
  team: number;
  difficulty: Difficulty;
  isAlly?: boolean;
}

export interface CampaignMission {
  id: string;
  order: number;
  titleTh: string;
  chapterTh: string;
  locationTh: string;
  mapId: MapId;
  backdropPath: string;
  playerNation: NationId;
  allowNationChoice?: boolean;
  startingCredits: number;
  difficulty: Difficulty;
  briefingSpeaker: CharacterId;
  briefingTextTh: string;
  intelNoteTh: string;
  forces: CampaignForce[];
  objectives: MissionObjectiveSpec[];
  transmissions: RadioTransmission[];
  victoryDebriefTh: string;
  defeatDebriefTh: string;
}

export interface MissionLiveStats {
  tick: number;
  oreHarvested: number;
  unitsDestroyed: number;
  enemiesDefeated: number;
  buildingCounts: Partial<Record<BuildingType, number>>;
  unitCounts: Partial<Record<UnitType, number>>;
  allEnemiesDefeated: boolean;
}

export interface EvaluatedObjective {
  id: string;
  labelTh: string;
  primary: boolean;
  done: boolean;
  progressText: string;
}

export interface CampaignProgress {
  completedIds: string[];
  bestTimeSec: Record<string, number>;
  lastPlayedId: string | null;
}

export const CAMPAIGN_STORAGE_KEY = 'remnants_campaign_progress_v1';

export const CAMPAIGN_MISSIONS: CampaignMission[] = [
  {
    id: 'm1_iron_crossing',
    order: 1,
    titleTh: 'สะพานเหล็กไร้เงา',
    chapterTh: 'บทที่ 1',
    locationTh: 'ชายแดนแม่น้ำยุโรปกลาง · ฤดูหนาว',
    mapId: 'iron_crossing',
    backdropPath: '/src/assets/images/remnants_modern_military_1798403446725.jpg',
    playerNation: 'alliance',
    startingCredits: 6000,
    difficulty: 'easy',
    briefingSpeaker: 'crane',
    briefingTextTh:
      'กองพลแนวรบเหล็กปิดล้อมสะพานเหล็กไว้ตั้งแต่เช้ามืด เส้นทางลำเลียงแร่ทางตะวันตกถูกตัดขาดทั้งหมด จงสร้างโรงไฟฟ้าและโรงกลั่นแร่ เก็บเสบียงให้พร้อม แล้วตีโต้เปิดทางข้ามแม่น้ำก่อนหิมะชุดใหญ่จะถล่ม',
    intelNoteTh: 'ศัตรูตั้งแนวรับเบาบางบริเวณฝั่งตรงข้ามสะพาน เหมาะกับการตั้งเศรษฐกิจและบุกด้วยรถถังเบา',
    forces: [
      { name: 'พ.อ. วอลคอฟ (แนวรบเหล็ก)', nation: 'iron', team: 1, difficulty: 'easy' },
    ],
    objectives: [
      {
        id: 'm1_refinery',
        labelTh: 'สร้างโรงกลั่นแร่ 1 แห่ง',
        primary: false,
        condition: { kind: 'build_building', building: 'refinery', target: 1 },
      },
      {
        id: 'm1_ore',
        labelTh: 'เก็บแร่ทองคำให้ได้ $450',
        primary: false,
        condition: { kind: 'harvest_ore', target: 450 },
      },
      {
        id: 'm1_win',
        labelTh: 'ทำลายกองบัญชาการศัตรูทั้งหมด',
        primary: true,
        condition: { kind: 'defeat_all_enemies' },
      },
    ],
    transmissions: [
      {
        id: 'm1_t1',
        speaker: 'novak',
        textTh: 'ผู้บัญชาการ เรารับสัญญาณฐานหลักได้แล้ว แนะนำให้สร้างโรงไฟฟ้าและโรงกลั่นแร่ก่อน รถขุดแร่พร้อมทำงานทันทีที่โรงกลั่นเปิด',
        trigger: { kind: 'tick', minTick: 10 },
      },
      {
        id: 'm1_t2',
        speaker: 'crane',
        textTh: 'โรงกลั่นแร่พร้อมใช้งานแล้ว เสบียงกำลังไหลเข้าคลัง สร้างค่ายทหารกับโรงงานรถถังเพื่อเตรียมบุกสะพานเหล็ก',
        trigger: { kind: 'has_building', building: 'refinery' },
      },
      {
        id: 'm1_t3',
        speaker: 'volkov',
        textTh: 'กล้าข้ามแม่น้ำมางั้นเหรอ... เหล็กกล้าของแนวรบเหล็กจะฝังกองกำลังของแกไว้ใต้หิมะที่นี่!',
        trigger: { kind: 'units_destroyed', count: 1 },
      },
    ],
    victoryDebriefTh: 'สะพานเหล็กกลับมาอยู่ในมือเราแล้ว ขบวนเสบียงแรกผ่านเข้าพื้นที่ได้อย่างปลอดภัย แต่ข่าวกรองเพิ่งพบสัญญาณเคลื่อนไหวขนาดใหญ่ทางตอนใต้',
    defeatDebriefTh: 'แนวป้องกันสะพานแตกพ่าย กองกำลังพันธมิตรจำเป็นต้องถอยร่นและตั้งหลักใหม่อีกครั้ง',
  },
  {
    id: 'm2_red_dunes',
    order: 2,
    titleTh: 'พายุฝุ่นแห่งสันเขาแดง',
    chapterTh: 'บทที่ 2',
    locationTh: 'ที่ราบสูงทะเลทราย · ทะเลทรายเพลิง',
    mapId: 'red_dunes',
    backdropPath: '/src/assets/images/title_key_art_1798400491022.jpg',
    playerNation: 'gti',
    startingCredits: 6500,
    difficulty: 'normal',
    briefingSpeaker: 'novak',
    briefingTextTh:
      'กองกำลังโดมิเนียนกำลังขุดเจาะสายแร่บริสุทธิ์กลางที่ราบสูงสันเขาแดงเพื่อสร้างปืนใหญ่พลาสม่า หน่วยรบ G.T.I ของคุณได้รับคำสั่งให้ตั้งฐานหน้าด่านและตัดเส้นทางกำลังพลก่อนศัตรูสะสมกองทัพสำเร็จ',
    intelNoteTh: 'ฝ่าย Dominion ใช้ปืนใหญ่ระยะไกล ควรเน้นสร้างโรงงานรถถังเพื่อส่ง Striker Tank และ MBT เข้าปะทะเร็ว',
    forces: [
      { name: 'กองพล Dominion', nation: 'dominion', team: 1, difficulty: 'normal' },
    ],
    objectives: [
      {
        id: 'm2_factory',
        labelTh: 'สร้างโรงงานรถถัง 1 แห่ง',
        primary: false,
        condition: { kind: 'build_building', building: 'factory', target: 1 },
      },
      {
        id: 'm2_kills',
        labelTh: 'ทำลายหน่วยศัตรู 4 หน่วย',
        primary: false,
        condition: { kind: 'destroy_units', target: 4 },
      },
      {
        id: 'm2_win',
        labelTh: 'ทำลายกองทัพ Dominion ทั้งหมด',
        primary: true,
        condition: { kind: 'defeat_all_enemies' },
      },
    ],
    transmissions: [
      {
        id: 'm2_t1',
        speaker: 'crane',
        textTh: 'G.T.I เข้าประจำตำแหน่งแล้ว อากาศร้อนจัดแต่สายแร่กลางหุบเขามีค่ามหาศาล เร่งตั้งโรงงานรถถังให้เร็วที่สุด',
        trigger: { kind: 'tick', minTick: 10 },
      },
      {
        id: 'm2_t2',
        speaker: 'novak',
        textTh: 'โรงงานรถถังทำงานแล้ว หากสร้างศูนย์เทคโนโลยีได้ เราจะปลดล็อกหุ่นไททันเรลกันสำหรับเจาะเกราะแนวหน้า',
        trigger: { kind: 'has_building', building: 'factory' },
      },
      {
        id: 'm2_t3',
        speaker: 'novak',
        textTh: 'ยอดเยี่ยม! แนวป้องกันหน้าของ Dominion เริ่มสั่นคลอน เดินหน้ากดดันฐานหลักของพวกมันต่อเลย',
        trigger: { kind: 'units_destroyed', count: 4 },
      },
    ],
    victoryDebriefTh: 'ที่ราบสูงสันเขาแดงถูกยึดคืนสำเร็จ แต่ข้อมูลที่กู้ได้จากซากเรดาร์ชี้ว่าฐานทัพชายฝั่งน้ำแข็งกำลังถูกปิดล้อมจากสองทิศทาง',
    defeatDebriefTh: 'กองกำลัง G.T.I ถูกตีแตกกลางพายุทราย สายแร่ตกไปอยู่ในมือ Dominion ชั่วคราว',
  },
  {
    id: 'm3_frostbite_bay',
    order: 3,
    titleTh: 'แนวต้านอ่าวน้ำแข็ง',
    chapterTh: 'บทที่ 3',
    locationTh: 'ชายฝั่งน้ำแข็งทางเหนือ · อ่าวน้ำแข็ง',
    mapId: 'frostbite_bay',
    backdropPath: '/src/assets/images/remnants_modern_military_1798403446725.jpg',
    playerNation: 'iron',
    startingCredits: 8000,
    difficulty: 'normal',
    briefingSpeaker: 'volkov',
    briefingTextTh:
      'คราวนี้ไม่ใช่มิตรภาพ แต่เป็นความอยู่รอด พันธมิตรและ G.T.I ร่วมกันปิดล้อมท่าเรือเสบียงของแนวรบเหล็กกลางอ่าวน้ำแข็ง ผู้บัญชาการต้องวางป้อมป้องกัน ต้านระลอกแรก และโต้กลับกองกำลังทั้งสองฝ่ายให้พังทลาย',
    intelNoteTh: 'ศัตรูมี 2 ฝ่ายพร้อมกัน แนะนำให้สร้างป้อมเทสลา/ป้อมป้องกันใกล้ทางคอขวดก่อนเคลื่อนทัพใหญ่',
    forces: [
      { name: 'กองเรือพันธมิตร', nation: 'alliance', team: 1, difficulty: 'easy' },
      { name: 'หน่วยจู่โจม G.T.I', nation: 'gti', team: 1, difficulty: 'normal' },
    ],
    objectives: [
      {
        id: 'm3_turret',
        labelTh: 'สร้างป้อมป้องกัน 1 แห่ง',
        primary: false,
        condition: { kind: 'build_building', building: 'turret', target: 1 },
      },
      {
        id: 'm3_kills',
        labelTh: 'ทำลายหน่วยศัตรู 6 หน่วย',
        primary: false,
        condition: { kind: 'destroy_units', target: 6 },
      },
      {
        id: 'm3_win',
        labelTh: 'โค่นกองทัพศัตรูทั้ง 2 ฝ่าย',
        primary: true,
        condition: { kind: 'defeat_all_enemies' },
      },
    ],
    transmissions: [
      {
        id: 'm3_t1',
        speaker: 'volkov',
        textTh: 'พายุหิมะกำลังแรงขึ้นและศัตรูบุกมาจากสองด้าน ตั้งป้อมป้องกันทางคอขวดเดี๋ยวนี้ อย่าปล่อยให้ฐานเสบียงแตก!',
        trigger: { kind: 'tick', minTick: 10 },
      },
      {
        id: 'm3_t2',
        speaker: 'novak',
        textTh: 'สัญญาณแทรกจากภาคเหนือ: ป้อมเทสลาออนไลน์แล้ว แรงดันไฟฟ้าเสถียร พร้อมรับการปะทะระลอกแรก',
        trigger: { kind: 'has_building', building: 'turret' },
      },
      {
        id: 'm3_t3',
        speaker: 'volkov',
        textTh: 'แนวรบฝ่ายหนึ่งแตกแล้ว! บดขยี้ฐานที่เหลือให้สิ้นซาก อย่าให้เหลือโอกาสถอยทัพ',
        trigger: { kind: 'enemy_defeated', count: 1 },
      },
    ],
    victoryDebriefTh: 'แนวรบเหล็กรอดพ้นจากการปิดล้อมอย่างหวุดหวิด ข่าวการสู้รบดึงดูดกองกำลังลึกลับ HAAVK ให้ก้าวเข้าสู่สมรภูมิอย่างเปิดเผย',
    defeatDebriefTh: 'ท่าเรือเสบียงอ่าวน้ำแข็งถูกยึดครอง แนวรบเหล็กสูญเสียฐานหลักทางเหนือ',
  },
  {
    id: 'm4_emerald_ring',
    order: 4,
    titleTh: 'เงาในวงแหวนมรกต',
    chapterTh: 'บทที่ 4',
    locationTh: 'หุบเขาป่าสนยุโรปกลาง · วงแหวนมรกต',
    mapId: 'emerald_ring',
    backdropPath: '/src/assets/images/remnants_rts_showcase_1798403257673.jpg',
    playerNation: 'haavk',
    startingCredits: 8500,
    difficulty: 'normal',
    briefingSpeaker: 'novak',
    briefingTextTh:
      'สงครามยืดเยื้อเกินควบคุมแล้ว HAAVK ทำข้อตกลงลับกับกองกำลังแนวรบเหล็กที่หลงเหลือ เพื่อหยุดยั้งฝ่ายพันธมิตรและ Dominion ในหุบเขาวงแหวนมรกต จงพัฒนาศูนย์เทคโนโลยีและกวาดล้างฝ่ายตรงข้ามให้สิ้น',
    intelNoteTh: 'ภารกิจนี้คุณมีพันธมิตร AI 1 ฝ่ายช่วยบุก ควรรีบปลดล็อกศูนย์เทคโนโลยีเพื่อผลิตรถถังโฮเวอร์สเปกเตอร์',
    forces: [
      { name: 'กองหนุนแนวรบเหล็ก (พันธมิตร)', nation: 'iron', team: 0, difficulty: 'normal', isAlly: true },
      { name: 'กองพลพันธมิตร', nation: 'alliance', team: 1, difficulty: 'normal' },
      { name: 'กองพล Dominion', nation: 'dominion', team: 1, difficulty: 'normal' },
    ],
    objectives: [
      {
        id: 'm4_tech',
        labelTh: 'สร้างศูนย์เทคโนโลยี 1 แห่ง',
        primary: false,
        condition: { kind: 'build_building', building: 'tech', target: 1 },
      },
      {
        id: 'm4_special',
        labelTh: 'ผลิตยูนิตพิเศษ Specter 1 คัน',
        primary: false,
        condition: { kind: 'train_unit', unit: 'special', target: 1 },
      },
      {
        id: 'm4_win',
        labelTh: 'ทำลายฐานศัตรูทั้งหมดร่วมกับพันธมิตร',
        primary: true,
        condition: { kind: 'defeat_all_enemies' },
      },
    ],
    transmissions: [
      {
        id: 'm4_t1',
        speaker: 'novak',
        textTh: 'ฉันตัดสินใจส่งพิกัดให้ HAAVK แล้ว สงครามนี้ต้องจบลงก่อนหุบเขาสุดท้ายจะพังพินาศ ร่วมมือกับกองหนุนแนวรบเหล็กเพื่อยึดหุบเขา',
        trigger: { kind: 'tick', minTick: 10 },
      },
      {
        id: 'm4_t2',
        speaker: 'crane',
        textTh: 'โนวัค... เธอรู้ตัวไหมว่ากำลังร่วมมือกับใคร? หากพวกเธอไม่ถอย เราจะปะทะกันจนถึงที่สุด!',
        trigger: { kind: 'has_building', building: 'tech' },
      },
      {
        id: 'm4_t3',
        speaker: 'novak',
        textTh: 'รถถังโฮเวอร์สเปกเตอร์พร้อมรบแล้ว ใช้ลำแสง EMP ตัดระบบศัตรูแล้วเปิดทางให้ทัพพันธมิตรบุกเข้าไป',
        trigger: { kind: 'has_unit', unit: 'special' },
      },
    ],
    victoryDebriefTh: 'วงแหวนมรกตสงบลงอีกครั้ง พร้อมเอกสารพิกัดแนวรบสุดท้ายเหนือช่องแคบหินอัคนี ที่ซึ่งทั้ง 5 ชาติกำลังมุ่งหน้าไป',
    defeatDebriefTh: 'ปฏิบัติการร่วมล้มเหลว กองทัพ HAAVK และพันธมิตรต้องถอนกำลังออกจากหุบเขา',
  },
  {
    id: 'm5_obsidian_strait',
    order: 5,
    titleTh: 'สมรภูมิช่องแคบหินอัคนี',
    chapterTh: 'บทที่ 5 · บทสรุป',
    locationTh: 'หุบเขาอุตสาหกรรม · ช่องแคบหินอัคนี',
    mapId: 'obsidian_strait',
    backdropPath: '/src/assets/images/remnants_rts_showcase_1798403257673.jpg',
    playerNation: 'alliance',
    allowNationChoice: true,
    startingCredits: 10000,
    difficulty: 'hard',
    briefingSpeaker: 'crane',
    briefingTextTh:
      'นี่คือจุดตัดสินสุดท้าย เศษซากกองทัพจากทุกแนวรบมารวมตัวกันเหนือช่องแคบหินอัคนีเพื่อแย่งชิงแหล่งแร่สุดท้ายของโลก เลือกธงชาติที่คุณเชื่อมั่น ผลิตอาวุธประจำชาติ แล้วโค่นกองกำลังศัตรูทั้ง 3 ฝ่ายเพื่อยุติสงครามตลอดกาล',
    intelNoteTh: 'ศัตรูรวมกำลัง 3 ฝ่าย ใช้เงินเริ่มต้น $10,000 เพื่อเร่งตั้งฐานคู่ ป้องกัน และส่งยูนิตพิเศษประจำชาติเข้าปิดเกม',
    forces: [
      { name: 'แนวร่วมตะวันออก (Iron Front)', nation: 'iron', team: 1, difficulty: 'normal' },
      { name: 'กองพล Dominion', nation: 'dominion', team: 1, difficulty: 'normal' },
      { name: 'กองกำลัง HAAVK', nation: 'haavk', team: 1, difficulty: 'hard' },
    ],
    objectives: [
      {
        id: 'm5_special',
        labelTh: 'ผลิตยูนิตพิเศษประจำชาติ 1 คัน',
        primary: false,
        condition: { kind: 'train_unit', unit: 'special', target: 1 },
      },
      {
        id: 'm5_kills',
        labelTh: 'ทำลายหน่วยศัตรู 10 หน่วย',
        primary: false,
        condition: { kind: 'destroy_units', target: 10 },
      },
      {
        id: 'm5_win',
        labelTh: 'ยุติสงคราม — กำจัดศัตรูทั้ง 3 ฝ่าย',
        primary: true,
        condition: { kind: 'defeat_all_enemies' },
      },
    ],
    transmissions: [
      {
        id: 'm5_t1',
        speaker: 'crane',
        textTh: 'ทุกสายตาจับจ้องมาที่ช่องแคบนี้ ไม่มีคำสั่งถอยอีกต่อไปแล้ว จงนำกองทัพของคุณสู่ชัยชนะและปิดฉากยุคแห่งเถ้าถ่าน!',
        trigger: { kind: 'tick', minTick: 10 },
      },
      {
        id: 'm5_t2',
        speaker: 'novak',
        textTh: 'ยูนิตพิเศษประจำชาติลงสนามแล้ว! คลื่นสัญญาณฝ่ายตรงข้ามกำลังสั่นคลอน ใช้จังหวะนี้ทะลวงศูนย์บัญชาการพวกมัน',
        trigger: { kind: 'has_unit', unit: 'special' },
      },
      {
        id: 'm5_t3',
        speaker: 'volkov',
        textTh: 'ฝีมือไม่เบาเลยผู้บัญชาการ... แต่แนวรบสุดท้ายไม่มีทางยอมแพ้เงียบๆ เด็ดขาด!',
        trigger: { kind: 'enemy_defeated', count: 1 },
      },
    ],
    victoryDebriefTh: 'เสียงปืนใหญ่เหนือช่องแคบหินอัคนีเงียบลงเป็นครั้งแรกในรอบทศวรรษ แหล่งแร่สุดท้ายถูกควบคุมโดยกองทัพของคุณ และยุโรปกำลังเริ่มฟื้นตัวขึ้นใหม่จากเถ้าถ่าน',
    defeatDebriefTh: 'สมรภูมิสุดท้ายพังทลาย สงครามแย่งชิงแร่ยังคงลุกลามไปทั่วแผ่นดินต่อไป',
  },
];

export function getMissionById(id: string): CampaignMission | undefined {
  return CAMPAIGN_MISSIONS.find((m) => m.id === id);
}

export function getNextMission(currentId: string): CampaignMission | null {
  const idx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === currentId);
  if (idx === -1 || idx + 1 >= CAMPAIGN_MISSIONS.length) return null;
  return CAMPAIGN_MISSIONS[idx + 1];
}

export function createDefaultProgress(): CampaignProgress {
  return {
    completedIds: [],
    bestTimeSec: {},
    lastPlayedId: null,
  };
}

export function isMissionUnlocked(missionId: string, progress: CampaignProgress): boolean {
  const idx = CAMPAIGN_MISSIONS.findIndex((m) => m.id === missionId);
  if (idx <= 0) return idx === 0;
  const prev = CAMPAIGN_MISSIONS[idx - 1];
  return progress.completedIds.includes(prev.id);
}

export function markMissionResult(
  progress: CampaignProgress,
  missionId: string,
  victory: boolean,
  durationSec: number
): CampaignProgress {
  const completedSet = new Set(progress.completedIds);
  const nextBest = { ...progress.bestTimeSec };
  if (victory) {
    completedSet.add(missionId);
    const prevBest = nextBest[missionId];
    if (prevBest === undefined || durationSec < prevBest) {
      nextBest[missionId] = Math.max(1, Math.round(durationSec));
    }
  }
  return {
    completedIds: Array.from(completedSet),
    bestTimeSec: nextBest,
    lastPlayedId: missionId,
  };
}

export function loadCampaignProgress(): CampaignProgress {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultProgress();
    const raw = window.localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    return {
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds.filter((x) => typeof x === 'string') : [],
      bestTimeSec: parsed.bestTimeSec && typeof parsed.bestTimeSec === 'object' ? parsed.bestTimeSec : {},
      lastPlayedId: typeof parsed.lastPlayedId === 'string' ? parsed.lastPlayedId : null,
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveCampaignProgress(progress: CampaignProgress): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function evaluateMissionObjectives(
  mission: CampaignMission,
  stats: MissionLiveStats
): EvaluatedObjective[] {
  return mission.objectives.map((obj) => {
    const c = obj.condition;
    if (c.kind === 'build_building') {
      const cur = stats.buildingCounts[c.building] ?? 0;
      return {
        id: obj.id,
        labelTh: obj.labelTh,
        primary: obj.primary,
        done: cur >= c.target,
        progressText: `${Math.min(cur, c.target)}/${c.target}`,
      };
    }
    if (c.kind === 'train_unit') {
      const cur = stats.unitCounts[c.unit] ?? 0;
      return {
        id: obj.id,
        labelTh: obj.labelTh,
        primary: obj.primary,
        done: cur >= c.target,
        progressText: `${Math.min(cur, c.target)}/${c.target}`,
      };
    }
    if (c.kind === 'harvest_ore') {
      const cur = Math.round(stats.oreHarvested);
      return {
        id: obj.id,
        labelTh: obj.labelTh,
        primary: obj.primary,
        done: cur >= c.target,
        progressText: `$${Math.min(cur, c.target)}/$${c.target}`,
      };
    }
    if (c.kind === 'destroy_units') {
      const cur = stats.unitsDestroyed;
      return {
        id: obj.id,
        labelTh: obj.labelTh,
        primary: obj.primary,
        done: cur >= c.target,
        progressText: `${Math.min(cur, c.target)}/${c.target}`,
      };
    }
    return {
      id: obj.id,
      labelTh: obj.labelTh,
      primary: obj.primary,
      done: stats.allEnemiesDefeated,
      progressText: stats.allEnemiesDefeated ? 'สำเร็จ' : 'กำลังรบ',
    };
  });
}

export function getTriggeredTransmission(
  mission: CampaignMission,
  stats: MissionLiveStats,
  firedIds: Set<string>
): RadioTransmission | null {
  for (const t of mission.transmissions) {
    if (firedIds.has(t.id)) continue;
    const tr = t.trigger;
    let hit = false;
    if (tr.kind === 'tick') hit = stats.tick >= tr.minTick;
    else if (tr.kind === 'has_building') hit = (stats.buildingCounts[tr.building] ?? 0) >= 1;
    else if (tr.kind === 'has_unit') hit = (stats.unitCounts[tr.unit] ?? 0) >= 1;
    else if (tr.kind === 'ore_harvested') hit = stats.oreHarvested >= tr.amount;
    else if (tr.kind === 'units_destroyed') hit = stats.unitsDestroyed >= tr.count;
    else if (tr.kind === 'enemy_defeated') hit = stats.enemiesDefeated >= tr.count;
    if (hit) return t;
  }
  return null;
}
