import { GoogleGenAI, Type } from '@google/genai';

export const MODEL_NAME = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

export function isDemoApiKey(apiKey = process.env.GEMINI_API_KEY) {
  const trimmed = String(apiKey || '').trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return (
    lower === 'your_api_key_here' ||
    lower.startsWith('demo_') ||
    lower.includes('replace_with_real_key') ||
    lower.includes('placeholder')
  );
}

function getGenAIClient() {
  return new GoogleGenAI({ apiKey: String(process.env.GEMINI_API_KEY || '').trim() });
}

async function generateWithRetry(ai, params) {
  try {
    return await ai.models.generateContent(params);
  } catch (err) {
    const rawMsg = String(err?.message || '');
    const isTransient = err?.status === 503 || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('503');
    if (!isTransient) throw err;
    await new Promise((r) => setTimeout(r, 800));
    return await ai.models.generateContent(params);
  }
}

function parseJsonSafe(text) {
  const raw = String(text || '').trim();
  if (!raw) return {};
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned);
}

/* -------------------------------------------------------------------------- */
/* 1. Campus Pulse — Circular & Rule AI                                       */
/* -------------------------------------------------------------------------- */

const NOTICE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    deadlines: { type: Type.ARRAY, items: { type: Type.STRING } },
    answer: { type: Type.STRING },
  },
  required: ['title', 'summary', 'deadlines', 'answer'],
};

function fallbackAnalyzeNotice({ noticeText, question = '' }) {
  const clean = String(noticeText || '').trim();
  const dateMatches =
    clean.match(
      /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}(?:,\s*\d{1,2}:\d{2}\s*(?:AM|PM))?|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/gi
    ) || [];
  const deadlines =
    dateMatches.length > 0
      ? [...new Set(dateMatches)].map((d) => `Key Date: ${d}`)
      : ['Check Admin Desk for exact cutoff dates'];
  const title = clean.split(/[.\n]/)[0].slice(0, 75) || 'Campus Circular Summary';
  const summary = clean.length > 180 ? `${clean.slice(0, 175)}...` : clean;
  const answer = question.trim()
    ? `Based on the circular: ${summary} Key dates noted: ${deadlines.join(', ')}.`
    : `Main takeaway: ${summary}`;
  return { title, summary, deadlines, answer };
}

export async function analyzeCampusNotice({ noticeText, question = '' }) {
  if (isDemoApiKey()) {
    return fallbackAnalyzeNotice({ noticeText, question });
  }

  try {
    const ai = getGenAIClient();
    const prompt = `Analyze this college notice/circular and answer the student's question in simple, clear English.
Notice text:
"""
${noticeText}
"""
Student question: ${question || 'Summarize key rules and deadlines.'}`;

    const response = await generateWithRetry(ai, {
      model: MODEL_NAME,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: NOTICE_SCHEMA,
      },
    });
    const parsed = parseJsonSafe(response.text);
    const fb = fallbackAnalyzeNotice({ noticeText, question });
    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : fb.title,
      summary: typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : fb.summary,
      deadlines: Array.isArray(parsed.deadlines) && parsed.deadlines.length > 0 ? parsed.deadlines.map(String) : fb.deadlines,
      answer: typeof parsed.answer === 'string' && parsed.answer.trim() ? parsed.answer.trim() : fb.answer,
    };
  } catch (err) {
    console.warn('Gemini analyzeCampusNotice fallback triggered:', err?.message || err);
    return fallbackAnalyzeNotice({ noticeText, question });
  }
}

/* -------------------------------------------------------------------------- */
/* 2. CivicLens — Campus Issue Classification                                 */
/* -------------------------------------------------------------------------- */

const ISSUE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    category: { type: Type.STRING },
    priority: { type: Type.STRING, enum: ['High', 'Medium', 'Low'] },
    department: { type: Type.STRING },
    actionNote: { type: Type.STRING },
  },
  required: ['category', 'priority', 'department', 'actionNote'],
};

