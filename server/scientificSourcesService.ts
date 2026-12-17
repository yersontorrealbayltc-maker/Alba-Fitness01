import net from 'node:net';
import type { AlbaTopicId, ExternalSourceCitation } from '../src/types.js';
import {
  normalizeSpanishText,
  selectRelevantInstitutionalLinks,
} from '../src/trainingEngine/generalKnowledgeBase.js';

const PUBMED_API_TIMEOUT_MS = 4500;
const ALLOWED_PUBMED_ORIGIN = 'https://eutils.ncbi.nlm.nih.gov';

const PRIVATE_OR_LOCAL_HOST_PATTERN =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.localdomain|metadata\.google\.internal)$/i;

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || PRIVATE_OR_LOCAL_HOST_PATTERN.test(host)) {
    return true;
  }
  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return isPrivateOrReservedIpv4(host);
  }
  if (ipVersion === 6) {
    if (host === '::' || host === '::1') return true;
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(host)) return true;
    if (/^fe[89ab][0-9a-f]:/i.test(host)) return true;
    if (host.startsWith('::ffff:')) {
      const mapped = host.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
      const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIpv4(ipv4);
      }
      return true;
    }
    return false;
  }
  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) {
    return true;
  }
  return false;
}

export function sanitizeExternalHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrReservedHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const TOPIC_TO_ENGLISH_MESH_QUERY: Partial<Record<AlbaTopicId, string>> = {
  sexuality_performance: 'sexual activity athletic performance testosterone systematic review',
  masturbation_sexual_activity: 'ejaculation masturbation testosterone prolactin exercise recovery',
  hormonal_health: 'resistance training testosterone cortisol endocrine review',
  mens_health: 'exercise erectile function testosterone male health',
  womens_health: 'resistance exercise women bone mineral density hormonal health',
  menstruation_exercise: 'menstrual cycle resistance training exercise performance systematic review',
  pregnancy_activity: 'physical activity exercise pregnancy ACOG systematic review',
  illness_training: 'upper respiratory tract infection exercise training neck check myocarditis',
  infections_recovery: 'fever infection antibiotics tendonitis exercise return to sport',
  pain_red_flags: 'exercise induced syncope chest pain red flags sports cardiology',
  substances_doping: 'anabolic androgenic steroids adverse effects fertility cardiovascular',
  alcohol_nicotine_drugs: 'alcohol muscle protein synthesis sleep recovery exercise',
  injuries_rehab: 'tendinopathy rehabilitation resistance exercise eccentric load management',
  recovery_sleep: 'sleep deprivation athletic recovery muscle protein synthesis review',
  sports_psychology: 'sports psychology motivation adherence burnout exercise mental health',
  body_image_esteem: 'body image exercise muscle dysmorphia psychological wellbeing',
  sports_myths: 'resistance training myths hypertrophy cold water immersion fasting',
  anatomy_biomechanics: 'resistance training biomechanics moment arm squat joint mechanics',
  human_physiology: 'exercise physiology muscle cramps neuromuscular fatigue hydration',
  general_science: 'randomized controlled trial meta-analysis scientific evidence medicine',
  daily_habits: 'sedentary behavior daily steps NEAT circadian rhythm physical activity health',
  supplementation: 'creatine supplementation resistance training systematic review',
  nutrition: 'dietary protein resistance training body composition meta-analysis',
  hypertrophy: 'resistance training skeletal muscle hypertrophy volume systematic review',
  strength: 'maximal strength resistance training powerlifting load systematic review',
  cardio_endurance: 'endurance training VO2max high intensity interval training zone 2',
  mobility: 'flexibility static dynamic stretching range of motion resistance training',
  speed_power: 'plyometric training rate of force development power sprint performance',
  calisthenics: 'calisthenics bodyweight strength training gymnastics isometric hold',
  calisthenics_basic: 'bodyweight resistance exercise pushups pullups health fitness',
  weighted_calisthenics: 'weighted pull-up dip strength training upper body biomechanics',
  gymnastics: 'artistic gymnastics rings shoulder strength injury prevention',
  sports: 'strength and conditioning athletic performance sport transfer review',
};

