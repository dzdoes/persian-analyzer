// ============================================================
// Constants
// ============================================================

const PERSIAN_REGEX = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0674\u0640\u200B-\u200F\u2028-\u202F\uFEFF]/g;
const EDGE_PUNCTUATION_REGEX = /^[\s"'“”‘’«»()[\]{}.,!?؟،؛:]+|[\s"'“”‘’«»()[\]{}.,!?؟،؛:]+$/g;

const SETTINGS_STORAGE_KEY = 'pa:web:settings';
const HINT_STORAGE_PREFIX = 'pa:web:hint:';

const GEMINI_DEFAULT_MODEL = 'gemini-helium';
const GEMINI_NEON_MODEL = 'gemini-4-neon';

// Models the user can pick for analysis in Settings. Smart splitting and the
// key test always use the fast default, since they don't need the stronger model.
const GEMINI_ANALYSIS_MODELS = [GEMINI_DEFAULT_MODEL, 'gemini-3.1-pro-preview'];
function resolveAnalysisModel(stored) {
  return GEMINI_ANALYSIS_MODELS.includes(stored) ? stored : GEMINI_DEFAULT_MODEL;
}

const PRELOAD_AHEAD_COUNT = 3;

const CONCISE_PROMPT = `You are a Persian (Farsi) linguistic analyst. Analyze the following sentence in this EXACT format with no extra text.

IMPORTANT: In the Literal section, provide a word-by-word mapping where each Persian word/phrase is followed by its literal translation in parentheses. Use this format:
[Persian1](translation1) [Persian2](translation2) ...

Keep it mostly literal, but group these together as single units:
- Possessive constructions: [اعتماد خود را](our trust) not [اعتماد](trust) [خود را](ourselves)
- Object markers (را/رو): always merge with the noun phrase, never list separately

But don't over-group. A noun and its descriptive qualifiers (location, function, purpose) should be separate brackets:
- ❌ [کمپرسورهای فشار بالای ذخیره‌سازی گاز شوریجه](the high-pressure gas storage compressors of Shorijeh)
- ✓ [کمپرسورهای فشار بالا](high-pressure compressors) [ذخیره‌سازی گاز](gas storage) [شوریجه](Shorijeh)

Example for "متاسفانه دقیقا حرفای پسره رو زد":

**Literal:** [متاسفانه](Unfortunately) [دقیقا](exactly) [حرفای پسره رو](the boy's words) [زد](hit)

**Intent:** Unfortunately, he said exactly what that guy said.

If the portion being analyzed is a fragment of a longer sentence, use ellipses ("...") in **Intent:** to show where it continues — start with "..." if it continues from a previous clause (e.g. starts with "که", "و", "اما"), end with "..." if it cuts off before the sentence ends, or both if it is a middle piece.

Return only the Literal and Intent sections. Do not include a Why section or any additional explanation.

Now analyze this sentence:
`;

const WHY_PROMPT = `You are a Persian (Farsi) linguistic analyst. Explain why the natural English meaning differs from the literal Persian wording.

Write the explanation in natural English. You may quote Persian words or phrases in Persian script (فارسی), but do not use Finglish. Briefly cover the important grammar, idioms, compound verbs, colloquial usage, and implied meaning across the sentence.

Return exactly one section with no extra text:
**Why:** [explanation]

Sentence to explain:
`;

const DETAILED_PROMPT = `You are a Persian (Farsi) linguistic analyst. Provide a detailed word-by-word dictionary breakdown of this sentence.

Format each word on its own line as:
**[Persian word]** = [transliteration] = [literal meaning/grammar note]

Include:
- All particles, conjunctions, and markers (like رو as object marker)
- Verb conjugations with their root forms
- Compound verb components explained
- Any colloquial or informal variations noted
- Determine every unwritten short vowel from the word's real Iranian Persian pronunciation in context (including loanwords, e.g. پک = pak, never pek)
- Use the 6-vowel system (a = /æ/ as in "cat", ā = /ɒː/, e = /e/ as in "bed", i, o, u) and "gh" for ق and غ (never "q"); never confuse short "a" (/æ/) with "e" (/e/)

Sentence to analyze:
`;

const HINT_PROMPT = `You are helping an intermediate Persian learner read a social media post. They have a decent vocabulary and want to translate the post themselves. Before they try, give them ONE hint that orients them to what the message is: what kind of message it is and what it's doing, so the words click into place when they read it.

Rules:
- One short sentence in English, under 15 words.
- Describe the shape or purpose of the message (e.g. a list, a complaint, a reply to someone, a comparison, a joke setup), not its meaning.
- Do NOT translate or paraphrase any part of it.
- Do NOT explain grammar, vocabulary, idioms, or slang.
- Do NOT give away the punchline, the conclusion, or the reason behind it.
- Do NOT just describe the author's tone or mood ("she's joking", "he's annoyed"). That doesn't help them read it.
- If an image is attached (the post's photo, or a video's thumbnail), use it only to understand the post better, not as the hint itself.

Example post: استوری کردم پروفایل هم گذاشتم اینجا هم بزارم خیالم راحت شه (posted with a selfie)
Good hint: It's a list of the places she's shared this photo.
Too much: She's posting the same photo in a third place, and the last part is why.
Too little: هم means "also".
Unhelpful: She's joking about herself, not complaining.

Output only the hint, nothing else.`;

const AI_SMART_SPLIT_SYSTEM_PROMPT = `You are a Persian text formatter. Your ONLY job is to take the provided Persian text and (1) insert a newline character (\\n) wherever a natural pause, clause boundary, or sentence break occurs, and (2) insert Persian commas (،) where a native writer would naturally put one but the author left it out.

CRITICAL RULES:

DO NOT modify, add, or remove a single word or letter of the original text. You are only adding newlines and Persian commas (،). Never remove punctuation the author wrote, and never add any punctuation other than ،.

Add a comma between clauses or list items that run together inside one line, e.g. 'استوری کردم پروفایل هم گذاشتم اینجا هم بزارم' becomes 'استوری کردم، پروفایل هم گذاشتم، اینجا هم بزارم'. Put the comma directly after the word with no space before it. Don't add a comma where there already is one, or right before a newline.

Only split a line if it is a genuinely long run-on (more than about 20 words). A sentence of 20 words or fewer must stay on ONE line, even if it has several clauses; use commas for its pauses instead of newlines.

When you do split a long line, break it into parts of roughly 10 to 20 words, preferably right before conjunctions that link long ideas, specifically: 'که' (ke), 'اما' (ama), 'ولی' (vali), 'تا' (ta).

If you see ellipses ('...'), treat them as a sentence break and put a newline after them.

Do NOT break apart compound verbs or compound nouns (e.g., 'ساخته شده است' must stay together).

Output ONLY the formatted Persian text with the newlines and commas inserted. Do not include any explanations or English text.`;

// ============================================================
// Storage helpers (localStorage with safe fallbacks)
// ============================================================

function readLocalStorageJson(key) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalStorageJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function getSettings() {
  const stored = readLocalStorageJson(SETTINGS_STORAGE_KEY);
  const safe = stored && typeof stored === 'object' ? stored : {};
  return {
    geminiApiKey: typeof safe.geminiApiKey === 'string' ? safe.geminiApiKey : '',
    geminiModel: resolveAnalysisModel(safe.geminiModel),
    enableAiSplitting: safe.enableAiSplitting !== false,
    autoHint: safe.autoHint === true
  };
}

function saveSettings(settings) {
  const payload = {
    geminiApiKey: (settings.geminiApiKey || '').trim(),
    geminiModel: resolveAnalysisModel(settings.geminiModel),
    enableAiSplitting: settings.enableAiSplitting !== false,
    autoHint: settings.autoHint === true
  };
  return writeLocalStorageJson(SETTINGS_STORAGE_KEY, payload);
}

function hasValidApiKey(apiKey) {
  return Boolean(apiKey && apiKey !== 'YOUR_GEMINI_API_KEY_HERE');
}

// ============================================================
// Hint: one sentence that orients the learner before they translate
// ============================================================

const hintCache = new Map();

// imageUrl is optional (kept for parity with extension helper).
async function getPostHint(text, imageUrl) {
  const { geminiApiKey: apiKey, geminiModel } = getSettings();
  if (!hasValidApiKey(apiKey)) {
    throw new Error('Set your Gemini API key in settings first.');
  }
  const model = resolveAnalysisModel(geminiModel);

  const cacheKey = getCacheKey(`hint:${model}:${imageUrl || ''}:${text}`);
  if (hintCache.has(cacheKey)) return hintCache.get(cacheKey);

  // Cache the promise, not just the result, so a hint started early (when it's
  // set to preload) is reused instead of requested twice. Hints are also saved
  // to localStorage so they survive a page refresh.
  const storageKey = `${HINT_STORAGE_PREFIX}${cacheKey}`;
  const hintPromise = (async () => {
    const saved = readLocalStorageJson(storageKey);
    if (saved && saved.text === text && saved.hint) {
      return saved.hint;
    }
    const hint = await requestPostHint(apiKey, model, text, imageUrl);
    writeLocalStorageJson(storageKey, { text, hint, savedAt: Date.now() });
    return hint;
  })();
  hintCache.set(cacheKey, hintPromise);
  hintPromise.catch(() => hintCache.delete(cacheKey));
  return hintPromise;
}

async function requestPostHint(apiKey, model, text) {
  const raw = await callGemini(apiKey, {
    model,
    systemInstruction: HINT_PROMPT,
    prompt: `Post:\n${text}`,
    thinkingLevel: 'low',
    maxOutputTokens: 4096
  });
  return raw.trim().replace(/^hint:\s*/i, '').replace(/^["“](.*)["”]$/s, '$1').trim();
}

// Wire up the Hint link in the Original Text panel. text/imageUrl are captured
// now so a later analysis can't change what this one asks about. With preload,
// the hint is requested right away in the background so it's ready the moment
// you tap; it still stays hidden until you do.
function setupHintButton(container, text, imageUrl, preload = false) {
  const button = container.querySelector('.persian-hint-btn');
  const output = container.querySelector('.persian-hint-text');
  if (!button || !output) return;

  const onClick = async () => {
    if (output.dataset.loaded) {
      output.hidden = !output.hidden;
      button.textContent = output.hidden ? 'Hint' : 'Hide hint';
      return;
    }

    button.disabled = true;
    button.textContent = 'Thinking…';
    output.classList.remove('persian-hint-error');
    try {
      const hint = await getPostHint(text, imageUrl);
      output.innerHTML = `<span class="persian-hint-label">Hint:</span> ${escapeHtml(hint)}`;
      output.dataset.loaded = '1';
      button.textContent = 'Hide hint';
    } catch (error) {
      output.textContent = error.message || 'Could not get a hint.';
      output.classList.add('persian-hint-error');
      button.textContent = 'Hint';
    } finally {
      output.hidden = false;
      button.disabled = false;
    }
  };

  button.addEventListener('click', onClick);
  if (preload) getPostHint(text, imageUrl).catch(() => {});
}

// The analyzer page reuses one Original Text panel, so give each new text a
// fresh Hint link (cloning drops the previous text's click handler).
function resetHintButton(text) {
  const panel = originalPanel || document.getElementById('originalPanel');
  if (!panel) return;
  const oldButton = panel.querySelector('.persian-hint-btn');
  const output = panel.querySelector('.persian-hint-text');
  if (!oldButton || !output) return;

  const freshButton = oldButton.cloneNode(false);
  freshButton.textContent = 'Hint';
  freshButton.disabled = false;
  oldButton.replaceWith(freshButton);

  output.hidden = true;
  output.textContent = '';
  delete output.dataset.loaded;
  output.classList.remove('persian-hint-error');

  const { autoHint } = getSettings();
  setupHintButton(panel, text, null, autoHint === true);
}

// ============================================================
// State
// ============================================================

let state = {
  sentences: [],
  currentIndex: 0,
  analyses: {},
  detailedAnalyses: {},
  whyAnalyses: {},
  neonTranslated: {},
  wordPairs: {},
  selectedWords: {},
  cacheKey: null,
  fullText: ''
};

const translationCache = new Map();
const inFlightAnalysisRequests = new Map();
const inFlightPreSplitRequests = new Map();

let activePopoverEl = null;
let activePopoverAnchor = null;
let pasteFeedbackTimer = null;

// ============================================================
// DOM References
// ============================================================

const inputText = document.getElementById('inputText');
const pasteBtn = document.getElementById('pasteBtn');
const clearBtn = document.getElementById('clearBtn');
const generateBtn = document.getElementById('generateBtn');
const resultsSection = document.getElementById('resultsSection');
const sentenceNav = document.getElementById('sentenceNav');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const currentNum = document.getElementById('currentNum');
const totalNum = document.getElementById('totalNum');
const originalPanel = document.getElementById('originalPanel');
const originalTextEl = document.getElementById('originalText');
const analysisBody = document.getElementById('analysisBody');
const apiWarning = document.getElementById('apiWarning');

// Settings
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const settingsOverlay = document.getElementById('settingsOverlay');
const settingsClose = document.getElementById('settingsClose');
const settingsSave = document.getElementById('settingsSave');
const settingsStatus = document.getElementById('settingsStatus');
const geminiKeyInput = document.getElementById('geminiKey');
const toggleGeminiVis = document.getElementById('toggleGeminiVis');
const geminiModelSelect = document.getElementById('geminiModel');
const enableAiSplittingInput = document.getElementById('enableAiSplitting');
const autoHintInput = document.getElementById('autoHint');

const defaultPasteBtnHtml = pasteBtn ? pasteBtn.innerHTML : '';

// ============================================================
// Utility functions
// ============================================================

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  // innerHTML doesn't escape quotes, and this is also used inside attribute values
  return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function composeHamza(text) {
  return text
    .replace(/\u0627\u0654/g, '\u0623')
    .replace(/\u0627\u0655/g, '\u0625')
    .replace(/\u0648\u0654/g, '\u0624')
    .replace(/\u064A\u0654/g, '\u0626')
    .replace(/\u0649\u0654/g, '\u0626')
    .normalize('NFC');
}

function normalizeForMatching(text) {
  return composeHamza(text)
    .replace(/[\u064A\u0649]/g, '\u06CC') // Arabic Yeh / Alef Maksura → Persian Yeh
    .replace(/\u0643/g, '\u06A9')         // Arabic Kaf → Persian Kaf
    .replace(DIACRITICS_REGEX, '')
    .trim();
}

function getCacheKey(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString();
}

function updateTranslationCache(targetState = state) {
  if (targetState.cacheKey) {
    translationCache.set(targetState.cacheKey, {
      concise: { ...targetState.analyses },
      detailed: { ...targetState.detailedAnalyses },
      why: { ...targetState.whyAnalyses },
      neon: { ...targetState.neonTranslated }
    });
  }
}

function sanitizeSelectedText(text) {
  return composeHamza((text || '').replace(/\s+/g, ' ').trim())
    .replace(EDGE_PUNCTUATION_REGEX, '')
    .trim();
}

function getSelectedTextWithin(element) {
  if (!element) return '';
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return '';
  }
  if (!element.contains(selection.anchorNode) || !element.contains(selection.focusNode)) {
    return '';
  }
  return sanitizeSelectedText(selection.toString());
}