function fallbackTriageIssue({ location, description }) {
  const lower = `${location} ${description}`.toLowerCase();
  let category = 'General Maintenance';
  let department = 'Estate & Facilities Office';
  let priority = 'Medium';

  if (/(wifi|wi-fi|internet|network|router|projector|pc|computer|server)/i.test(lower)) {
    category = 'IT & Wi-Fi';
    department = 'Campus IT Helpdesk';
    priority = 'High';
  } else if (/(spark|wire|power|ac|fan|light|electric|short circuit|switch)/i.test(lower)) {
    category = 'Electrical & AV';
    department = 'Electrical Maintenance';
    priority = /(spark|smoke|short|shock)/i.test(lower) ? 'High' : 'Medium';
  } else if (/(water|leak|pipe|tap|washroom|drain|plumb)/i.test(lower)) {
    category = 'Plumbing & Water';
    department = 'Plumbing & Water Works';
    priority = /(flood|burst|leak)/i.test(lower) ? 'High' : 'Medium';
  } else if (/(clean|trash|garbage|mess|hygiene)/i.test(lower)) {
    category = 'Housekeeping & Hygiene';
    department = 'Campus Sanitation Team';
    priority = 'Low';
  }

  return {
    category,
    priority,
    department,
    actionNote: `Auto-routed to ${department} (${priority} priority).`,
  };
}

export async function triageCampusIssue({ location, description, imageBase64 = '', mimeType = '' }) {
  if (isDemoApiKey()) {
    return fallbackTriageIssue({ location, description });
  }

  try {
    const ai = getGenAIClient();
    const parts = [];
    if (imageBase64 && mimeType) {
      parts.push({ inlineData: { mimeType, data: imageBase64 } });
    }
    parts.push({
      text: `Classify this campus maintenance/facility issue.
Location: ${location}
Description: ${description}
Return category, priority (High/Medium/Low), department, and a concise actionNote.`,
    });

    const response = await generateWithRetry(ai, {
      model: MODEL_NAME,
      contents: parts,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: ISSUE_SCHEMA,
      },
    });
    const parsed = parseJsonSafe(response.text);
    const fb = fallbackTriageIssue({ location, description });
    const priority = ['High', 'Medium', 'Low'].includes(parsed.priority) ? parsed.priority : fb.priority;
    return {
      category: typeof parsed.category === 'string' && parsed.category.trim() ? parsed.category.trim() : fb.category,
      priority,
      department: typeof parsed.department === 'string' && parsed.department.trim() ? parsed.department.trim() : fb.department,
      actionNote: typeof parsed.actionNote === 'string' && parsed.actionNote.trim() ? parsed.actionNote.trim() : fb.actionNote,
    };
  } catch (err) {
    console.warn('Gemini triageCampusIssue fallback triggered:', err?.message || err);
    return fallbackTriageIssue({ location, description });
  }
}

/* -------------------------------------------------------------------------- */
/* 3. Lab Co-Pilot — Lab & Equipment Recommendation                           */
/* -------------------------------------------------------------------------- */

const LAB_RECOMMEND_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    recommendedLabId: { type: Type.STRING },
    reason: { type: Type.STRING },
    suggestedEquipment: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['recommendedLabId', 'reason', 'suggestedEquipment'],
};

function fallbackRecommendLab({ taskText, labs = [] }) {
  const lower = String(taskText || '').toLowerCase();
  let best = labs[0];
  if (/(iot|arduino|esp|sensor|robot|circuit|oscilloscope)/i.test(lower)) {
    best = labs.find((l) => l.id === 'lab-iot') || best;
  } else if (/(3d|print|cad|laser|prototype|enclosure)/i.test(lower)) {
    best = labs.find((l) => l.id === 'lab-fab') || best;
  } else if (/(network|cisco|cyber|packet|cloud|server|linux)/i.test(lower)) {
    best = labs.find((l) => l.id === 'lab-net') || best;
  } else {
    best = labs.find((l) => l.id === 'lab-ai') || best;
  }
  return {
    recommendedLabId: best?.id || 'lab-ai',
    reason: `${best?.name || 'AI & Deep Learning GPU Lab'} has the matching hardware and open slots for "${String(taskText || '').slice(0, 60)}".`,
    suggestedEquipment: best?.equipment || [],
  };
}

