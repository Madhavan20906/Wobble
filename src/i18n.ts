// English, Tamil and Hindi text for verdicts and the main measuring screen.
// Tamil and Hindi were drafted for Wobble; have a native speaker check them
// before showing them to users (see README).

import { loadScriptFont } from './fonts';

export type Lang = 'en' | 'ta' | 'hi';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'ta', label: 'தமிழ்' },
  { id: 'hi', label: 'हिन्दी' },
];

type Dict = Record<string, string>;

const en: Dict = {
  'v.healthy.title': 'Healthy',
  'v.healthy.body': 'Running normally. Nothing has changed much since the baseline.',
  'v.imbalance.title': 'Heavier on one side (imbalance)',
  'v.imbalance.body':
    'The once-per-turn vibration rose {d1} dB. A blade or the rotor is heavier on one side: clean it, check for a bent blade or a lost balance weight.',
  'v.misalignment.title': 'Shaft or mount misaligned',
  'v.misalignment.body': 'The twice-per-turn vibration rose {d2} dB. Check the coupling, belt, pulley or mounting.',
  'v.looseness.title': 'Something is loose',
  'v.looseness.body': 'Many harmonics rose together. Tighten the base, guard and mounting screws.',
  'v.bearing.title': 'Possible bearing wear: get it checked',
  'v.bearing.body': 'High-pitched energy rose {hf} dB and the sound got spikier. Bearings may be wearing; get it checked soon.',
  'v.no-baseline.title': 'Reading saved, no baseline yet',
  'v.no-baseline.body': 'Save a baseline while the machine is healthy. Every later check is compared to it.',
  'v.no-signal.title': 'No clear rotation found',
  'v.no-signal.body': 'Move the phone closer, or lay it flat on the machine body (contact mode).',
  'v.speed-changed.title': 'Different speed from the baseline',
  'v.speed-changed.body': 'The machine is running at a different speed than when the baseline was saved, so the two cannot be compared. Set the same speed, wait a minute for it to settle, and check again.',
  'h.two-x-dominant': '2× is {v} dB above 1×: possible misalignment.',
  'h.many-harmonics': '{v} harmonics stand out: could be looseness.',
  'h.half-orders': 'Half-order peaks present: could be looseness.',
  'h.spiky': 'Spiky high-frequency sound (kurtosis {v}): listen for bearing noise.',
  'ui.check': 'Check ({s} s)',
  'ui.checking': 'Listening… hold still',
  'ui.rpm': 'RPM',
  'ui.saveBaseline': 'Save as healthy baseline',
  'ui.baselineSaved': 'Baseline saved',
  'ui.addLog': 'Add to test log',
  'ui.share': 'Share report',
  'ui.moveCloser': 'Too quiet: move closer',
  'ui.signalOk': 'Signal OK',
  'ui.twoSensors': 'Confirmed by 2 sensors',
  'ui.near': 'Near',
  'ui.contact': 'On the machine',
  'ui.machine': 'Machine',
  'ui.vsBaseline': 'vs baseline',
  'ui.stop': 'Stop',
  'ui.ready': 'Ready. Pick the machine, then check.',
  'ui.listening': 'Listening',
  'ui.analysing': 'Analysing…',
  'ui.inputLevel': 'Input',
  'ui.clearSignal': 'Clear signal',
  'ui.weakSignal': 'Weak signal: hold closer and check again',
  'ui.vsBaselineOf': 'baseline of {d}',
  'ui.noBaselineYet': 'no baseline yet',
  'ui.numbers': 'Numbers behind the verdict',
  'ui.checked': 'Checked',
  'ui.against': 'Compared with',
};

