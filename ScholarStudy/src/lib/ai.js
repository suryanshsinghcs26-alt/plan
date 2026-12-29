import { getAppConfig, store } from './storage.js';
import { todayISO } from './utils.js';

const BUILTIN_QUOTES = [
  { text: 'Small daily bricks build unshakeable semesters.', emoji: '🧱' },
  { text: 'Show up for twenty focused minutes; momentum will handle the rest.', emoji: '🔥' },
  { text: 'Clarity comes from solving one hard problem cleanly, not rushing ten.', emoji: '💡' },
  { text: 'Protect your morning focus like a rare quiet library.', emoji: '📖' },
  { text: 'Every class attended today is freedom saved for exam week.', emoji: '🌿' },
  { text: 'Consistency beats cramming in every timeline.', emoji: '⏳' },
  { text: 'Write code you can explain aloud without looking at your notes.', emoji: '⌨️' },
  { text: 'Progress is quiet while it happens and obvious when you zoom out.', emoji: '📈' },
  { text: 'Finish the smallest pending task first to unlock the rest of your day.', emoji: '✅' },
  { text: 'Curiosity turns tough syllabi into solvable puzzles.', emoji: '🧩' },
];

const GITA_SHLOKS = [
  {
    shlok: 'Karmanye vadhikaraste ma phaleshu kadachana, ma karma-phala-hetur bhur ma te sango ’stv akarmani.',
    text: 'Apne kaam aur padhai par poora focus rakho, result ki chinta chhod do — bina ruke apna best effort dena hi asli jeet hai.',
    reference: 'Bhagavad Gita · Adhyay 2, Shlok 47 (Sankhya Yoga)',
    emoji: '🪷',
  },
  {
    shlok: 'Yogasthah kuru karmani sangam tyaktva dhananjaya, siddhy-asiddhyoh samo bhutva samatvam yoga uchyate.',
    text: 'Jeet ya haar ki tension chhod kar, balanced mind ke saath apna kaam karo — yahi calmness asli Yog hai.',
    reference: 'Bhagavad Gita · Adhyay 2, Shlok 48 (Sankhya Yoga)',
    emoji: '🧘',
  },
  {
    shlok: 'Yogah karmasu kaushalam.',
    text: 'Apne kaam ko pure dhyaan, skill aur dedication ke saath karna hi asli excellence aur Yog hai.',
    reference: 'Bhagavad Gita · Adhyay 2, Shlok 50 (Sankhya Yoga)',
    emoji: '✨',
  },
  {
    shlok: 'Matra-sparshas tu kaunteya shitoshna-sukha-duhkha-dah, agamapayino ’nityas tans titikshasva bharata.',
    text: 'Mushkil aur aasaan waqt mausam ki tarah aate-jaate rehte hain — himmat rakho aur apni consistency mat todo.',
    reference: 'Bhagavad Gita · Adhyay 2, Shlok 14 (Sankhya Yoga)',
    emoji: '🌤️',
  },
  {
    shlok: 'Niyatam kuru karma tvam karma jyayo hy akarmanah.',
    text: 'Kuch na karne se behtar hai apna roz ka duty aur study sincerely karna — action hamesha inaction se bada hota hai.',
    reference: 'Bhagavad Gita · Adhyay 3, Shlok 8 (Karma Yoga)',
    emoji: '🔥',
  },
  {
    shlok: 'Tasmad asaktah satatam karyam karma samachara.',
    text: 'Distractions se door reh kar lagatar apna zaroori kaam karte raho; regular mehnat hi tumhe aage le jayegi.',
    reference: 'Bhagavad Gita · Adhyay 3, Shlok 19 (Karma Yoga)',
    emoji: '🏹',
  },
  {
    shlok: 'Na hi jnanena sadrisham pavitram iha vidyate.',
    text: 'Is duniya mein sache gyaan (knowledge) se zyada pavitra aur powerful kuch bhi nahi hai — seekhna kabhi band mat karo.',
    reference: 'Bhagavad Gita · Adhyay 4, Shlok 38 (Jnana Karma Sanyasa Yoga)',
    emoji: '📖',
  },
  {
    shlok: 'Shraddhavan labhate jnanam tat-parah samyatendriyah.',
    text: 'Jo student bharose, deep focus aur self-control ke saath seekhta hai, usse asli knowledge aur peace zaroor milti hai.',
    reference: 'Bhagavad Gita · Adhyay 4, Shlok 39 (Jnana Karma Sanyasa Yoga)',
    emoji: '💡',
  },
  {
    shlok: 'Uddhared atmanatmanam natmanam avasadayet, atmaiva hy atmano bandhur atmaiva ripur atmanah.',
    text: 'Khud ko khud hi upar uthao, kabhi khud ko kam mat samjho — tumhara mind hi tumhara sabse bada dost ya dushman ban sakta hai.',
    reference: 'Bhagavad Gita · Adhyay 6, Shlok 5 (Dhyana Yoga)',
    emoji: '⛰️',
  },
  {
    shlok: 'Yato yato nishcharati manash chanchalam asthiram, tatas tato niyamyaitad atmany eva vasham nayet.',
    text: 'Jab bhi chanchal mind padhai se bhatke, har baar pyaar aur patience se use wapas apne goal par le aao.',
    reference: 'Bhagavad Gita · Adhyay 6, Shlok 26 (Dhyana Yoga)',
    emoji: '🧭',
  },
  {
    shlok: 'Asamshayam mahabaho mano durnigraham chalam, abhyasena tu kaunteya vairagyena cha grihyate.',
    text: 'Mind ko control karna mushkil zaroor hai, par rozana practice (abhyas) aur detachment se use poori tarah master kiya ja sakta hai.',
    reference: 'Bhagavad Gita · Adhyay 6, Shlok 35 (Dhyana Yoga)',
    emoji: '🌊',
  },
  {
    shlok: 'Yatra yogeshvarah krishno yatra partho dhanur-dharah, tatra shrir vijayo bhutir dhruva nitir matir mama.',
    text: 'Jahan sahi wisdom (Krishna) aur focused hard work (Arjuna) ek saath hote hain, wahan jeet aur success pakki hoti hai.',
    reference: 'Bhagavad Gita · Adhyay 18, Shlok 78 (Moksha Sanyasa Yoga)',
    emoji: '🏆',
  },
];