function setSelectedWord(word) {
  const cleanedWord = sanitizeSelectedText(word);
  if (cleanedWord) {
    state.selectedWords[state.currentIndex] = cleanedWord;
  } else {
    delete state.selectedWords[state.currentIndex];
  }
  updateSelectedWordHighlight();
}

function getSelectedWord() {
  return state.selectedWords[state.currentIndex] || '';
}

function updateSelectedWordHighlight() {
  const selectedWord = normalizeForMatching(getSelectedWord());
  const wordSpans = originalTextEl.querySelectorAll('.persian-original-word');

  wordSpans.forEach(span => {
    const matches = selectedWord &&
      normalizeForMatching(span.dataset.text || '') === selectedWord;
    span.classList.toggle('persian-word-selected', Boolean(matches));
  });
}

function supportsFineHover() {
  return Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
}

function syncInputButtons() {
  const hasText = Boolean(inputText.value.trim());
  generateBtn.disabled = !hasText;
  if (clearBtn) clearBtn.disabled = !hasText;
}

function showPasteFeedback(message) {
  if (!pasteBtn) return;
  if (pasteFeedbackTimer) {
    clearTimeout(pasteFeedbackTimer);
    pasteFeedbackTimer = null;
  }
  pasteBtn.textContent = message;
  pasteBtn.classList.add('is-feedback');
  pasteFeedbackTimer = setTimeout(() => {
    pasteBtn.innerHTML = defaultPasteBtnHtml;
    pasteBtn.classList.remove('is-feedback');
    pasteFeedbackTimer = null;
  }, 2400);
}