const ta: Dict = {
  'v.healthy.title': 'நல்ல நிலை',
  'v.healthy.body': 'இயந்திரம் சீராக ஓடுகிறது. அடிப்படை அளவீட்டிலிருந்து பெரிய மாற்றம் இல்லை.',
  'v.imbalance.title': 'ஒரு பக்கம் கனம் அதிகம் (சமநிலையின்மை)',
  'v.imbalance.body':
    'ஒவ்வொரு சுற்றுக்கும் ஒருமுறை வரும் அதிர்வு {d1} dB உயர்ந்துள்ளது. இறக்கை அல்லது சுழலி ஒரு பக்கம் கனமாக உள்ளது: சுத்தம் செய்யவும், வளைந்த இறக்கையைச் சரிபார்க்கவும்.',
  'v.misalignment.title': 'தண்டு அல்லது பொருத்தம் நேராக இல்லை',
  'v.misalignment.body': 'ஒரு சுற்றுக்கு இருமுறை வரும் அதிர்வு {d2} dB உயர்ந்துள்ளது. இணைப்பு, பெல்ட், புல்லி அல்லது பொருத்தத்தைச் சரிபார்க்கவும்.',
  'v.looseness.title': 'ஏதோ தளர்வாக உள்ளது',
  'v.looseness.body': 'பல ஹார்மோனிக்குகள் ஒன்றாக உயர்ந்துள்ளன. அடிப்பகுதி, கவசம், பொருத்தும் திருகுகளை இறுக்கவும்.',
  'v.bearing.title': 'பேரிங் தேய்மானம் இருக்கலாம்: பரிசோதிக்கவும்',
  'v.bearing.body': 'உயர் அதிர்வெண் ஒலி {hf} dB அதிகரித்து, ஒலி கூர்மையாகியுள்ளது. விரைவில் பேரிங்கைப் பரிசோதிக்கவும்.',
  'v.no-baseline.title': 'அளவீடு சேமிக்கப்பட்டது, அடிப்படை இல்லை',
  'v.no-baseline.body': 'இயந்திரம் நன்றாக இருக்கும்போது அடிப்படையாகச் சேமிக்கவும். அடுத்த சோதனைகள் அதனுடன் ஒப்பிடப்படும்.',
  'v.no-signal.title': 'சுழற்சி தெளிவாகக் கேட்கவில்லை',
  'v.no-signal.body': 'போனை அருகில் கொண்டு வாருங்கள், அல்லது இயந்திரத்தின் மேல் தட்டையாக வையுங்கள்.',
  'v.speed-changed.title': 'அடிப்படையை விட வேறு வேகம்',
  'v.speed-changed.body': 'அடிப்படை சேமித்தபோது இருந்த வேகத்தில் இயந்திரம் இப்போது ஓடவில்லை, எனவே ஒப்பிட முடியாது. அதே வேகத்தை வைத்து, ஒரு நிமிடம் காத்திருந்து, மீண்டும் சோதிக்கவும்.',
  'h.two-x-dominant': '2× அதிர்வு 1×-ஐ விட {v} dB அதிகம்: பொருத்தம் நேராக இல்லாமல் இருக்கலாம்.',
  'h.many-harmonics': '{v} ஹார்மோனிக்குகள் தெரிகின்றன: ஏதோ தளர்வாக இருக்கலாம்.',
  'h.half-orders': 'அரை-வரிசை அதிர்வுகள் உள்ளன: ஏதோ தளர்வாக இருக்கலாம்.',
  'h.spiky': 'கூர்மையான உயர் அதிர்வெண் ஒலி (kurtosis {v}): பேரிங் சத்தத்தைக் கவனிக்கவும்.',
  'ui.check': 'சோதி ({s} வி)',
  'ui.checking': 'கேட்கிறது… அசையாமல் வையுங்கள்',
  'ui.rpm': 'RPM',
  'ui.saveBaseline': 'நல்ல நிலை அடிப்படையாகச் சேமி',
  'ui.baselineSaved': 'அடிப்படை சேமிக்கப்பட்டது',
  'ui.addLog': 'சோதனைப் பதிவில் சேர்',
  'ui.share': 'அறிக்கையைப் பகிர்',
  'ui.moveCloser': 'சத்தம் குறைவு: அருகில் கொண்டு வாருங்கள்',
  'ui.signalOk': 'சிக்னல் சரி',
  'ui.twoSensors': '2 சென்சார்கள் உறுதிப்படுத்தின',
  'ui.near': 'அருகில்',
  'ui.contact': 'இயந்திரத்தின் மேல்' /* NEW: review */,
  'ui.machine': 'இயந்திரம்',
  'ui.vsBaseline': 'அடிப்படையுடன் ஒப்பீடு',
  // NEW (Dec 2026 redesign): needs native-speaker review
  'ui.stop': 'நிறுத்து',
  'ui.ready': 'தயார். இயந்திரத்தைத் தேர்ந்தெடுத்து சோதிக்கவும்.',
  'ui.listening': 'கேட்கிறது',
  'ui.analysing': 'பகுப்பாய்வு…',
  'ui.inputLevel': 'ஒலி அளவு',
  'ui.clearSignal': 'தெளிவான சிக்னல்',
  'ui.weakSignal': 'சிக்னல் பலவீனம்: அருகில் வைத்து மீண்டும் சோதிக்கவும்',
  'ui.vsBaselineOf': '{d} அடிப்படை',
  'ui.noBaselineYet': 'இன்னும் அடிப்படை இல்லை',
  'ui.numbers': 'முடிவின் பின்னால் உள்ள எண்கள்',
  'ui.checked': 'சோதித்தது',
  'ui.against': 'ஒப்பிட்டது',
};