export function getFallbackQuoteForDate(dateStr, offset = 0) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  return BUILTIN_QUOTES[(hash + offset) % BUILTIN_QUOTES.length];
}

export async function getOrGenerateDailyQuote(forceRefresh = false) {
  const today = todayISO();
  const cached = store.data.daily_quotes.find((q) => q.date === today);
  if (cached && !forceRefresh) return cached;

  const cfg = getAppConfig();
  const apiKey = (cfg.geminiApiKey || '').trim();
  const model = (cfg.geminiModel || 'gemini-2.5-flash').trim();

  if (apiKey) {
    try {
      const promptText = forceRefresh
        ? 'Give one authentic Bhagavad Gita shlok (Romanized Sanskrit) with its crisp Hinglish meaning for a student (under 28 words), exact Bhagavad Gita location (e.g. "Bhagavad Gita · Adhyay 2, Shlok 47 (Sankhya Yoga)"), and one matching emoji. Return strict JSON: {"shlok":"...","text":"...","reference":"...","emoji":"..."}'
        : 'Write one crisp, fresh, inspiring English one-liner motivation quote for a university/coding student (under 18 words, no quotation marks) plus one matching single emoji. Return strict JSON: {"text":"...","emoji":"..."}';

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.9,
            },
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(raw);
        if (parsed?.text) {
          const entry = {
            date: today,
            shlok: parsed.shlok ? String(parsed.shlok).trim() : '',
            text: String(parsed.text).trim().replace(/^["']|["']$/g, ''),
            reference: parsed.reference ? String(parsed.reference).trim() : '',
            emoji: String(parsed.emoji || '🪷').trim().slice(0, 4),
            source: 'gemini',
          };
          store.update((d) => {
            d.daily_quotes = d.daily_quotes.filter((q) => q.date !== today);
            d.daily_quotes.push(entry);
          });
          return entry;
        }
      }
    } catch {
      // Fall back cleanly below
    }
  }

  if (forceRefresh) {
    const currentIdx = GITA_SHLOKS.findIndex((g) => g.reference === cached?.reference);
    const nextIdx =
      currentIdx >= 0
        ? (currentIdx + 1) % GITA_SHLOKS.length
        : Math.floor(Math.random() * GITA_SHLOKS.length);
    const gita = GITA_SHLOKS[nextIdx];
    const entry = {
      date: today,
      shlok: gita.shlok,
      text: gita.text,
      reference: gita.reference,
      emoji: gita.emoji,
      source: 'gita',
    };
    store.update((d) => {
      d.daily_quotes = d.daily_quotes.filter((q) => q.date !== today);
      d.daily_quotes.push(entry);
    });
    return entry;
  }

  const pick = getFallbackQuoteForDate(today, 0);
  const entry = { date: today, shlok: '', text: pick.text, reference: '', emoji: pick.emoji, source: 'builtin' };
  store.update((d) => {
    d.daily_quotes = d.daily_quotes.filter((q) => q.date !== today);
    d.daily_quotes.push(entry);
  });
  return entry;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;

export function validateTimetableFile(file) {
  if (!file) throw new Error('Please choose an image file.');
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Only JPEG, PNG, or WEBP timetable photos are supported.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image is larger than 6 MB. Please upload a smaller or cropped photo.');
  }
}