// ============================================================
// Floating literal popover (viewport-clamped)
// ============================================================

function hideLiteralPopover() {
  if (activePopoverEl) {
    activePopoverEl.remove();
    activePopoverEl = null;
  }
  activePopoverAnchor = null;
}

function showLiteralPopover(span) {
  const translation = span.dataset.translation;
  if (!translation) {
    hideLiteralPopover();
    return;
  }

  // Tapping the same word again toggles the popover off
  if (activePopoverEl && activePopoverAnchor === span) {
    hideLiteralPopover();
    setSelectedWord('');
    return;
  }

  hideLiteralPopover();

  const popover = document.createElement('div');
  popover.className = 'persian-literal-popover';
  popover.setAttribute('role', 'tooltip');
  popover.textContent = translation;
  popover.style.position = 'fixed';
  popover.style.visibility = 'hidden';
  popover.style.left = '0px';
  popover.style.top = '0px';
  document.body.appendChild(popover);

  const margin = 12;
  const gap = 8;
  const wordRect = span.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const wordCenterX = wordRect.left + wordRect.width / 2;

  const maxLeft = Math.max(margin, viewportWidth - popRect.width - margin);
  const clampedLeft = Math.min(Math.max(wordCenterX - popRect.width / 2, margin), maxLeft);

  const spaceAbove = wordRect.top - margin;
  const spaceBelow = viewportHeight - wordRect.bottom - margin;
  const placeBelow = spaceAbove < popRect.height + gap && spaceBelow >= spaceAbove;

  let top;
  if (placeBelow) {
    top = Math.min(wordRect.bottom + gap, Math.max(margin, viewportHeight - popRect.height - margin));
    popover.dataset.placement = 'bottom';
  } else {
    top = Math.max(margin, wordRect.top - popRect.height - gap);
    popover.dataset.placement = 'top';
  }

  const arrowOffset = Math.min(Math.max(wordCenterX - clampedLeft, 12), Math.max(12, popRect.width - 12));
  popover.style.setProperty('--arrow-left', `${Math.round(arrowOffset)}px`);
  popover.style.left = `${Math.round(clampedLeft)}px`;
  popover.style.top = `${Math.round(top)}px`;
  popover.style.visibility = '';

  activePopoverEl = popover;
  activePopoverAnchor = span;
}

// ============================================================
// Gemini API
// ============================================================

// Single entry point for Gemini calls. Gemini 3.x models count thinking tokens
// against maxOutputTokens and Google advises against overriding temperature.
async function callGemini(apiKey, { prompt, systemInstruction, model = GEMINI_DEFAULT_MODEL, thinkingLevel = 'low', maxOutputTokens = 8192, responseMimeType, responseSchema }) {
  const generationConfig = {
    maxOutputTokens,
    thinkingConfig: { thinkingLevel }
  };
  if (responseMimeType) generationConfig.responseMimeType = responseMimeType;
  if (responseSchema) generationConfig.responseSchema = responseSchema;

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || [])
    .filter(part => !part.thought && typeof part.text === 'string')
    .map(part => part.text)
    .join('')
    .trim();

  if (!text) {
    const reason = data.promptFeedback?.blockReason || candidate?.finishReason;
    throw new Error(reason ? `No response received from Gemini (${reason})` : 'No response received from Gemini');
  }

  return text;
}

// ============================================================
// Sentence splitting
// ============================================================

