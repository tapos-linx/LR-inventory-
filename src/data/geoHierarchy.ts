/**
 * LRgetBD Pro — Cadastral Geo Hierarchy & URL Generator
 * Contains Bangladesh administrative division/district/upazila/mouza hierarchy,
 * custom Mouza JL format sanitization & validation (SEC-002), and ePorcha endpoint builders.
 */

import { CustomMouza, EndpointType, MouzaNode, QueueTask, SurveyType } from '../types/land';

export interface UpazilaInfo {
  id: string;
  nameBn: string;
  nameEn: string;
  districtId: string;
}

export interface DistrictInfo {
  id: string;
  nameBn: string;
  nameEn: string;
  divisionId: string;
}

export const DISTRICTS: DistrictInfo[] = [
  { id: 'brahmanbaria', nameBn: 'ব্রাহ্মণবাড়িয়া', nameEn: 'Brahmanbaria', divisionId: 'chittagong' },
  { id: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka', divisionId: 'dhaka' },
  { id: 'cumilla', nameBn: 'কুমিল্লা', nameEn: 'Cumilla', divisionId: 'chittagong' },
  { id: 'sylhet', nameBn: 'সিলেট', nameEn: 'Sylhet', divisionId: 'sylhet' },
  { id: 'chattogram', nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram', divisionId: 'chittagong' },
  { id: 'mymensingh', nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh', divisionId: 'mymensingh' },
];

export const UPAZILAS: UpazilaInfo[] = [
  { id: 'nabinagar', nameBn: 'নবীনগর', nameEn: 'Nabinagar', districtId: 'brahmanbaria' },
  { id: 'brahmanbaria-sadar', nameBn: 'ব্রাহ্মণবাড়িয়া সদর', nameEn: 'Brahmanbaria Sadar', districtId: 'brahmanbaria' },
  { id: 'bancharampur', nameBn: 'বাঞ্ছারামপুর', nameEn: 'Bancharampur', districtId: 'brahmanbaria' },
  { id: 'kasba', nameBn: 'কসবা', nameEn: 'Kasba', districtId: 'brahmanbaria' },
  { id: 'savar', nameBn: 'সাভার', nameEn: 'Savar', districtId: 'dhaka' },
  { id: 'dhamrai', nameBn: 'ধামরাই', nameEn: 'Dhamrai', districtId: 'dhaka' },
];

export const BASELINE_MOUZAS: MouzaNode[] = [
  {
    id: 'mouza-goali-84',
    nameBn: 'গোয়ালী',
    nameEn: 'Goali',
    jlNo: '84',
    upazilaId: 'nabinagar',
    districtId: 'brahmanbaria',
    divisionId: 'chittagong',
    supportedSurveys: ['CS', 'SA', 'RS', 'BRS', 'BS'],
    totalExpectedKhatians: 340,
  },
  {
    id: 'mouza-kaitala-85',
    nameBn: 'কাইতলা',
    nameEn: 'Kaitala',
    jlNo: '85',
    upazilaId: 'nabinagar',
    districtId: 'brahmanbaria',
    divisionId: 'chittagong',
    supportedSurveys: ['CS', 'SA', 'RS', 'BRS'],
    totalExpectedKhatians: 280,
  },
  {
    id: 'mouza-bitghar-92',
    nameBn: 'বিটঘর',
    nameEn: 'Bitghar',
    jlNo: '92',
    upazilaId: 'nabinagar',
    districtId: 'brahmanbaria',
    divisionId: 'chittagong',
    supportedSurveys: ['CS', 'SA', 'RS', 'BS'],
    totalExpectedKhatians: 410,
  },
  {
    id: 'mouza-medda-28',
    nameBn: 'মেড্ডা',
    nameEn: 'Medda',
    jlNo: '28',
    upazilaId: 'brahmanbaria-sadar',
    districtId: 'brahmanbaria',
    divisionId: 'chittagong',
    supportedSurveys: ['CS', 'SA', 'RS', 'City Survey'],
    totalExpectedKhatians: 520,
  },
  {
    id: 'mouza-bhelanagar-14',
    nameBn: 'ভেলানগর',
    nameEn: 'Bhelanagar',
    jlNo: '14',
    upazilaId: 'savar',
    districtId: 'dhaka',
    divisionId: 'dhaka',
    supportedSurveys: ['CS', 'SA', 'RS', 'City Survey', 'BS'],
    totalExpectedKhatians: 600,
  },
];

/**
 * Sanitizes input strings stripping HTML tags and allowing Unicode letters, combining marks (Bengali vowel signs), digits, spaces, hyphens, and periods (SEC-002).
 */
export function sanitizeCadastralString(input: string): string {
  if (!input) return '';
  const noHtml = input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<[^>]+>/g, '');
  return noHtml.replace(/[^\p{L}\p{M}\p{N}\s\-\.]/gu, '').replace(/\s+/g, ' ').trim();
}

export interface MouzaValidationResult {
  isValid: boolean;
  errorMessage?: string;
  sanitizedJlNo?: string;
  sanitizedNameBn?: string;
  sanitizedNameEn?: string;
}

/**
 * Validates and sanitizes a custom Mouza creation form input (SEC-002).
 * Enforces integer JL between 1 and 9999, non-empty names, and duplicate avoidance in the target upazila.
 */
export function validateCustomMouza(
  jlNoRaw: string,
  nameBnRaw: string,
  nameEnRaw: string,
  upazilaId: string,
  existingMouzasInUpazila: Array<{ jlNo: string }> = []
): MouzaValidationResult {
  const trimmedJl = (jlNoRaw || '').trim();
  const jlNum = parseInt(trimmedJl, 10);

  if (!trimmedJl || isNaN(jlNum) || jlNum < 1 || jlNum > 9999 || String(jlNum) !== trimmedJl) {
    return {
      isValid: false,
      errorMessage: 'JL Number must be a valid integer between 1 and 9999 without special characters.',
    };
  }

  const sanitizedNameBn = sanitizeCadastralString(nameBnRaw);
  const sanitizedNameEn = sanitizeCadastralString(nameEnRaw);

  if (!sanitizedNameEn) {
    return {
      isValid: false,
      errorMessage: 'Mouza English Name is required and must contain valid alphanumeric characters.',
    };
  }

  if (!sanitizedNameBn) {
    return {
      isValid: false,
      errorMessage: 'Mouza Bengali Name is required.',
    };
  }

  const isDuplicate = existingMouzasInUpazila.some((m) => m.jlNo === String(jlNum));
  if (isDuplicate) {
    return {
      isValid: false,
      errorMessage: `JL-${jlNum} already exists in this Upazila. Duplicate registration prohibited.`,
    };
  }

  return {
    isValid: true,
    sanitizedJlNo: String(jlNum),
    sanitizedNameBn,
    sanitizedNameEn,
  };
}

/**
 * Builds standard ePorcha / DLRS REST API or download endpoint target URL.
 */
export function buildEporchaTargetUrl(
  districtId: string,
  upazilaId: string,
  jlNo: string,
  surveyType: SurveyType,
  endpointType: EndpointType,
  khatianNo?: string
): string {
  const base = 'https://eporcha.tech';
  const cleanDistrict = encodeURIComponent(districtId.toLowerCase());
  const cleanUpazila = encodeURIComponent(upazilaId.toLowerCase());
  const cleanSurvey = encodeURIComponent(surveyType.toUpperCase());
  const cleanJl = encodeURIComponent(jlNo);

  switch (endpointType) {
    case 'PORCHA_DOWNLOAD':
      return `${base}/api/v2/cadastral/porcha/download?district=${cleanDistrict}&upazila=${cleanUpazila}&jl=${cleanJl}&survey=${cleanSurvey}&khatian=${encodeURIComponent(khatianNo || 'all')}&format=pdf`;
    case 'KHATIAN_SEARCH':
      return `${base}/api/v2/cadastral/khatian/query?district=${cleanDistrict}&upazila=${cleanUpazila}&jl=${cleanJl}&survey=${cleanSurvey}&format=json`;
    case 'PLOT_MAP':
      return `${base}/api/v2/maps/plot-vector?district=${cleanDistrict}&upazila=${cleanUpazila}&jl=${cleanJl}&survey=${cleanSurvey}`;
    case 'MOUZA_MAP':
      return `${base}/api/v2/maps/sheet/download?district=${cleanDistrict}&upazila=${cleanUpazila}&jl=${cleanJl}&sheet=1&format=pdf`;
    case 'MUTATION_CASE':
      return `${base}/api/v2/mutation/orders?district=${cleanDistrict}&upazila=${cleanUpazila}&jl=${cleanJl}`;
    case 'INDEX_DIRECTORY':
    default:
      return `${base}/api/v2/archive/index?district=${cleanDistrict}&upazila=${cleanUpazila}&jl=${cleanJl}&survey=${cleanSurvey}`;
  }
}

/**
 * Generates initial queue tasks for selected mouzas and endpoints.
 */
export function generateTasksForMouzasAndEndpoints(
  mouzas: MouzaNode[],
  surveys: SurveyType[],
  endpoints: EndpointType[]
): QueueTask[] {
  const tasks: QueueTask[] = [];
  const now = new Date().toISOString();

  for (const mouza of mouzas) {
    const validSurveys = surveys.filter((s) => mouza.supportedSurveys.includes(s));
    for (const survey of validSurveys) {
      for (const endpoint of endpoints) {
        const taskId = `task-${mouza.id}-${survey.toLowerCase()}-${endpoint.toLowerCase()}`;
        const targetUrl = buildEporchaTargetUrl(
          mouza.districtId,
          mouza.upazilaId,
          mouza.jlNo,
          survey,
          endpoint
        );

        tasks.push({
          id: taskId,
          mouzaId: mouza.id,
          mouzaName: mouza.nameBn,
          jlNo: mouza.jlNo,
          upazila: mouza.upazilaId,
          district: mouza.districtId,
          surveyType: survey,
          endpointType: endpoint,
          targetUrl,
          status: 'QUEUED',
          retryCount: 0,
          maxRetries: 3,
          createdAtIso: now,
          updatedAtIso: now,
        });
      }
    }
  }

  return tasks;
}