export async function recommendLabForTask({ taskText, labs = [] }) {
  if (isDemoApiKey()) {
    return fallbackRecommendLab({ taskText, labs });
  }

  try {
    const ai = getGenAIClient();
    const prompt = `Pick the best matching lab from this list for the student's experiment/project.
Student task: ${taskText}
Labs: ${JSON.stringify(labs.map((l) => ({ id: l.id, name: l.name, equipment: l.equipment })))}
Return recommendedLabId (exact id from list), reason, and suggestedEquipment.`;

    const response = await generateWithRetry(ai, {
      model: MODEL_NAME,
      contents: prompt,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: LAB_RECOMMEND_SCHEMA,
      },
    });
    const parsed = parseJsonSafe(response.text);
    const fb = fallbackRecommendLab({ taskText, labs });
    const validId = labs.some((l) => l.id === parsed.recommendedLabId) ? parsed.recommendedLabId : fb.recommendedLabId;
    return {
      recommendedLabId: validId,
      reason: typeof parsed.reason === 'string' && parsed.reason.trim() ? parsed.reason.trim() : fb.reason,
      suggestedEquipment: Array.isArray(parsed.suggestedEquipment) && parsed.suggestedEquipment.length > 0 ? parsed.suggestedEquipment.map(String) : fb.suggestedEquipment,
    };
  } catch (err) {
    console.warn('Gemini recommendLabForTask fallback triggered:', err?.message || err);
    return fallbackRecommendLab({ taskText, labs });
  }
}

/* -------------------------------------------------------------------------- */
/* 4. Lost & Found Matchmaker                                                 */
/* -------------------------------------------------------------------------- */

export async function findLostFoundMatches({ items = [] }) {
  const lost = items.filter((i) => i.itemType === 'lost' && i.status === 'Active');
  const found = items.filter((i) => i.itemType === 'found' && i.status === 'Active');

  const matches = [];
  for (const l of lost) {
    const lWords = new Set(
      `${l.title} ${l.description} ${l.location}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2)
    );
    for (const f of found) {
      const fWords = `${f.title} ${f.description} ${f.location}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2);
      const overlap = fWords.filter((w) => lWords.has(w));
      if (overlap.length >= 2) {
        const score = Math.min(98, 55 + overlap.length * 10);
        matches.push({
          lostItemCode: l.itemCode,
          lostTitle: l.title,
          foundItemCode: f.itemCode,
          foundTitle: f.title,
          foundLocation: f.location,
          confidence: `${score}% Match`,
          matchedKeywords: [...new Set(overlap)].slice(0, 5),
        });
      }
    }
  }

  return matches;
}

/* -------------------------------------------------------------------------- */
/* 5. CampusFlow AI Assistant                                                 */
/* -------------------------------------------------------------------------- */