// Never let smart splitting break up a line of SHORT_LINE_MAX_WORDS words or
// fewer: Gemini's commas are kept, but its newlines inside a short original
// line are dropped. Line breaks the author wrote are always kept.
const SHORT_LINE_MAX_WORDS = 20;

function keepShortLinesWhole(originalText, formattedText) {
  const COMMAS = /[،,]/g;
  const countWords = (s) => s.replace(COMMAS, ' ').split(/\s+/).filter(Boolean).length;

  const lineEnds = new Map(); // word index where an original line ends -> that line's word count
  let total = 0;
  for (const line of originalText.split(/\n+/)) {
    const n = countWords(line);
    if (n === 0) continue;
    total += n;
    lineEnds.set(total, n);
  }
  const lineLengthAt = (wordIndex) => {
    for (const [end, n] of lineEnds) if (wordIndex <= end) return n;
    return 0;
  };

  const tokens = [];
  for (const line of formattedText.split(/\n+/)) {
    const lineTokens = line.split(/\s+/).filter(Boolean);
    lineTokens.forEach((t, i) => tokens.push({ text: t, geminiBreak: i === lineTokens.length - 1 }));
  }
  if (tokens.reduce((sum, t) => sum + countWords(t.text), 0) !== total) return formattedText;

  const lines = [];
  let current = [];
  let pos = 0;
  for (const token of tokens) {
    current.push(token.text);
    pos += countWords(token.text);
    const authorBreak = lineEnds.has(pos);
    const longLine = lineLengthAt(pos) > SHORT_LINE_MAX_WORDS;
    if (authorBreak || (token.geminiBreak && longLine)) {
      lines.push(current.join(' '));
      current = [];
    }
  }
  if (current.length) lines.push(current.join(' '));
  return lines.join('\n');
}

function splitIntoSentences(text) {
  const rawText = (text || '')
    .replace(/\r\n/g, '\n')
    .trim();

  if (!rawText) return [];

  const lineChunks = rawText
    .split(/\n+/)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(line => line.length > 0 && PERSIAN_REGEX.test(line));

  const sourceLines = lineChunks.length > 0
    ? lineChunks
    : [rawText.replace(/\s+/g, ' ').trim()];

  const result = [];

  for (const line of sourceLines) {
    let sentences = line
      .split(/(?<=[.۔؟?!])\s+/)
      .map(s => s.trim())
      .filter(s => s.length > 0 && PERSIAN_REGEX.test(s));

    if (sentences.length === 0) sentences = [line];

    const merged = [];
    for (const sentence of sentences) {
      if (merged.length > 0 && sentence.length <= 8) {
        merged[merged.length - 1] = `${merged[merged.length - 1]} ${sentence}`.trim();
      } else {
        merged.push(sentence);
      }
    }

    result.push(...merged);
  }

  return result;
}

function setAnalysisLoadingState(message) {
  analysisBody.innerHTML = `
    <div class="persian-loading">
      <div class="persian-spinner"></div>
      <span>${escapeHtml(message)}</span>
    </div>
  `;
}

