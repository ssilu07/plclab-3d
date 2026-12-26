export type Locale = 'en' | 'hi';

export interface Translations {
  run: string;
  stop: string;
  stepOnce: string;
  stepOnceTitle: string;
  scenesAndMissions: string;
  faultLab: string;
  exportCode: string;
  ladderTab: string;
  ladderTabShort: string;
  scopeTab: string;
  watchTab: string;
  watchTabShort: string;
  addRung: string;
  bypassed: string;
  bypassRung: string;
  enableRung: string;
  duplicateRung: string;
  moveUp: string;
  moveDown: string;
  deleteRung: string;
  crossRef: string;
  crossRefTitle: string;
  noRefs: string;
  read: string;
  write: string;
  jumpToRung: string;
  coilWarnings: string;
  faultLabTitle: string;
  randomFault: string;
  clearAll: string;
  reveal: string;
  mysteryInjected: string;
  hiddenFaultNote: string;
  inspectFirst: string;
  starRules: (maxRungs?: number) => string;
  hint: string;
  exit: string;
  passed: string;
  wifiBridge: string;
  usbSerial: string;
  tourStep1Title: string;
  tourStep1Body: string;
  tourStep2Title: string;
  tourStep2Body: string;
  tourStep3Title: string;
  tourStep3Body: string;
  skip: string;
  next: string;
  gotIt: string;
  exportDiagramTab: string;
  printPdf: string;
  downloadPng: string;
  faultTitles: Record<string, string>;
  faultTips: Record<string, string>;
}

const en: Translations = {
  run: 'RUN',
  stop: 'STOP',
  stepOnce: '1-STEP',
  stepOnceTitle: 'Execute 1 deterministic PLC scan cycle while paused',
  scenesAndMissions: 'Scenes & Missions',
  faultLab: 'Fault Lab',
  exportCode: 'Export Code',
  ladderTab: 'Ladder Editor',
  ladderTabShort: 'Ladder',
  scopeTab: 'Timing Scope',
  watchTab: 'I/O Watch Table',
  watchTabShort: 'I/O Watch',
  addRung: 'Add Rung',
  bypassed: 'BYPASSED',
  bypassRung: 'Bypass (mute) rung',
  enableRung: 'Enable rung',
  duplicateRung: 'Duplicate rung',
  moveUp: 'Move rung up',
  moveDown: 'Move rung down',
  deleteRung: 'Delete rung',
  crossRef: 'Cross-Ref',
  crossRefTitle: 'Tag Cross-Reference',
  noRefs: 'No references found for this tag.',
  read: 'READ',
  write: 'WRITE',
  jumpToRung: 'Jump',
  coilWarnings: 'Coil Warning',
  faultLabTitle: 'Industrial Fault Injection & Troubleshooting Lab',
  randomFault: 'Random Fault',
  clearAll: 'Clear All',
  reveal: 'Reveal',
  mysteryInjected: 'Hidden fault injected. Find it from the 3D view, Timing Scope & I/O Watch!',
  hiddenFaultNote: 'A hidden fault is active. Compare the 3D view with the live I/O signals to find it.',
  inspectFirst: 'Press RUN and inspect the live signals for a few seconds first.',
  starRules: (maxRungs) =>
    maxRungs === undefined
      ? '3★ = no hint; each wrong diagnosis costs a star'
      : `3★ = no hint and at most ${maxRungs} active rungs`,
  hint: 'Hint',
  exit: 'Exit',
  passed: 'PASSED',
  wifiBridge: 'ESP32 Wi-Fi',
  usbSerial: 'USB Serial',
  tourStep1Title: '1. Switch PLC to RUN Mode',
  tourStep1Body: 'Tap the green RUN button in the top HMI bar to start the deterministic 40Hz (25ms) PLC scan cycle, or use 1-STEP to debug scan by scan.',
  tourStep2Title: '2. Trigger Start (I0.0) or 3D Controls',
  tourStep2Body: 'Press I0.0 in the HMI I/O Console or tap the green 3D button right on the factory pedestal to latch the machine.',
  tourStep3Title: '3. Watch Live Green Flow & Timing Scope',
  tourStep3Body: 'Observe live energized green power rails, switch to Timing Scope for real-time waveforms, or test faults in Fault Lab!',
  skip: 'Skip',
  next: 'Next →',
  gotIt: 'Got It!',
  exportDiagramTab: 'Diagram (Print / PNG)',
  printPdf: 'Print / Save PDF',
  downloadPng: 'Download PNG',
  faultTitles: {
    I0_2_OPEN: 'IR Sensor I0.2 Wire Break',
    I0_2_SHORT: 'IR Sensor I0.2 Shorted / Dirty Lens',
    I0_1_WELDED: 'Stop / E-Stop I0.1 Contact Welded',
    Q0_2_JAM: 'Pneumatic Pusher Q0.2 Mechanical Jam',
    Q0_0_CAVITATION: 'Tank Inlet Pump Q0.0 Cavitation',
    I0_4_MISALIGN: 'Sensor I0.4 Optical/Inductive Misaligned',
  },
  faultTips: {
    I0_2_OPEN: 'Observe the physical 3D object crossing the beam while I0.2 stays dark. Use Force Debug (F:1) to verify downstream logic.',
    I0_2_SHORT: 'Check I/O Watch Table & Timing Scope: I0.2 remains high continuously, blocking edge counters or false-triggering timers.',
    I0_1_WELDED: 'Inspect Rung 1 live green power flow: NC(I0.1) never passes power. Override with F:0 in Force Debug to confirm.',
    Q0_2_JAM: 'PLC coil Q0.2 energizes green, proving the fault is mechanical/pneumatic on the factory floor!',
    Q0_0_CAVITATION: 'Compare pump command (Q0.0 / QW0) against slow IW0 Tank Level rise rate in the Timing Scope.',
    I0_4_MISALIGN: 'Watch I0.4 trace in Timing Scope as crates or obstacles pass; I0.4 stays unresponsive.',
  },
};