const SPANISH_TO_ENGLISH_SCIENTIFIC_TERMS: ReadonlyArray<[RegExp, string]> = [
  [/\bibuprofeno|antiinflamatorios?|aines?\b/i, 'ibuprofen NSAIDs'],
  [/\bparacetamol|acetaminofen\b/i, 'acetaminophen'],
  [/\bashwagandha\b/i, 'ashwagandha'],
  [/\bmelatonina\b/i, 'melatonin'],
  [/\bfascitis plantar\b/i, 'plantar fasciitis'],
  [/\btendinitis|tendinopatia\b/i, 'tendinopathy'],
  [/\bmenisco|ligamento cruzado\b/i, 'meniscus ligament knee'],
  [/\bcolageno\b/i, 'collagen'],
  [/\bmagnesio\b/i, 'magnesium'],
  [/\bvitamina d\b/i, 'vitamin D'],
  [/\bomega[- ]?3\b/i, 'omega-3 fatty acids'],
  [/\bcreatina\b/i, 'creatine'],
  [/\bcafeina\b/i, 'caffeine'],
  [/\bbeta[- ]?alanina\b/i, 'beta-alanine'],
  [/\bcitrulina\b/i, 'citrulline'],
  [/\bprolactina\b/i, 'prolactin'],
  [/\bdht|calvicie|cabello\b/i, 'dihydrotestosterone hair'],
  [/\btestosterona\b/i, 'testosterone'],
  [/\bcortisol\b/i, 'cortisol'],
  [/\btiroides|hipotiroidismo|hipertiroidismo\b/i, 'thyroid'],
  [/\bendometriosis\b/i, 'endometriosis'],
  [/\bsop|ovario poliquistico\b/i, 'polycystic ovary syndrome'],
  [/\bamenorrea\b/i, 'amenorrhea RED-S'],
  [/\bmenopausia|perimenopausia\b/i, 'menopause'],
  [/\bmiocarditis\b/i, 'myocarditis'],
  [/\bantibiotic[oa]s?|amoxicilina|ciprofloxacino|fluoroquinolona\b/i, 'antibiotics fluoroquinolones'],
  [/\bayuno intermitente|ayunas\b/i, 'intermittent fasting'],
  [/\balcohol|cerveza|vino|resaca\b/i, 'alcohol'],
  [/\bnicotina|tabaco|vaper|vapeo|fumar\b/i, 'nicotine vaping smoking'],
  [/\bcannabis|marihuana|thc|cbd\b/i, 'cannabis THC'],
  [/\bhipertrofia|masa muscular\b/i, 'muscle hypertrophy'],
  [/\bfuerza\b/i, 'muscle strength'],
  [/\bsueno|insomnio|dormir\b/i, 'sleep'],
  [/\bcalambre[s]?\b/i, 'muscle cramps'],
  [/\bembaraz[a-z]*|posparto\b/i, 'pregnancy exercise'],
  [/\bmenstrua[a-z]*|regla\b/i, 'menstrual cycle'],
  [/\bmasturb[a-z]*|eyacul[a-z]*\b/i, 'ejaculation masturbation'],
  [/\bsexo|sexual\b/i, 'sexual activity'],
  [/\bhielo|agua fria\b/i, 'cold water immersion'],
];

export function extractEnglishScientificKeywords(userMessage: string): string[] {
  const norm = normalizeSpanishText(userMessage);
  const picked: string[] = [];
  for (const [rx, eng] of SPANISH_TO_ENGLISH_SCIENTIFIC_TERMS) {
    if (rx.test(norm) && !picked.includes(eng)) {
      picked.push(eng);
    }
    if (picked.length >= 4) break;
  }
  return picked;
}

export function buildSafePubMedQuery(userMessage: string, topicId: AlbaTopicId): string {
  const extracted = extractEnglishScientificKeywords(userMessage);
  const baseQuery = TOPIC_TO_ENGLISH_MESH_QUERY[topicId];
  if (extracted.length >= 2) {
    return `${extracted.join(' ')} systematic review`.slice(0, 140);
  }
  if (extracted.length === 1 && baseQuery) {
    const baseTail = baseQuery.split(/\s+/).slice(0, 3).join(' ');
    return `${extracted[0]} ${baseTail} review`.slice(0, 140);
  }
  if (baseQuery) return baseQuery;
  const cleaned = normalizeSpanishText(userMessage)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4)
    .slice(0, 6)
    .join(' ');
  return cleaned || 'exercise physiology human health systematic review';
}

const ALLOWED_EUROPE_PMC_ORIGIN = 'https://www.ebi.ac.uk';
const ALLOWED_CROSSREF_ORIGIN = 'https://api.crossref.org';
const STRICT_DOI_REGEX = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i;