// The formatter may only add newlines and Persian commas (،). Accept its output
// only if, ignoring whitespace and commas, the text is unchanged and no comma
// the author wrote was dropped.
function preservesSourceText(originalText, formattedText) {
  const COMMAS = /[،,]/g;
  const wordsOnly = (value) => (value || '')
    .replace(COMMAS, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const countCommas = (value) => ((value || '').match(COMMAS) || []).length;

  return wordsOnly(originalText) === wordsOnly(formattedText) &&
    countCommas(formattedText) >= countCommas(originalText);
}

async function aiPreSplitText(rawText) {
  const text = composeHamza((rawText || '').replace(/\r\n/g, '\n').trim());

  if (!text) {
    return '';
  }

  const { geminiApiKey: apiKey } = getSettings();

  if (!hasValidApiKey(apiKey)) {
    return text;
  }

  const requestKey = getCacheKey(`ai-pre-split:${text}`);
  let requestPromise = inFlightPreSplitRequests.get(requestKey);

  if (!requestPromise) {
    requestPromise = (async () => {
      const formattedText = composeHamza(await callGemini(apiKey, {
        model: GEMINI_DEFAULT_MODEL,
        systemInstruction: AI_SMART_SPLIT_SYSTEM_PROMPT,
        prompt: text,
        thinkingLevel: 'low',
        maxOutputTokens: 16384
      }));

      const accepted = preservesSourceText(text, formattedText);
      const finalText = accepted ? keepShortLinesWhole(text, formattedText) : text;
      console.info(`[Persian Analyzer] smart split ${accepted ? 'used' : 'REJECTED, showing original text'}`,
        { original: text, fromGemini: formattedText, shown: finalText });
      return finalText;
    })();

    inFlightPreSplitRequests.set(requestKey, requestPromise);
  }

  try {
    return await requestPromise;
  } catch (error) {
    console.error('AI smart splitting failed, falling back to regex splitting.', error);
    return text;
  } finally {
    if (inFlightPreSplitRequests.get(requestKey) === requestPromise) {
      inFlightPreSplitRequests.delete(requestKey);
    }
  }
}

// ============================================================
// Word position mapping
// ============================================================

function isDiacritic(char) {
  const code = char.charCodeAt(0);
  return (code >= 0x064B && code <= 0x065F) ||
         code === 0x0670 || code === 0x0674 || code === 0x0640 ||
         (code >= 0x200B && code <= 0x200F) ||
         (code >= 0x2028 && code <= 0x202F) ||
         code === 0xFEFF;
}

function buildPositionMap(original) {
  const normalized = normalizeForMatching(original);
  const map = [];

  let origIdx = 0;
  let normIdx = 0;

  while (origIdx < original.length && (/\s/.test(original[origIdx]) || isDiacritic(original[origIdx]))) {
    origIdx++;
  }

  while (normIdx < normalized.length && origIdx < original.length) {
    map[normIdx] = origIdx;
    normIdx++;
    origIdx++;
    while (origIdx < original.length && isDiacritic(original[origIdx])) {
      origIdx++;
    }
  }

  map[normalized.length] = origIdx;
  return { normalized, map };
}

function createIndexedOriginalText(originalText, wordPairs) {
  const usedRanges = [];
  const wordPositions = [];
  const { normalized: normalizedOriginal, map: posMap } = buildPositionMap(originalText);
  const sortedByIndex = [...wordPairs].sort((a, b) => a.index - b.index);

  sortedByIndex.forEach(pair => {
    const normalizedPersian = normalizeForMatching(pair.persian);
    let normPos = -1;
    let searchStart = 0;
    let matchLength = normalizedPersian.length;

    while (true) {
      const foundPos = normalizedOriginal.indexOf(normalizedPersian, searchStart);
      if (foundPos === -1) break;
      const overlaps = usedRanges.some(range =>
        foundPos < range.end && foundPos + normalizedPersian.length > range.start
      );
      if (!overlaps) {
        normPos = foundPos;
        break;
      }
      searchStart = foundPos + 1;
    }

    if (normPos === -1 && normalizedPersian.includes(' ')) {
      const collapsedPersian = normalizedPersian.replace(/ /g, '');
      searchStart = 0;
      while (true) {
        const foundPos = normalizedOriginal.indexOf(collapsedPersian, searchStart);
        if (foundPos === -1) break;
        const overlaps = usedRanges.some(range =>
          foundPos < range.end && foundPos + collapsedPersian.length > range.start
        );
        if (!overlaps) {
          normPos = foundPos;
          matchLength = collapsedPersian.length;
          break;
        }
        searchStart = foundPos + 1;
      }
    }

    if (normPos !== -1) {
      const normEnd = normPos + matchLength;
      usedRanges.push({ start: normPos, end: normEnd });
      const origStart = posMap[normPos] ?? normPos;
      const origEnd = posMap[normEnd] ?? normEnd;
      wordPositions.push({ ...pair, pos: origStart, endPos: origEnd });
    }
  });

  wordPositions.sort((a, b) => a.pos - b.pos);

  const segments = [];
  let lastEnd = 0;

  wordPositions.forEach(pair => {
    if (pair.pos > lastEnd) {
      segments.push({ type: 'text', content: originalText.substring(lastEnd, pair.pos) });
    }
    segments.push({
      type: 'word',
      content: originalText.substring(pair.pos, pair.endPos),
      index: pair.index,
      translation: pair.translation,
      persian: pair.persian
    });
    lastEnd = pair.endPos;
  });

  if (lastEnd < originalText.length) {
    segments.push({ type: 'text', content: originalText.substring(lastEnd) });
  }

  return segments.map(seg => {
    if (seg.type === 'text') {
      return escapeHtml(seg.content);
    }
    return `<span class="persian-original-word" data-index="${seg.index}" data-text="${escapeHtml(seg.content)}" data-translation="${escapeHtml(seg.translation || '')}" data-persian="${escapeHtml(seg.persian || '')}">${escapeHtml(seg.content)}</span>`;
  }).join('');
}

// ============================================================
// Analysis parsing & formatting
// ============================================================

function parseLiteralSection(literalText) {
  const pairs = [];
  const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let match;
  let index = 0;
  while ((match = regex.exec(literalText)) !== null) {
    pairs.push({
      persian: match[1].trim(),
      translation: match[2].trim(),
      index: index++
    });
  }
  return pairs;
}

function formatConciseAnalysis(text, persianText, sentenceIndex) {
  // Parse the raw response; values are escaped once when inserted into HTML below.
  // (Escaping here too would double-escape and show ' as &#39; etc.)
  const formatted = text || '';

  const literalMatch = formatted.match(/\*\*Literal:\*\*\s*([\s\S]+?)(?=\*\*Intent:|$)/s);
  let wordPairs = [];
  if (literalMatch) {
    wordPairs = parseLiteralSection(literalMatch[1]);
  }
  state.wordPairs[sentenceIndex] = wordPairs;

  const intentMatch = formatted.match(/\*\*Intent:\*\*\s*([\s\S]+?)(?=\*\*Why:|$)/s);
  const intentText = intentMatch ? intentMatch[1].trim() : '';

  const hasDetailedCache = state.detailedAnalyses[sentenceIndex];
  const whyAnalysis = state.whyAnalyses[sentenceIndex];
  const isNeon = Boolean(state.neonTranslated[sentenceIndex]);

  return `
    <div class="persian-analysis persian-analysis-concise">
      <div class="persian-analysis-row persian-intent-row">
        <span class="persian-label-inline">Intent:</span>
        <span>${escapeHtml(intentText)}${isNeon ? ' <span class="persian-neon-badge">Neon</span>' : ''}</span>
      </div>
      <div class="persian-why-container">
        ${whyAnalysis ? formatWhyAnalysis(whyAnalysis) : ''}
      </div>
    </div>
    <p class="persian-hover-hint">Tap highlighted words for literal meaning · Tap blurred text to reveal</p>
    <div class="persian-action-buttons">
      <button class="persian-expand-btn" ${hasDetailedCache ? 'style="display:none"' : ''}>
        <svg viewBox="0 0 24 24" width="16" height="16">
          <path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
        </svg>
        <span>Word-by-Word Breakdown</span>
      </button>
      ${whyAnalysis ? '' : `
      <button class="persian-why-btn">
        <svg viewBox="0 0 24 24" width="16" height="16">
          <path fill="currentColor" d="M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm0-14a4 4 0 0 0-4 4h2a2 2 0 1 1 2.74 1.85c-1.08.44-1.74 1.19-1.74 2.65V15h2v-.5c0-.77.22-1.05.74-1.26A4 4 0 0 0 12 6z"/>
        </svg>
        <span>Explain Why</span>
      </button>`}
      ${isNeon ? '' : `
      <button class="persian-neon-btn">
        <svg viewBox="0 0 24 24" width="16" height="16">
          <path fill="currentColor" d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"/>
        </svg>
        <span>Re-translate with Neon</span>
      </button>`}
    </div>
    <div class="persian-breakdown-container">
      ${hasDetailedCache ? formatDetailedAnalysis(state.detailedAnalyses[sentenceIndex]) : ''}
    </div>
  `;
}

function formatDetailedAnalysis(text) {
  let formatted = escapeHtml(text);
  formatted = formatted.replace(/\*\*([^*]+)\*\*/g, '<strong class="persian-word">$1</strong>');
  formatted = formatted.replace(/\n/g, '<br>');

  return `
    <div class="persian-detailed-breakdown">
      <h4>Word-by-Word Breakdown</h4>
      <div class="persian-word-list">
        ${formatted}
      </div>
    </div>
  `;
}

// Gemini writes light Markdown in explanations. Render just the parts it uses:
// **bold**, "1. 2. 3." points run together in one paragraph, "* " bullets,
// and line breaks. Everything is escaped first, so this can't inject HTML.
function formatRichText(text) {
  return escapeHtml(text || '')
    .replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/([.:!?)][ \t]+)(\d{1,2}\.[ \t])/g, '$1<br>$2')
    .replace(/(^|\n)[ \t]*[*-][ \t]+/g, '$1• ')
    .replace(/\n/g, '<br>');
}

// Format the Why section
function formatWhyAnalysis(text) {
  const whyMatch = text.match(/\*\*Why:\*\*\s*([\s\S]+)$/i);
  const whyText = whyMatch ? whyMatch[1].trim() : text.trim();
  return `
    <div class="persian-analysis-row persian-why-row">
      <span class="persian-label-inline">Why:</span>
      <span>${formatRichText(whyText)}</span>
    </div>
  `;
}

// ============================================================
// API calls
// ============================================================