export function normalizeScannedSubjects(rawResult) {
  const rawSubjects = Array.isArray(rawResult?.subjects) ? rawResult.subjects : [];
  const byLowerName = new Map();

  for (const item of rawSubjects.slice(0, 20)) {
    const name = String(item?.name || '').trim().slice(0, 60);
    if (!name) continue;
    const key = name.toLowerCase();
    const emoji = String(item?.emoji || '📚').trim().slice(0, 4) || '📚';
    const slots = [];
    for (const s of Array.isArray(item?.slots) ? item.slots : []) {
      const wd = Math.round(Number(s?.weekday));
      const pd = Math.round(Number(s?.period));
      if (wd >= 0 && wd <= 6 && pd >= 1 && pd <= 8) {
        slots.push({ weekday: wd, period: pd });
      }
    }
    if (byLowerName.has(key)) {
      byLowerName.get(key).slots.push(...slots);
    } else {
      byLowerName.set(key, { name, emoji, target_percentage: 90, slots });
    }
  }

  const normalized = Array.from(byLowerName.values()).map((sub) => {
    const seen = new Set();
    const dedupedSlots = [];
    for (const s of sub.slots) {
      const k = `${s.weekday}:${s.period}`;
      if (!seen.has(k)) {
        seen.add(k);
        dedupedSlots.push(s);
      }
    }
    return { ...sub, slots: dedupedSlots };
  });

  if (!normalized.length) {
    return {
      subjects: [],
      reason: rawResult?.reason || 'Could not detect a clear timetable grid. Please try a sharper photo.',
    };
  }
  return { subjects: normalized };
}

export async function scanTimetableImage(dataUrl, mimeType) {
  const cfg = getAppConfig();
  const apiKey = (cfg.geminiApiKey || '').trim();
  const model = (cfg.geminiModel || 'gemini-2.5-flash').trim();

  if (!apiKey) {
    throw new Error(
      'NO_API_KEY: Add your Gemini API key in Settings to scan photos with AI, or try "Load Sample Scan Preview".'
    );
  }

  const base64Data = dataUrl.split(',')[1];
  if (!base64Data) throw new Error('Invalid image encoding.');

  const promptText = [
    'Read this printed or handwritten weekly college/school timetable image.',
    'Extract each distinct subject and its weekly class slots.',
    'Conventions: weekday is 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday.',
    'period is integer 1 to 8 from earliest slot of the day to latest.',
    'Suggest one fitting emoji per subject.',
    'Omit anything unreadable. If this is not a timetable or is too blurry, return {"subjects":[],"reason":"Please upload a clearer photo of your timetable."}.',
  ].join(' ');

  const callGateway = async () => {
    return fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: promptText },
                { inlineData: { mimeType, data: base64Data } },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                subjects: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      name: { type: 'STRING' },
                      emoji: { type: 'STRING' },
                      slots: {
                        type: 'ARRAY',
                        items: {
                          type: 'OBJECT',
                          properties: {
                            weekday: { type: 'INTEGER' },
                            period: { type: 'INTEGER' },
                          },
                          required: ['weekday', 'period'],
                        },
                      },
                    },
                    required: ['name', 'emoji', 'slots'],
                  },
                },
                reason: { type: 'STRING' },
              },
              required: ['subjects'],
            },
          },
        }),
      }
    );
  };

  let res = await callGateway();
  if (res.status === 429 || res.status >= 500) {
    // Bounded single retry
    await new Promise((r) => setTimeout(r, 900));
    res = await callGateway();
  }

  if (res.status === 402 || res.status === 403) {
    throw new Error('AI API key rejected or billing/quota exhausted (402/403). Check your Gemini key in Settings.');
  }
  if (!res.ok) {
    throw new Error(`AI service error (${res.status}). Please try again shortly.`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return normalizeScannedSubjects(JSON.parse(text));
}

export function getSampleScanPreview() {
  return normalizeScannedSubjects({
    subjects: [
      {
        name: 'Computer Networks',
        emoji: '🌐',
        slots: [
          { weekday: 1, period: 4 },
          { weekday: 3, period: 4 },
          { weekday: 5, period: 4 },
        ],
      },
      {
        name: 'Compiler Design',
        emoji: '🧩',
        slots: [
          { weekday: 2, period: 3 },
          { weekday: 4, period: 4 },
        ],
      },
      {
        name: 'Machine Learning',
        emoji: '🤖',
        slots: [
          { weekday: 1, period: 5 },
          { weekday: 4, period: 5 },
        ],
      },
    ],
  });
}