function fallbackChatAssistant({ message, context = {} }) {
  const lower = String(message || '').toLowerCase();
  const {
    student = {},
    stats = {},
    courses = [],
    issuedBooks = [],
    pinnedNotices = [],
    openTickets = [],
    recentOrders = [],
    labBookings = [],
    facilityRequests = [],
  } = context;

  if (lower.includes('attendance') || lower.includes('75') || lower.includes('subject') || lower.includes('class')) {
    const courseLines = courses.map((c) => {
      const pct = c.total > 0 ? Math.round((c.attended / c.total) * 100) : 100;
      return `• ${c.course_code} (${c.course_name}): ${pct}% (${c.attended}/${c.total})${pct < 75 ? ' [Below 75%!]' : ' [Safe]'}`;
    });
    return `Attendance for ${student.fullName || 'Student'} (${student.rollId || student.email || ''}) — Overall: ${stats.attendancePct ?? '—'}%\n\n${courseLines.join('\n') || 'No subjects added yet.'}`;
  }

  if (lower.includes('canteen') || lower.includes('food') || lower.includes('wallet') || lower.includes('balance') || lower.includes('order')) {
    const orderStr =
      recentOrders.length > 0
        ? `\n\nRecent Orders:\n${recentOrders.map((o) => `• ${o.token_code}: ₹${o.total_amount} (${o.status})`).join('\n')}`
        : '';
    return `${student.fullName || 'Student'}'s Canteen Wallet balance is ₹${stats.canteenBalance ?? 0}.${orderStr}`;
  }

  if (lower.includes('library') || lower.includes('book') || lower.includes('due')) {
    const bookStr =
      issuedBooks.length > 0
        ? issuedBooks.map((b) => `• ${b.loan_code}: "${b.title}" (Due: ${b.due_date})`).join('\n')
        : '• You have no books currently issued.';
    return `Library Status for ${student.fullName || 'Student'} (${issuedBooks.length} issued):\n${bookStr}`;
  }

  if (lower.includes('notice') || lower.includes('circular') || lower.includes('deadline')) {
    const noticeStr =
      pinnedNotices.length > 0
        ? pinnedNotices.map((n) => `• ${n.title}: ${n.summary}`).join('\n')
        : '• No pinned notices right now.';
    return `Pinned Campus Circulars:\n${noticeStr}`;
  }

  if (lower.includes('ticket') || lower.includes('issue') || lower.includes('wifi') || lower.includes('fault')) {
    const tktStr =
      openTickets.length > 0
        ? openTickets.map((t) => `• ${t.ticket_code} (${t.priority}): ${t.category} at ${t.location} [${t.status}]`).join('\n')
        : '• No open tickets right now.';
    return `Your Open Campus Issues:\n${tktStr}`;
  }

  if (lower.includes('lab') || lower.includes('pass') || lower.includes('slot')) {
    const labStr =
      labBookings.length > 0
        ? labBookings.map((b) => `• ${b.pass_code}: ${b.lab_name} (${b.slot}) [${b.status}]`).join('\n')
        : '• No lab passes booked yet.';
    return `Your Lab Bookings:\n${labStr}`;
  }

  if (lower.includes('facility') || lower.includes('hostel') || lower.includes('shuttle') || lower.includes('bus') || lower.includes('sports')) {
    const facStr =
      facilityRequests.length > 0
        ? facilityRequests.map((f) => `• ${f.req_code}: ${f.facility_type} (${f.preferred_slot}) [${f.status}]`).join('\n')
        : '• No facility requests submitted yet.';
    return `Your Campus Facility Requests:\n${facStr}`;
  }

  return `Hi ${student.fullName || 'there'}! Your live campus snapshot: ${stats.attendancePct ?? 0}% attendance, ₹${stats.canteenBalance ?? 0} canteen balance, ${stats.issuedBooks ?? 0} issued books, and ${stats.openTickets ?? 0} open tickets. Ask me about your attendance, library, canteen, labs, notices, or campus issues!`;
}

export async function chatWithCampusAssistant({ message, chatHistory = [], context = {} }) {
  if (isDemoApiKey()) {
    return fallbackChatAssistant({ message, context });
  }

  try {
    const ai = getGenAIClient();
    const normalizedHistory = (Array.isArray(chatHistory) ? chatHistory : [])
      .filter((m) => m && typeof m.content === 'string' && m.content.trim())
      .slice(-14)
      .map((m) => ({
        role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.content.trim() }],
      }));

    const response = await generateWithRetry(ai, {
      model: MODEL_NAME,
      contents: [
        ...normalizedHistory,
        { role: 'user', parts: [{ text: String(message).trim() }] },
      ],
      config: {
        systemInstruction: `You are Smart Campus Universal AI Assistant — an unrestricted, knowledgeable, helpful AI assistant inside Smart Campus.

CAPABILITIES & BEHAVIOR:
1. You can answer ANY question on ANY topic without topic restrictions: programming, debugging, mathematics, physics, engineering, exam preparation, essays, career/interview prep, daily life, general knowledge, creative writing, translations (English, Hindi, Hinglish), AND campus/student queries.
2. Never refuse normal questions by saying you are limited to campus topics. Answer every user question directly, clearly, and thoroughly.
3. Whenever the user asks about THEIR attendance, subjects, library books, canteen wallet/orders, lab passes, facility requests, notices, or tickets, use the exact live student-wise data provided below for the currently signed-in user.

CURRENTLY SIGNED-IN USER & LIVE STUDENT-WISE DATA:
${JSON.stringify(context, null, 2)}`,
        temperature: 0.5,
        maxOutputTokens: 1500,
      },
    });
    return String(response.text || '').trim() || fallbackChatAssistant({ message, context });
  } catch (err) {
    console.warn('Gemini chatWithCampusAssistant fallback triggered:', err?.message || err);
    return fallbackChatAssistant({ message, context });
  }
}