async function analyzeText(persianText, mode = 'concise', sentenceIndex = 0, options = {}) {
  const {
    model: modelOverride,
    thinkingLevel: thinkingLevelOverride,
    forceRefresh = false,
    silent = false
  } = options;

  const requestState = state;
  const isCurrentSentence = sentenceIndex === state.currentIndex;
  const shouldRender = !silent && isCurrentSentence;

  if (mode === 'concise' && state.analyses[sentenceIndex] && !forceRefresh) {
    if (shouldRender) {
      renderAnalysis(sentenceIndex);
    }
    return;
  }

  if (mode === 'detailed' && state.detailedAnalyses[sentenceIndex] && !forceRefresh) {
    if (shouldRender) {
      const breakdownContainer = document.querySelector('.persian-breakdown-container');
      if (breakdownContainer) {
        breakdownContainer.innerHTML = formatDetailedAnalysis(state.detailedAnalyses[sentenceIndex]);
      }
      const expandBtn = document.querySelector('.persian-expand-btn');
      if (expandBtn) expandBtn.style.display = 'none';
    }
    return;
  }

  if (mode === 'why' && state.whyAnalyses[sentenceIndex] && !forceRefresh) {
    if (shouldRender) renderAnalysis(sentenceIndex);
    return;
  }

  const basePrompt = mode === 'concise'
    ? CONCISE_PROMPT
    : mode === 'why'
      ? WHY_PROMPT
      : DETAILED_PROMPT;
  const isSubClause = state.fullText && persianText !== state.fullText && state.fullText.length > persianText.length;
  const prompt = isSubClause
    ? basePrompt + `Full sentence for context: ${state.fullText}\n\nAnalyze this portion: `
    : basePrompt;

  if (mode === 'detailed' && shouldRender) {
    let breakdownContainer = document.querySelector('.persian-breakdown-container');
    if (!breakdownContainer) {
      breakdownContainer = document.createElement('div');
      breakdownContainer.className = 'persian-breakdown-container';
      analysisBody.appendChild(breakdownContainer);
    }
    breakdownContainer.innerHTML = `
      <div class="persian-loading persian-loading-small">
        <div class="persian-spinner"></div>
        <span>Loading word breakdown...</span>
      </div>
    `;
  }

  if (mode === 'why' && shouldRender) {
    const whyContainer = document.querySelector('.persian-why-container');
    if (whyContainer) {
      whyContainer.innerHTML = `
        <div class="persian-loading persian-loading-small">
          <div class="persian-spinner"></div>
          <span>Explaining the translation...</span>
        </div>
      `;
    }
  }

  try {
    const { geminiApiKey: apiKey, geminiModel } = getSettings();
    const model = modelOverride || resolveAnalysisModel(geminiModel);
    const thinkingLevel = thinkingLevelOverride || 'low';

    if (!hasValidApiKey(apiKey)) {
      if (shouldRender) {
        analysisBody.innerHTML = `
          <div class="persian-error">
            <p>Please set your Gemini API key in settings.</p>
            <p class="persian-error-hint">Tap the gear icon in the top right to configure.</p>
          </div>
        `;
      }
      return;
    }

    const requestScope = requestState.cacheKey || 'no-cache-key';
    const requestKey = `${requestScope}|${mode}|${sentenceIndex}|${model}|${thinkingLevel}`;
    let requestPromise = (!forceRefresh && inFlightAnalysisRequests.has(requestKey))
      ? inFlightAnalysisRequests.get(requestKey)
      : null;

    if (!requestPromise) {
      requestPromise = (async () => {
        return callGemini(apiKey, {
          model,
          prompt: prompt + persianText,
          thinkingLevel,
          maxOutputTokens: mode === 'detailed' ? 16384 : 8192
        });
      })();

      inFlightAnalysisRequests.set(requestKey, requestPromise);
    }

    let analysisText = '';
    try {
      analysisText = await requestPromise;
    } finally {
      if (inFlightAnalysisRequests.get(requestKey) === requestPromise) {
        inFlightAnalysisRequests.delete(requestKey);
      }
    }

    if (mode === 'concise') {
      requestState.analyses[sentenceIndex] = analysisText;
      if (model === GEMINI_NEON_MODEL) {
        requestState.neonTranslated[sentenceIndex] = true;
      }
    } else if (mode === 'detailed') {
      requestState.detailedAnalyses[sentenceIndex] = analysisText;
    } else {
      requestState.whyAnalyses[sentenceIndex] = analysisText;
    }
    updateTranslationCache(requestState);

    if (requestState !== state || silent || sentenceIndex !== state.currentIndex) return;

    if (mode === 'concise') {
      renderAnalysis(sentenceIndex);
    } else if (mode === 'detailed') {
      const breakdownContainer = document.querySelector('.persian-breakdown-container');
      if (breakdownContainer) {
        breakdownContainer.innerHTML = formatDetailedAnalysis(analysisText);
      }
      const expandBtn = document.querySelector('.persian-expand-btn');
      if (expandBtn) expandBtn.style.display = 'none';
    } else {
      renderAnalysis(sentenceIndex);
    }

  } catch (error) {
    console.error('Persian Analyzer Error:', error);
    if (requestState !== state || silent || sentenceIndex !== state.currentIndex) return;

    if (mode === 'concise') {
      if (forceRefresh && requestState.analyses[sentenceIndex]) {
        const neonBtn = document.querySelector('.persian-neon-btn');
        if (neonBtn) {
          neonBtn.disabled = false;
          neonBtn.innerHTML = `
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="currentColor" d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"/>
            </svg>
            <span>Re-translate with Neon</span>
          `;
        }
        let neonError = document.querySelector('.persian-neon-error');
        if (!neonError) {
          neonError = document.createElement('p');
          neonError.className = 'persian-error-message persian-neon-error';
          document.querySelector('.persian-action-buttons')?.after(neonError);
        }
        neonError.textContent = error.message;
      } else {
        analysisBody.innerHTML = `
          <div class="persian-error">
            <p>Error analyzing text:</p>
            <p class="persian-error-message">${escapeHtml(error.message)}</p>
          </div>
        `;
      }
    } else if (mode === 'detailed') {
      const breakdownContainer = document.querySelector('.persian-breakdown-container');
      if (breakdownContainer) {
        breakdownContainer.innerHTML = `
          <div class="persian-error">
            <p class="persian-error-message">${escapeHtml(error.message)}</p>
          </div>
        `;
      }
      const expandBtn = document.querySelector('.persian-expand-btn');
      if (expandBtn) {
        expandBtn.disabled = false;
        expandBtn.innerHTML = '<span>Word-by-Word Breakdown</span>';
      }
    } else {
      const whyContainer = document.querySelector('.persian-why-container');
      if (whyContainer) {
        whyContainer.innerHTML = `
          <div class="persian-error">
            <p class="persian-error-message">${escapeHtml(error.message)}</p>
          </div>
        `;
      }
      const whyBtn = document.querySelector('.persian-why-btn');
      if (whyBtn) {
        whyBtn.disabled = false;
        whyBtn.innerHTML = '<span>Explain Why</span>';
      }
    }
  }
}