const hi: Translations = {
  run: 'चलाएँ',
  stop: 'रोकें',
  stepOnce: '1-स्टेप',
  stepOnceTitle: 'पॉज़ रखते हुए ठीक 1 PLC स्कैन चक्र चलाएँ',
  scenesAndMissions: 'दृश्य व मिशन',
  faultLab: 'फ़ॉल्ट लैब',
  exportCode: 'कोड एक्सपोर्ट',
  ladderTab: 'लैडर एडिटर',
  ladderTabShort: 'लैडर',
  scopeTab: 'टाइमिंग स्कोप',
  watchTab: 'I/O वॉच टेबल',
  watchTabShort: 'I/O वॉच',
  addRung: 'रंग जोड़ें',
  bypassed: 'बायपास्ड',
  bypassRung: 'रंग को बायपास (म्यूट) करें',
  enableRung: 'रंग को सक्रिय करें',
  duplicateRung: 'रंग की कॉपी बनाएँ',
  moveUp: 'ऊपर ले जाएँ',
  moveDown: 'नीचे ले जाएँ',
  deleteRung: 'रंग हटाएँ',
  crossRef: 'क्रॉस-रेफ़',
  crossRefTitle: 'टैग क्रॉस-रेफ़रेंस',
  noRefs: 'इस टैग के लिए कोई संदर्भ नहीं मिला।',
  read: 'रीड',
  write: 'राइट',
  jumpToRung: 'जाएँ',
  coilWarnings: 'कॉइल चेतावनी',
  faultLabTitle: 'औद्योगिक फ़ॉल्ट इंजेक्शन व ट्रबलशूटिंग लैब',
  randomFault: 'रैंडम फ़ॉल्ट',
  clearAll: 'सभी हटाएँ',
  reveal: 'जवाब दिखाएँ',
  mysteryInjected: 'छिपा हुआ फ़ॉल्ट डाला गया। 3D व्यू, टाइमिंग स्कोप और I/O वॉच से उसे खोजें!',
  hiddenFaultNote: 'एक छिपा हुआ फ़ॉल्ट सक्रिय है। उसे खोजने के लिए 3D व्यू की तुलना लाइव I/O सिग्नल से करें।',
  inspectFirst: 'पहले RUN दबाएँ और कुछ सेकंड लाइव सिग्नल जाँचें।',
  starRules: (maxRungs) =>
    maxRungs === undefined
      ? '3★ = बिना संकेत; हर गलत पहचान पर एक स्टार कम'
      : `3★ = बिना संकेत और अधिकतम ${maxRungs} सक्रिय रंग`,
  hint: 'संकेत',
  exit: 'बाहर निकलें',
  passed: 'सफल',
  wifiBridge: 'ESP32 वाई-फ़ाई',
  usbSerial: 'USB सीरियल',
  tourStep1Title: '1. PLC को RUN मोड में बदलें',
  tourStep1Body: '40Hz (25ms) PLC स्कैन चक्र शुरू करने के लिए RUN दबाएँ, या हर स्कैन को एक-एक करके देखने के लिए 1-स्टेप उपयोग करें।',
  tourStep2Title: '2. Start (I0.0) या 3D बटन दबाएँ',
  tourStep2Body: 'मशीन को लैच करने के लिए नीचे HMI कंसोल में I0.0 या 3D फ़ैक्टरी पेडेस्टल पर हरा बटन दबाएँ।',
  tourStep3Title: '3. हरा पावर फ़्लो और टाइमिंग स्कोप देखें',
  tourStep3Body: 'लाइव हरी पावर रेल देखें, टाइमिंग स्कोप में वेवफ़ॉर्म जाँचें, या फ़ॉल्ट लैब में खराबी की पहचान करें।',
  skip: 'छोड़ें',
  next: 'आगे →',
  gotIt: 'समझ गया!',
  exportDiagramTab: 'डायग्राम (प्रिंट / PNG)',
  printPdf: 'प्रिंट / PDF सेव करें',
  downloadPng: 'PNG डाउनलोड करें',
  faultTitles: {
    I0_2_OPEN: 'IR सेंसर I0.2 वायर ब्रेक (खुला सर्किट)',
    I0_2_SHORT: 'IR सेंसर I0.2 शॉर्ट / गंदा लेंस',
    I0_1_WELDED: 'Stop / E-Stop I0.1 कॉन्टैक्ट वेल्डेड',
    Q0_2_JAM: 'न्यूमेटिक पुशर Q0.2 यांत्रिक जाम',
    Q0_0_CAVITATION: 'टैंक पंप Q0.0 कैविटेशन',
    I0_4_MISALIGN: 'सेंसर I0.4 ऑप्टिकल/इंडक्टिव मिसअलाइन',
  },
  faultTips: {
    I0_2_OPEN: '3D ऑब्जेक्ट बीम से गुज़रता दिखता है पर I0.2 बंद रहता है। Force Debug (F:1) से आगे की लॉजिक जाँचें।',
    I0_2_SHORT: 'I/O वॉच टेबल व टाइमिंग स्कोप में देखें: I0.2 लगातार ON रहता है, जिससे काउंटर/टाइमर प्रभावित होते हैं।',
    I0_1_WELDED: 'रंग 1 का लाइव हरा पावर फ़्लो देखें: NC(I0.1) से करंट नहीं गुज़रता। F:0 से पुष्टि करें।',
    Q0_2_JAM: 'PLC कॉइल Q0.2 हरी है — यानी लॉजिक सही है और खराबी फ़्लोर पर यांत्रिक/न्यूमेटिक है!',
    Q0_0_CAVITATION: 'टाइमिंग स्कोप में पंप कमांड (Q0.0 / QW0) की तुलना धीमे IW0 टैंक स्तर से करें।',
    I0_4_MISALIGN: 'जब क्रेट या बाधा गुज़रे तो टाइमिंग स्कोप में I0.4 देखें; वह निष्क्रिय रहता है।',
  },
};

export const TRANSLATIONS: Record<Locale, Translations> = { en, hi };

export const LOCALE_STORAGE_KEY = 'plclab3d_locale';

export function loadSavedLocale(): Locale {
  try {
    const val = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (val === 'hi' || val === 'en') return val;
  } catch {
    // ignore
  }
  return 'en';
}
