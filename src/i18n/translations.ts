export type Locale = 'en' | 'hi';

/** A sentence in every supported language. */
export type Msg = Record<Locale, string>;
export const msg = (en: string, hi: string): Msg => ({ en, hi });

/** Content (mission, demo, scene) with its texts swapped to the chosen language. */
export function localized<T extends { hi: object }>(item: T, locale: Locale): T {
  return locale === 'hi' ? { ...item, ...item.hi } : item;
}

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
  showDetails: string;
  hideDetails: string;
  passed: string;
  wifiBridge: string;
  usbSerial: string;
  exportDiagramTab: string;
  printPdf: string;
  downloadPng: string;
  mission: string;
  custom: string;
  status: string;
  diagnoseFault: string;
  diagnosticChallenge: string;
  activeCount: (n: number) => string;
  dialogTitle: string;
  projectBackup: string;
  exportJson: string;
  importJson: string;
  importInvalid: string;
  importFailed: string;
  scenesHeading: (n: number) => string;
  demosHeading: (n: number) => string;
  missionsHeading: (n: number) => string;
  resetAll: string;
  copyLink: string;
  mute: string;
  unmute: string;
  quickTour: string;
  usbDisconnect: string;
  wifiDisconnect: string;
  toastScan: (scan: number, ms: number) => string;
  toastWsOn: (url: string) => string;
  toastWsOff: string;
  promptWsUrl: string;
  toastDiagnosisRight: string;
  toastDiagnosisWrong: (fault: string) => string;
  toastSerialUnsupported: string;
  toastSerialOn: string;
  toastSerialOff: string;
  toastSerialFailed: string;
  toastLinkCopied: string;
  toastLinkInBar: string;
  toastImported: (scene: string) => string;
  faultTitles: Record<string, string>;
  faultTips: Record<string, string>;
  faultSymptoms: Record<string, string>;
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
  showDetails: 'Show mission details',
  hideDetails: 'Hide mission details',
  passed: 'PASSED',
  wifiBridge: 'ESP32 Wi-Fi',
  usbSerial: 'USB Serial',
  exportDiagramTab: 'Diagram (Print / PNG)',
  printPdf: 'Print / Save PDF',
  downloadPng: 'Download PNG',
  mission: 'Mission',
  custom: 'Custom',
  status: 'Status',
  diagnoseFault: 'Diagnose Fault:',
  diagnosticChallenge: 'Diagnostic Challenge:',
  activeCount: (n) => `${n} Active`,
  dialogTitle: '3D Factory Scenes, Demos & Challenge Missions',
  projectBackup: 'Project Backup (.plclab.json)',
  exportJson: 'Export JSON',
  importJson: 'Import JSON',
  importInvalid: 'Invalid .plclab.json file format.',
  importFailed: 'Failed to read project file.',
  scenesHeading: (n) => `${n} Interactive 3D Factory Environments`,
  demosHeading: (n) => `${n} Pre-Built Industrial Demos`,
  missionsHeading: (n) => `Challenge Mode (${n} Engineer Missions)`,
  resetAll: 'Reset PLC & 3D Scene',
  copyLink: 'Copy Shareable URL',
  mute: 'Mute Industrial Audio',
  unmute: 'Unmute Industrial Audio',
  quickTour: 'Hands-on Tutorial',
  usbDisconnect: 'Disconnect USB Serial',
  wifiDisconnect: 'Disconnect ESP32 Wi-Fi',
  toastScan: (scan, ms) => `Executed scan #${scan} (+${ms}ms)`,
  toastWsOn: (url) => `Connected to ESP32 Wi-Fi (${url})`,
  toastWsOff: 'ESP32 Wi-Fi WebSocket disconnected',
  promptWsUrl: 'Enter ESP32 WebSocket URL (e.g. ws://192.168.4.1:81):',
  toastDiagnosisRight: 'Correct diagnosis! Fault cleared.',
  toastDiagnosisWrong: (fault) => `Not "${fault}". Inspect the Timing Scope & 3D behavior again!`,
  toastSerialUnsupported: 'Web Serial requires Chrome, Edge, or Android OTG',
  toastSerialOn: 'Arduino USB Serial linked at 115200 baud',
  toastSerialOff: 'Arduino USB Serial disconnected',
  toastSerialFailed: 'USB Serial connection cancelled or failed',
  toastLinkCopied: 'Shareable project URL copied to clipboard!',
  toastLinkInBar: 'Project URL updated in address bar',
  toastImported: (scene) => `Imported project (${scene})`,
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
  faultSymptoms: {
    I0_2_OPEN: 'Input I0.2 stays permanently FALSE (0V) even when triggered in 3D.',
    I0_2_SHORT: 'Input I0.2 is stuck permanently TRUE (+24V) regardless of target presence.',
    I0_1_WELDED: 'I0.1 remains stuck TRUE, continuously breaking NC(I0.1) stop interlocks.',
    Q0_2_JAM: 'PLC coil Q0.2 energizes green, but 3D piston stalls & vibrates with air leak.',
    Q0_0_CAVITATION: 'Pump Q0.0 runs and impeller stutters, delivering only 15% flow efficiency.',
    I0_4_MISALIGN: 'I0.4 fails to read metal crates (Conveyor) or triggers intermittent photo-eye fault (Gate).',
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
  addRung: 'Rung जोड़ें',
  bypassed: 'बायपास्ड',
  bypassRung: 'Rung को बायपास (म्यूट) करें',
  enableRung: 'Rung को सक्रिय करें',
  duplicateRung: 'Rung की कॉपी बनाएँ',
  moveUp: 'ऊपर ले जाएँ',
  moveDown: 'नीचे ले जाएँ',
  deleteRung: 'Rung हटाएँ',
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
      : `3★ = बिना संकेत और अधिकतम ${maxRungs} सक्रिय Rung`,
  hint: 'संकेत',
  exit: 'बाहर निकलें',
  showDetails: 'मिशन का विवरण दिखाएँ',
  hideDetails: 'मिशन का विवरण छिपाएँ',
  passed: 'सफल',
  wifiBridge: 'ESP32 वाई-फ़ाई',
  usbSerial: 'USB सीरियल',
  exportDiagramTab: 'डायग्राम (प्रिंट / PNG)',
  printPdf: 'प्रिंट / PDF सेव करें',
  downloadPng: 'PNG डाउनलोड करें',
  mission: 'मिशन',
  custom: 'अपना प्रोग्राम',
  status: 'स्थिति',
  diagnoseFault: 'फ़ॉल्ट पहचानें:',
  diagnosticChallenge: 'पहचान की चुनौती:',
  activeCount: (n) => `${n} सक्रिय`,
  dialogTitle: '3D फ़ैक्टरी दृश्य, डेमो और चुनौती मिशन',
  projectBackup: 'प्रोजेक्ट बैकअप (.plclab.json)',
  exportJson: 'JSON सेव करें',
  importJson: 'JSON खोलें',
  importInvalid: 'यह सही .plclab.json फ़ाइल नहीं है।',
  importFailed: 'प्रोजेक्ट फ़ाइल पढ़ी नहीं जा सकी।',
  scenesHeading: (n) => `${n} इंटरैक्टिव 3D फ़ैक्टरी दृश्य`,
  demosHeading: (n) => `${n} तैयार इंडस्ट्रियल डेमो`,
  missionsHeading: (n) => `चुनौती मोड (${n} इंजीनियर मिशन)`,
  resetAll: 'PLC और 3D दृश्य रीसेट करें',
  copyLink: 'शेयर करने का लिंक कॉपी करें',
  mute: 'आवाज़ बंद करें',
  unmute: 'आवाज़ चालू करें',
  quickTour: 'खुद करके सीखें',
  usbDisconnect: 'USB सीरियल हटाएँ',
  wifiDisconnect: 'ESP32 वाई-फ़ाई हटाएँ',
  toastScan: (scan, ms) => `स्कैन #${scan} चला (+${ms}ms)`,
  toastWsOn: (url) => `ESP32 वाई-फ़ाई से जुड़ गया (${url})`,
  toastWsOff: 'ESP32 वाई-फ़ाई का कनेक्शन हटाया गया',
  promptWsUrl: 'ESP32 का WebSocket URL लिखें (जैसे ws://192.168.4.1:81):',
  toastDiagnosisRight: 'सही पहचान! फ़ॉल्ट ठीक हो गया।',
  toastDiagnosisWrong: (fault) => `"${fault}" नहीं है। टाइमिंग स्कोप और 3D मशीन फिर से देखें!`,
  toastSerialUnsupported: 'USB सीरियल के लिए Chrome, Edge या Android OTG चाहिए',
  toastSerialOn: 'Arduino USB सीरियल 115200 baud पर जुड़ गया',
  toastSerialOff: 'Arduino USB सीरियल का कनेक्शन हट गया',
  toastSerialFailed: 'USB सीरियल कनेक्शन रद्द हुआ या नहीं जुड़ा',
  toastLinkCopied: 'प्रोजेक्ट का लिंक कॉपी हो गया!',
  toastLinkInBar: 'प्रोजेक्ट का लिंक एड्रेस बार में है',
  toastImported: (scene) => `प्रोजेक्ट खुल गया (${scene})`,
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
    I0_1_WELDED: 'Rung 1 का लाइव हरा पावर फ़्लो देखें: NC(I0.1) से करंट नहीं गुज़रता। F:0 से पुष्टि करें।',
    Q0_2_JAM: 'PLC कॉइल Q0.2 हरी है — यानी लॉजिक सही है और खराबी फ़्लोर पर यांत्रिक/न्यूमेटिक है!',
    Q0_0_CAVITATION: 'टाइमिंग स्कोप में पंप कमांड (Q0.0 / QW0) की तुलना धीमे IW0 टैंक स्तर से करें।',
    I0_4_MISALIGN: 'जब क्रेट या बाधा गुज़रे तो टाइमिंग स्कोप में I0.4 देखें; वह निष्क्रिय रहता है।',
  },
  faultSymptoms: {
    I0_2_OPEN: '3D में सेंसर के सामने चीज़ आने पर भी I0.2 हमेशा FALSE (0V) रहता है।',
    I0_2_SHORT: 'सामने कुछ न हो तब भी I0.2 हमेशा TRUE (+24V) रहता है।',
    I0_1_WELDED: 'I0.1 हमेशा TRUE रहता है, इसलिए NC(I0.1) वाला Stop इंटरलॉक खुला ही रहता है।',
    Q0_2_JAM: 'PLC कॉइल Q0.2 हरी होती है, पर 3D पिस्टन अटककर काँपता है और हवा निकलती है।',
    Q0_0_CAVITATION: 'पंप Q0.0 चलता है पर इम्पेलर अटकता है और सिर्फ़ 15% पानी आता है।',
    I0_4_MISALIGN: 'I0.4 धातु के क्रेट (कन्वेयर) या रुकावट (गेट) को नहीं पहचानता।',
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
