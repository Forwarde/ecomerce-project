/**
 * AtelierFlow · офлайн ИИ-помощник администратора.
 *
 * Разбирает свободный текст клиента (из WhatsApp / Telegram) в структуру
 * профиля: имя, телефон и мерки. Работает полностью офлайн — только правила
 * и эвристики, без внешних API и API-ключей, поэтому доступен всегда.
 */

const NAME_WORD = "[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі]+";

/** Телефон в форматах +7 / 8 / 7 701 234 56 78. */
const PHONE_RE = /(?:\+7|\b8)\s*[\s(.-]*(\d{3})[\s).-]*(\d{3})[\s.-]*(\d{2})[\s.-]*(\d{2})/;

/** Обхват груди: «ОГ 92», «грудь 102», «обхват груди 90», «кеуде 92». */
const CHEST_RE = /(?:о\.?\s*г\.?|обхват\s+груди|грудь|бюст|кеуде)\s*[:=\-–—]?\s*(\d{2,3})/i;

/** Длина рукава: «ДР 60», «рукав 62», «длина рукава 65», «жең 60». */
const SLEEVE_RE = /(?:д\.?\s*р\.?|длина\s+рукава|рукав|жең)\s*[:=\-–—]?\s*(\d{2,3})/i;

const NAME_RES = [
  new RegExp(`меня\\s+зовут\\s+(${NAME_WORD}(?:\\s+${NAME_WORD})?)`, "i"),
  new RegExp(`мо[её]\\s+имя\\s*[:=\\-–—]?\\s*(${NAME_WORD}(?:\\s+${NAME_WORD})?)`, "i"),
  new RegExp(`мен[іи]ң\\s+атым\\s*[:=\\-–—]?\\s*(${NAME_WORD}(?:\\s+${NAME_WORD})?)`, "i"),
  new RegExp(`(?:фио|имя|клиент|name)\\s*[:=\\-–—]\\s*(${NAME_WORD}(?:\\s+${NAME_WORD})?)`, "i"),
];

const GARMENTS = [
  "пиджак", "платье", "брюки", "костюм", "юбка", "рубашка", "пальто", "тренч",
  "жилет", "смокинг", "блузка", "сарафан", "худи", "жакет", "фартук", "чапан",
  "камзол", "куртка", "шорты", "штора", "комбинезон", "толстовка", "свитер", "футболка",
];

const FABRICS = [
  "шерсть", "шёлк", "шелк", "хлопок", "лён", "лен", "кашемир", "драп", "твид",
  "вискоза", "деним", "трикотаж", "креп", "атлас", "шифон", "велюр", "бархат",
  "барқыт", "габардин", "футер", "фатин", "букле", "микадо", "полушерсть",
  "блэкаут", "поплин", "кожа", "замша",
];

const MONTH_RE = /(\d{1,2})\s*((?:январ|феврал|март|апрел|ма[йя]|июн|июл|август|сентябр|октябр|ноябр|декабр|қаңтар|ақпан|наурыз|сәуір|мамыр|маусым|шілде|тамыз|қыркүйек|қазан|қараша|желтоқсан)[а-яё]*)/i;
const NUMERIC_DATE_RE = /\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b/;
const URGENT_RE = /(срочн|немедленн|asap|шұғыл|тез)/i;

const REQUIRED_FIELDS = ["name", "phone", "chest", "sleeveLength"];

function toNumber(match) {
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function findKeyword(text, keywords) {
  const lowered = text.toLowerCase();
  return keywords.find((word) => lowered.includes(word)) ?? null;
}

function findDeadline(text) {
  const month = text.match(MONTH_RE);
  if (month) return `${month[1]} ${month[2].toLowerCase()}`;
  const numeric = text.match(NUMERIC_DATE_RE);
  if (numeric) {
    return numeric[3]
      ? `${numeric[1]}.${numeric[2]}.${numeric[3]}`
      : `${numeric[1]}.${numeric[2]}`;
  }
  return null;
}

/**
 * Разбирает свободный текст клиента в структуру профиля.
 * @param {string} input текст заявки из мессенджера
 * @returns {{
 *   name: string|null, phone: string|null, chest: number|null, sleeveLength: number|null,
 *   garment: string|null, fabric: string|null, deadline: string|null, urgent: boolean,
 *   recognized: string[], missing: string[], confidence: number
 * }}
 */
export function parseClientMessage(input) {
  const text = typeof input === "string" ? input.trim() : "";

  const result = {
    name: null,
    phone: null,
    chest: null,
    sleeveLength: null,
    garment: null,
    fabric: null,
    deadline: null,
    urgent: false,
    recognized: [],
    missing: [...REQUIRED_FIELDS],
    confidence: 0,
  };

  if (!text) return result;

  const nameMatch = NAME_RES.map((re) => text.match(re)).find(Boolean);
  if (nameMatch) result.name = nameMatch[1].trim();

  const phoneMatch = text.match(PHONE_RE);
  if (phoneMatch) result.phone = `+7 ${phoneMatch[1]} ${phoneMatch[2]} ${phoneMatch[3]} ${phoneMatch[4]}`;

  result.chest = toNumber(text.match(CHEST_RE));
  result.sleeveLength = toNumber(text.match(SLEEVE_RE));
  result.garment = findKeyword(text, GARMENTS);
  result.fabric = findKeyword(text, FABRICS);
  result.deadline = findDeadline(text);
  result.urgent = URGENT_RE.test(text);

  const recognized = REQUIRED_FIELDS.filter((field) => result[field] !== null);
  result.recognized = recognized;
  result.missing = REQUIRED_FIELDS.filter((field) => result[field] === null);
  result.confidence = Math.round((recognized.length / REQUIRED_FIELDS.length) * 100) / 100;

  return result;
}