const hi: Dict = {
  'v.healthy.title': 'ठीक है',
  'v.healthy.body': 'मशीन सामान्य चल रही है। बेसलाइन से कोई बड़ा बदलाव नहीं।',
  'v.imbalance.title': 'एक तरफ़ ज़्यादा भारी (असंतुलन)',
  'v.imbalance.body':
    'हर चक्कर में एक बार आने वाला कंपन {d1} dB बढ़ा है। ब्लेड या रोटर एक तरफ़ भारी है: साफ़ करें, मुड़ा हुआ ब्लेड या गिरा हुआ बैलेंस वज़न जाँचें।',
  'v.misalignment.title': 'शाफ़्ट या माउंट सीध में नहीं',
  'v.misalignment.body': 'हर चक्कर में दो बार आने वाला कंपन {d2} dB बढ़ा है। कपलिंग, बेल्ट, पुली या माउंटिंग जाँचें।',
  'v.looseness.title': 'कुछ ढीला है',
  'v.looseness.body': 'कई हार्मोनिक्स एक साथ बढ़े हैं। बेस, गार्ड और माउंटिंग के पेंच कसें।',
  'v.bearing.title': 'बेयरिंग घिसी हो सकती है: जाँच करवाएँ',
  'v.bearing.body': 'ऊँची आवाज़ वाली ऊर्जा {hf} dB बढ़ी है और आवाज़ में झटके बढ़े हैं। जल्द ही बेयरिंग की जाँच करवाएँ।',
  'v.no-baseline.title': 'रीडिंग सेव हुई, अभी बेसलाइन नहीं',
  'v.no-baseline.body': 'मशीन ठीक हो तब बेसलाइन सेव करें। आगे की हर जाँच उससे तुलना करेगी।',
  'v.no-signal.title': 'घूमने की साफ़ आवाज़ नहीं मिली',
  'v.no-signal.body': 'फ़ोन पास लाएँ, या मशीन पर सीधा रखें (कॉन्टैक्ट मोड)।',
  'v.speed-changed.title': 'बेसलाइन से अलग रफ़्तार',
  'v.speed-changed.body': 'मशीन अब उस रफ़्तार पर नहीं चल रही जिस पर बेसलाइन सेव हुई थी, इसलिए तुलना नहीं हो सकती। वही रफ़्तार रखें, एक मिनट रुकें, और फिर जाँचें।',
  'h.two-x-dominant': '2× कंपन 1× से {v} dB ज़्यादा है: अलाइनमेंट गड़बड़ हो सकता है।',
  'h.many-harmonics': '{v} हार्मोनिक्स दिख रहे हैं: कुछ ढीला हो सकता है।',
  'h.half-orders': 'आधे-ऑर्डर वाली चोटियाँ हैं: कुछ ढीला हो सकता है।',
  'h.spiky': 'तेज़ झटकेदार ऊँची आवाज़ (kurtosis {v}): बेयरिंग की आवाज़ सुनें।',
  'ui.check': 'जाँचें ({s} से.)',
  'ui.checking': 'सुन रहा है… स्थिर रखें',
  'ui.rpm': 'RPM',
  'ui.saveBaseline': 'ठीक हालत की बेसलाइन सेव करें',
  'ui.baselineSaved': 'बेसलाइन सेव हुई',
  'ui.addLog': 'टेस्ट लॉग में जोड़ें',
  'ui.share': 'रिपोर्ट शेयर करें',
  'ui.moveCloser': 'आवाज़ कम है: पास लाएँ',
  'ui.signalOk': 'सिग्नल ठीक',
  'ui.twoSensors': '2 सेंसर ने पुष्टि की',
  'ui.near': 'पास',
  'ui.contact': 'मशीन पर' /* NEW: review */,
  'ui.machine': 'मशीन',
  'ui.vsBaseline': 'बेसलाइन से तुलना',
  // NEW (Dec 2026 redesign): needs native-speaker review
  'ui.stop': 'रोकें',
  'ui.ready': 'तैयार। मशीन चुनें, फिर जाँचें।',
  'ui.listening': 'सुन रहा है',
  'ui.analysing': 'विश्लेषण हो रहा है…',
  'ui.inputLevel': 'आवाज़',
  'ui.clearSignal': 'साफ़ सिग्नल',
  'ui.weakSignal': 'सिग्नल कमज़ोर: पास लाकर फिर जाँचें',
  'ui.vsBaselineOf': '{d} की बेसलाइन',
  'ui.noBaselineYet': 'अभी बेसलाइन नहीं',
  'ui.numbers': 'नतीजे के पीछे के आंकड़े',
  'ui.checked': 'जाँचा',
  'ui.against': 'तुलना',
};

const DICTS: Record<Lang, Dict> = { en, ta, hi };

let current: Lang = 'en';
export function setLang(l: Lang) {
  current = l;
  loadScriptFont(l);
  document.documentElement.lang = l;
}
export function getLang(): Lang {
  return current;
}

export function t(key: string, vars: Record<string, string | number> = {}, lang: Lang = current): string {
  const s = DICTS[lang][key] ?? en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}