export function normalizeVerifiedDoi(rawDoi: unknown): string | undefined {
  if (typeof rawDoi !== 'string') return undefined;
  const trimmed = rawDoi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
  if (!trimmed || trimmed.length > 140 || /\s/.test(trimmed)) return undefined;
  return STRICT_DOI_REGEX.test(trimmed) ? trimmed : undefined;
}

function stripHtmlAndTruncate(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<\/?[^>]+(>|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export interface PubMedEsearchJson {
  esearchresult?: {
    idlist?: string[];
  };
}

export interface PubMedEsummaryJson {
  result?: Record<
    string,
    {
      uid?: string;
      title?: string;
      fulljournalname?: string;
      source?: string;
      pubdate?: string;
      articleids?: Array<{ idtype?: string; value?: string }>;
    }
  >;
}

export interface EuropePmcSearchJson {
  resultList?: {
    result?: Array<{
      id?: string;
      source?: string;
      pmid?: string;
      pmcid?: string;
      doi?: string;
      title?: string;
      journalTitle?: string;
      pubYear?: string;
    }>;
  };
}

export interface CrossrefWorksJson {
  message?: {
    items?: Array<{
      DOI?: string;
      URL?: string;
      title?: string[];
      'container-title'?: string[];
      publisher?: string;
      issued?: { 'date-parts'?: number[][] };
      published?: { 'date-parts'?: number[][] };
    }>;
  };
}

export function parsePubMedSummaryResponse(
  pmids: string[],
  summaryData: PubMedEsummaryJson
): ExternalSourceCitation[] {
  const results: ExternalSourceCitation[] = [];
  const resObj = summaryData?.result || {};
  for (const id of pmids) {
    if (!/^\d{4,12}$/.test(id)) continue;
    const item = resObj[id];
    if (!item || typeof item.title !== 'string') continue;
    const cleanTitle = stripHtmlAndTruncate(item.title, 160);
    if (!cleanTitle) continue;
    const safeUrl = sanitizeExternalHttpUrl(`https://pubmed.ncbi.nlm.nih.gov/${id}/`);
    if (!safeUrl) continue;
    const yearMatch = typeof item.pubdate === 'string' ? item.pubdate.match(/\b(19|20)\d{2}\b/) : null;
    const rawDoi = Array.isArray(item.articleids)
      ? item.articleids.find((a) => a?.idtype === 'doi')?.value
      : undefined;
    const doi = normalizeVerifiedDoi(rawDoi);
    results.push({
      title: cleanTitle,
      url: safeUrl,
      publisher: stripHtmlAndTruncate(item.source || item.fulljournalname || 'PubMed / NCBI', 80) || 'PubMed / NCBI',
      ...(yearMatch ? { year: yearMatch[0] } : {}),
      ...(doi ? { doi } : {}),
      kind: 'pubmed',
    });
  }
  return results;
}

export function parseEuropePmcResponse(data: EuropePmcSearchJson): ExternalSourceCitation[] {
  const items = data?.resultList?.result;
  if (!Array.isArray(items)) return [];
  const results: ExternalSourceCitation[] = [];
  for (const item of items) {
    const cleanTitle = stripHtmlAndTruncate(item?.title, 160);
    if (!cleanTitle) continue;
    const doi = normalizeVerifiedDoi(item?.doi);
    const pmid = typeof item?.pmid === 'string' && /^\d{4,12}$/.test(item.pmid) ? item.pmid : null;
    const pmcid =
      typeof item?.pmcid === 'string' && /^PMC\d{4,12}$/i.test(item.pmcid)
        ? item.pmcid.toUpperCase()
        : null;
    const candidateUrl = pmcid
      ? `https://europepmc.org/article/PMC/${pmcid.replace(/^PMC/i, '')}`
      : pmid
      ? `https://europepmc.org/article/MED/${pmid}`
      : doi
      ? `https://doi.org/${encodeURI(doi)}`
      : null;
    const safeUrl = sanitizeExternalHttpUrl(candidateUrl);
    if (!safeUrl) continue;
    const yearMatch = typeof item?.pubYear === 'string' ? item.pubYear.match(/^(19|20)\d{2}$/) : null;
    results.push({
      title: cleanTitle,
      url: safeUrl,
      publisher: stripHtmlAndTruncate(item?.journalTitle || 'Europe PMC', 80) || 'Europe PMC',
      ...(yearMatch ? { year: yearMatch[0] } : {}),
      ...(doi ? { doi } : {}),
      kind: 'europe_pmc',
    });
  }
  return results;
}

export function parseCrossrefResponse(data: CrossrefWorksJson): ExternalSourceCitation[] {
  const items = data?.message?.items;
  if (!Array.isArray(items)) return [];
  const results: ExternalSourceCitation[] = [];
  for (const item of items) {
    const rawTitle = Array.isArray(item?.title) ? item.title[0] : '';
    const cleanTitle = stripHtmlAndTruncate(rawTitle, 160);
    if (!cleanTitle) continue;
    const doi = normalizeVerifiedDoi(item?.DOI);
    const safeUrl = sanitizeExternalHttpUrl(
      doi ? `https://doi.org/${encodeURI(doi)}` : item?.URL
    );
    if (!safeUrl) continue;
    const rawYear =
      item?.published?.['date-parts']?.[0]?.[0] ?? item?.issued?.['date-parts']?.[0]?.[0];
    const yearStr =
      typeof rawYear === 'number' && rawYear >= 1900 && rawYear <= 2099 ? String(rawYear) : undefined;
    const container = Array.isArray(item?.['container-title']) ? item['container-title'][0] : '';
    results.push({
      title: cleanTitle,
      url: safeUrl,
      publisher: stripHtmlAndTruncate(container || item?.publisher || 'Crossref', 80) || 'Crossref',
      ...(yearStr ? { year: yearStr } : {}),
      ...(doi ? { doi } : {}),
      kind: 'crossref',
    });
  }
  return results;
}

export function mergeDeduplicatedCitations(
  lists: ExternalSourceCitation[][],
  maxTotal = 5
): ExternalSourceCitation[] {
  const seenDoi = new Set<string>();
  const seenTitle = new Set<string>();
  const seenUrl = new Set<string>();
  const merged: ExternalSourceCitation[] = [];

  for (const list of lists) {
    for (const item of list) {
      const safeUrl = sanitizeExternalHttpUrl(item.url);
      if (!safeUrl) continue;
      const doiKey = item.doi ? item.doi.toLowerCase() : '';
      const titleKey = normalizeSpanishText(item.title).replace(/[^a-z0-9]/g, '').slice(0, 90);
      if (doiKey && seenDoi.has(doiKey)) continue;
      if (titleKey && seenTitle.has(titleKey)) continue;
      if (seenUrl.has(safeUrl)) continue;
      if (doiKey) seenDoi.add(doiKey);
      if (titleKey) seenTitle.add(titleKey);
      seenUrl.add(safeUrl);
      merged.push({ ...item, url: safeUrl });
      if (merged.length >= maxTotal) return merged;
    }
  }
  return merged;
}

async function queryPubMedDirect(
  term: string,
  maxResults: number,
  signal: AbortSignal
): Promise<ExternalSourceCitation[]> {
  const searchParams = new URLSearchParams({
    db: 'pubmed',
    term,
    retmode: 'json',
    retmax: String(Math.max(1, Math.min(5, maxResults))),
    sort: 'relevance',
  });
  const esearchUrl = `${ALLOWED_PUBMED_ORIGIN}/entrez/eutils/esearch.fcgi?${searchParams.toString()}`;
  const esearchRes = await fetch(esearchUrl, {
    method: 'GET',
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!esearchRes.ok) return [];
  const esearchJson = (await esearchRes.json()) as PubMedEsearchJson;
  const pmids = (esearchJson.esearchresult?.idlist || [])
    .filter((id) => /^\d{4,12}$/.test(id))
    .slice(0, maxResults);
  if (pmids.length === 0) return [];

  const sumParams = new URLSearchParams({
    db: 'pubmed',
    id: pmids.join(','),
    retmode: 'json',
  });
  const esumUrl = `${ALLOWED_PUBMED_ORIGIN}/entrez/eutils/esummary.fcgi?${sumParams.toString()}`;
  const esumRes = await fetch(esumUrl, {
    method: 'GET',
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!esumRes.ok) return [];
  const esumJson = (await esumRes.json()) as PubMedEsummaryJson;
  return parsePubMedSummaryResponse(pmids, esumJson);
}

async function queryEuropePmcDirect(
  term: string,
  maxResults: number,
  signal: AbortSignal
): Promise<ExternalSourceCitation[]> {
  const params = new URLSearchParams({
    query: term,
    format: 'json',
    resultType: 'lite',
    pageSize: String(Math.max(1, Math.min(5, maxResults))),
    sort: 'RELEVANCE',
  });
  const url = `${ALLOWED_EUROPE_PMC_ORIGIN}/europepmc/webservices/rest/search?${params.toString()}`;
  const res = await fetch(url, {
    method: 'GET',
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as EuropePmcSearchJson;
  return parseEuropePmcResponse(json);
}

async function queryCrossrefDirect(
  term: string,
  maxResults: number,
  signal: AbortSignal
): Promise<ExternalSourceCitation[]> {
  const params = new URLSearchParams({
    query: term,
    rows: String(Math.max(1, Math.min(5, maxResults))),
    sort: 'relevance',
    select: 'DOI,URL,title,container-title,publisher,published,issued',
  });
  const url = `${ALLOWED_CROSSREF_ORIGIN}/works?${params.toString()}`;
  const res = await fetch(url, {
    method: 'GET',
    signal,
    headers: {
      Accept: 'application/json',
      'User-Agent': 'AlbaFitness/1.0 (mailto:support@albafitness.app)',
    },
  });
  if (!res.ok) return [];
  const json = (await res.json()) as CrossrefWorksJson;
  return parseCrossrefResponse(json);
}

export async function searchScientificSourcesSafely(
  userMessage: string,
  topicId: AlbaTopicId,
  maxResults = 4
): Promise<ExternalSourceCitation[]> {
  const cappedMax = Math.max(1, Math.min(6, maxResults));
  if (process.env.ALBA_DISABLE_EXTERNAL_LOOKUP === '1') {
    return selectRelevantInstitutionalLinks(topicId);
  }

  const term = buildSafePubMedQuery(userMessage, topicId);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUBMED_API_TIMEOUT_MS);

  try {
    const perSourceMax = Math.min(3, cappedMax);
    const [pubmedSettled, epmcSettled, crossrefSettled] = await Promise.allSettled([
      queryPubMedDirect(term, perSourceMax, controller.signal),
      queryEuropePmcDirect(term, perSourceMax, controller.signal),
      queryCrossrefDirect(term, perSourceMax, controller.signal),
    ]);

    const pubmed = pubmedSettled.status === 'fulfilled' ? pubmedSettled.value : [];
    const epmc = epmcSettled.status === 'fulfilled' ? epmcSettled.value : [];
    const crossref = crossrefSettled.status === 'fulfilled' ? crossrefSettled.value : [];
    const institutions = selectRelevantInstitutionalLinks(topicId).slice(0, 2);

    const combined = mergeDeduplicatedCitations([pubmed, epmc, crossref, institutions], cappedMax);
    return combined.length > 0 ? combined : institutions;
  } catch {
    return selectRelevantInstitutionalLinks(topicId);
  } finally {
    clearTimeout(timer);
  }
}

export async function searchPubMedSafely(
  userMessage: string,
  topicId: AlbaTopicId,
  maxResults = 3
): Promise<ExternalSourceCitation[]> {
  if (process.env.ALBA_DISABLE_EXTERNAL_LOOKUP === '1') {
    return selectRelevantInstitutionalLinks(topicId);
  }

  const term = buildSafePubMedQuery(userMessage, topicId);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUBMED_API_TIMEOUT_MS);

  try {
    const parsed = await queryPubMedDirect(term, Math.max(1, Math.min(5, maxResults)), controller.signal);
    if (parsed.length === 0) {
      return selectRelevantInstitutionalLinks(topicId);
    }
    const institutions = selectRelevantInstitutionalLinks(topicId).slice(0, 2);
    return [...parsed, ...institutions].slice(0, 4);
  } catch {
    return selectRelevantInstitutionalLinks(topicId);
  } finally {
    clearTimeout(timer);
  }
}

export function extractVerifiedGeminiGroundingSources(response: unknown): ExternalSourceCitation[] {
  const candidates = (response as { candidates?: Array<{ groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }> })
    ?.candidates;
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const citations: ExternalSourceCitation[] = [];

  for (const chunk of chunks) {
    const rawUri = chunk?.web?.uri;
    const safeUrl = sanitizeExternalHttpUrl(rawUri);
    if (!safeUrl || seen.has(safeUrl)) continue;
    seen.add(safeUrl);
    let hostLabel = 'Fuente web verificada';
    try {
      hostLabel = new URL(safeUrl).hostname.replace(/^www\./, '');
    } catch {
      // keep default
    }
    citations.push({
      title: (chunk?.web?.title || hostLabel).trim().slice(0, 140),
      url: safeUrl,
      publisher: hostLabel.slice(0, 60),
      kind: 'web_grounding',
    });
    if (citations.length >= 4) break;
  }
  return citations;
}