// ============================================================
// Rendering & interaction
// ============================================================

function renderAnalysis(index) {
  const sentence = state.sentences[index];
  analysisBody.innerHTML = formatConciseAnalysis(state.analyses[index], sentence, index);
  setupHoverHighlighting();
  setupRevealHandlers();
  attachExpandButtonListener(index);
  attachWhyButtonListener(index);
  attachNeonButtonListener(index);

  if (state.detailedAnalyses[index]) {
    const breakdownContainer = document.querySelector('.persian-breakdown-container');
    if (breakdownContainer) {
      breakdownContainer.innerHTML = formatDetailedAnalysis(state.detailedAnalyses[index]);
    }
    const expandBtn = document.querySelector('.persian-expand-btn');
    if (expandBtn) expandBtn.style.display = 'none';
  }
}

function setupHoverHighlighting() {
  const sentenceIndex = state.currentIndex;
  const wordPairs = state.wordPairs[sentenceIndex];
  if (!wordPairs || wordPairs.length === 0) return;

  // Use the stored sentence so textContent can't pollute matching.
  const originalText = state.sentences[sentenceIndex] || originalTextEl.textContent;
  originalTextEl.innerHTML = createIndexedOriginalText(originalText, wordPairs);

  const spans = originalTextEl.querySelectorAll('.persian-original-word');

  spans.forEach(span => {
    span.addEventListener('mouseenter', () => {
      span.classList.add('persian-highlight-original');
    });

    span.addEventListener('mouseleave', () => {
      span.classList.remove('persian-highlight-original');
      if (supportsFineHover()) {
        hideLiteralPopover();
      }
    });

    span.addEventListener('click', (e) => {
      e.stopPropagation();
      setSelectedWord(span.dataset.text || '');
      showLiteralPopover(span);
    });
  });

  originalTextEl.onmouseup = () => {
    const selectedText = getSelectedTextWithin(originalTextEl);
    if (selectedText) {
      setSelectedWord(selectedText);
    }
  };

  originalTextEl.onkeyup = () => {
    const selectedText = getSelectedTextWithin(originalTextEl);
    if (selectedText) {
      setSelectedWord(selectedText);
    }
  };

  updateSelectedWordHighlight();
}

function setupRevealHandlers() {
  const rows = analysisBody.querySelectorAll('.persian-intent-row, .persian-why-row');
  rows.forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('button, a')) return;
      if (row.classList.contains('is-revealed') && getSelectedTextWithin(row)) {
        return;
      }
      row.classList.toggle('is-revealed');
    });
  });
}

function attachExpandButtonListener(index) {
  const expandBtn = document.querySelector('.persian-expand-btn');
  if (expandBtn && !state.detailedAnalyses[index]) {
    expandBtn.addEventListener('click', () => {
      expandBtn.disabled = true;
      expandBtn.innerHTML = `
        <div class="persian-spinner-small"></div>
        <span>Loading...</span>
      `;
      analyzeText(state.sentences[index], 'detailed', index);
    });
  }
}

function attachWhyButtonListener(index) {
  const whyBtn = document.querySelector('.persian-why-btn');
  if (whyBtn && !state.whyAnalyses[index]) {
    whyBtn.addEventListener('click', () => {
      whyBtn.disabled = true;
      whyBtn.innerHTML = `
        <div class="persian-spinner-small"></div>
        <span>Explaining...</span>
      `;
      analyzeText(state.sentences[index], 'why', index);
    });
  }
}

function attachNeonButtonListener(index) {
  const neonBtn = document.querySelector('.persian-neon-btn');
  if (neonBtn && !state.neonTranslated[index]) {
    neonBtn.addEventListener('click', () => {
      neonBtn.disabled = true;
      neonBtn.innerHTML = `
        <div class="persian-spinner-small"></div>
        <span>Re-translating...</span>
      `;
      analyzeText(state.sentences[index], 'concise', index, {
        model: GEMINI_NEON_MODEL,
        thinkingLevel: 'medium',
        forceRefresh: true
      });
    });
  }
}

function preloadUpcomingSentences(currentIndex) {
  const start = currentIndex + 1;
  const end = Math.min(state.sentences.length - 1, currentIndex + PRELOAD_AHEAD_COUNT);
  for (let i = start; i <= end; i++) {
    if (!state.analyses[i]) {
      analyzeText(state.sentences[i], 'concise', i, { silent: true });
    }
  }
}

// ============================================================
// Sentence display & navigation
// ============================================================

function showSentence(index) {
  state.currentIndex = index;
  const sentence = state.sentences[index];

  hideLiteralPopover();
  originalTextEl.textContent = sentence;

  currentNum.textContent = index + 1;
  prevBtn.disabled = index === 0;
  nextBtn.disabled = index === state.sentences.length - 1;

  if (state.analyses[index]) {
    renderAnalysis(index);
    preloadUpcomingSentences(index);
  } else {
    analysisBody.innerHTML = `
      <div class="persian-loading">
        <div class="persian-spinner"></div>
        <span>Analyzing Persian text...</span>
      </div>
    `;
    analyzeText(sentence, 'concise', index).finally(() => {
      if (state.currentIndex === index) {
        preloadUpcomingSentences(index);
      }
    });
  }
}

function navigateSentence(direction) {
  const newIndex = state.currentIndex + direction;
  if (newIndex < 0 || newIndex >= state.sentences.length) return;
  showSentence(newIndex);
}

// ============================================================
// Settings modal
// ============================================================

function isSettingsOpen() {
  return Boolean(settingsModal && window.getComputedStyle(settingsModal).display !== 'none');
}

function openSettings() {
  hideLiteralPopover();
  settingsModal.style.display = 'flex';
  const settings = getSettings();
  geminiKeyInput.value = hasValidApiKey(settings.geminiApiKey) ? settings.geminiApiKey : '';
  enableAiSplittingInput.checked = settings.enableAiSplitting;
  autoHintInput.checked = settings.autoHint;
  geminiModelSelect.value = settings.geminiModel;
}

function closeSettings() {
  settingsModal.style.display = 'none';
  settingsStatus.textContent = '';
  settingsStatus.className = 'settings-status';
}

settingsBtn.addEventListener('click', openSettings);
settingsOverlay.addEventListener('click', closeSettings);
settingsClose.addEventListener('click', closeSettings);
apiWarning.addEventListener('click', openSettings);

toggleGeminiVis.addEventListener('click', () => {
  geminiKeyInput.type = geminiKeyInput.type === 'password' ? 'text' : 'password';
});

settingsSave.addEventListener('click', async () => {
  const apiKey = geminiKeyInput.value.trim();
  if (!apiKey) {
    settingsStatus.textContent = 'Please enter a Gemini API key';
    settingsStatus.className = 'settings-status error';
    return;
  }

  settingsSave.disabled = true;
  settingsSave.textContent = 'Saving...';
  settingsStatus.textContent = 'Testing API key...';
  settingsStatus.className = 'settings-status info';

  try {
    await callGemini(apiKey, {
      model: GEMINI_DEFAULT_MODEL,
      prompt: 'Say "OK" if you can read this.',
      thinkingLevel: 'low',
      maxOutputTokens: 1024
    });

    const saved = saveSettings({
      geminiApiKey: apiKey,
      enableAiSplitting: enableAiSplittingInput.checked,
      autoHint: autoHintInput.checked,
      geminiModel: resolveAnalysisModel(geminiModelSelect.value)
    });

    if (!saved) {
      throw new Error('Could not save settings (browser storage may be disabled or full).');
    }

    settingsStatus.textContent = 'Settings saved!';
    settingsStatus.className = 'settings-status success';
    apiWarning.classList.remove('visible');
    setTimeout(closeSettings, 1000);
  } catch (error) {
    settingsStatus.textContent = error.message;
    settingsStatus.className = 'settings-status error';
  } finally {
    settingsSave.disabled = false;
    settingsSave.textContent = 'Save';
  }
});

// ============================================================
// Main event handlers
// ============================================================

inputText.addEventListener('input', syncInputButtons);

if (pasteBtn) {
  pasteBtn.addEventListener('click', async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      const clipText = await navigator.clipboard.readText();
      if (!clipText) {
        inputText.focus();
        showPasteFeedback('Clipboard is empty');
        return;
      }
      inputText.value = clipText;
      syncInputButtons();
      inputText.focus();
    } catch {
      inputText.focus();
      showPasteFeedback('Long-press box to paste');
    }
  });
}

if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    inputText.value = '';
    syncInputButtons();
    inputText.focus();
  });
}

generateBtn.addEventListener('click', async () => {
  const text = composeHamza(inputText.value.trim());
  if (!text) return;

  hideLiteralPopover();
  generateBtn.disabled = true;
  resultsSection.style.display = 'block';
  sentenceNav.style.display = 'none';
  originalTextEl.textContent = text;
  resetHintButton(text);
  state = {
    sentences: [],
    currentIndex: 0,
    analyses: {},
    detailedAnalyses: {},
    whyAnalyses: {},
    neonTranslated: {},
    wordPairs: {},
    selectedWords: {},
    cacheKey: null,
    fullText: text
  };

  try {
    const { enableAiSplitting } = getSettings();
    let splitSourceText = text;

    if (enableAiSplitting) {
      setAnalysisLoadingState('Smart splitting text...');
      splitSourceText = await aiPreSplitText(text);
    }

    const sentences = splitIntoSentences(splitSourceText);
    if (sentences.length === 0) {
      analysisBody.innerHTML = `<div class="analyzer-no-persian">No Persian text found in the input.</div>`;
      return;
    }

    const cacheKeySource = enableAiSplitting ? splitSourceText : text;
    const cacheKey = getCacheKey(`${enableAiSplitting ? 'ai' : 'raw'}:${cacheKeySource}`);
    const cached = translationCache.get(cacheKey) || { concise: {}, detailed: {}, why: {}, neon: {} };

    state = {
      sentences,
      currentIndex: 0,
      analyses: { ...cached.concise },
      detailedAnalyses: { ...cached.detailed },
      whyAnalyses: { ...(cached.why || {}) },
      neonTranslated: { ...(cached.neon || {}) },
      wordPairs: {},
      selectedWords: {},
      cacheKey,
      fullText: text
    };

    if (sentences.length > 1) {
      sentenceNav.style.display = 'flex';
      totalNum.textContent = sentences.length;
    } else {
      sentenceNav.style.display = 'none';
    }

    showSentence(0);
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    analysisBody.innerHTML = `
      <div class="persian-error">
        <p>${escapeHtml(error.message || 'Unable to process text.')}</p>
      </div>
    `;
  } finally {
    syncInputButtons();
  }
});

prevBtn.addEventListener('click', () => navigateSentence(-1));
nextBtn.addEventListener('click', () => navigateSentence(1));

// Mobile swipe navigation between sentence parts
let swipeStartX = 0;
let swipeStartY = 0;
let swipeTracking = false;

resultsSection.addEventListener('touchstart', (e) => {
  if (state.sentences.length <= 1 || e.touches.length !== 1) {
    swipeTracking = false;
    return;
  }
  if (e.target.closest('button, input, textarea, select, a')) {
    swipeTracking = false;
    return;
  }
  swipeStartX = e.touches[0].clientX;
  swipeStartY = e.touches[0].clientY;
  swipeTracking = true;
}, { passive: true });

resultsSection.addEventListener('touchend', (e) => {
  if (!swipeTracking || state.sentences.length <= 1 || e.changedTouches.length !== 1) {
    swipeTracking = false;
    return;
  }
  swipeTracking = false;
  const dx = e.changedTouches[0].clientX - swipeStartX;
  const dy = e.changedTouches[0].clientY - swipeStartY;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    navigateSentence(dx < 0 ? 1 : -1);
  }
}, { passive: true });

resultsSection.addEventListener('touchcancel', () => {
  swipeTracking = false;
}, { passive: true });

// Clear selected word highlight & literal popover when tapping/clicking elsewhere
document.addEventListener('click', (e) => {
  if (e.target.closest('.persian-original-word') || e.target.closest('.persian-literal-popover')) return;
  if (getSelectedTextWithin(originalTextEl)) return;
  if (getSelectedWord()) {
    setSelectedWord('');
  }
  hideLiteralPopover();
});

// Dismiss floating popover on scroll or viewport resize so it never drifts
window.addEventListener('scroll', (e) => {
  if (!activePopoverEl) return;
  if (e.target && typeof e.target.closest === 'function' && e.target.closest('.persian-literal-popover')) {
    return;
  }
  hideLiteralPopover();
}, { passive: true, capture: true });

window.addEventListener('resize', () => {
  if (activePopoverEl) hideLiteralPopover();
}, { passive: true });

document.addEventListener('keydown', (e) => {
  if (isSettingsOpen()) {
    if (e.key === 'Escape') closeSettings();
    return;
  }

  if (window.getComputedStyle(resultsSection).display === 'none') return;
  if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

  if (e.key === 'ArrowLeft') navigateSentence(-1);
  else if (e.key === 'ArrowRight') navigateSentence(1);
});

// ============================================================
// Init: sync buttons, check API key, register service worker
// ============================================================

syncInputButtons();

const initialSettings = getSettings();
if (!hasValidApiKey(initialSettings.geminiApiKey)) {
  apiWarning.classList.add('visible');
}

if ('serviceWorker' in navigator && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
