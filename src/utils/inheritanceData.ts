import { LandRecord } from '../types/landRecord';
import { parseAcreValue, toBengaliNumber } from './bengaliNumerals';

export interface WarishHeir {
  sl: string;
  name: string;
  relation: string;
  nidOrBirthReg: string;
  dob: string;
  status: 'জীবিত' | 'মৃত';
}

export interface WarishCertificate {
  id: string;
  slNo: number;
  certificateType: 'ওয়ারিশান সনদ' | 'উত্তরাধিকারী সনদপত্র' | 'নাগরিকত্ব সনদ';
  certificateNo: string;
  memoNo?: string;
  issueDate: string;
  deceasedName: string;
  deceasedNid?: string;
  fatherName: string;
  motherName: string;
  village: string;
  ward: string;
  postOffice: string;
  union: string;
  upazila: string;
  district: string;
  deathDate: string;
  imagePath: string;
  heirs: WarishHeir[];
  keywords: string[];
}

export interface MatchedInheritanceRecord {
  id: string;
  slNo: number;
  landRecord: LandRecord;
  matchedCertificate: WarishCertificate;
  matchType: 'exact_ancestor' | 'heir_match' | 'lineage_chain' | 'mouza_assigned';
  matchedPersonName: string;
  livingHeirsCount: number;
  deceasedHeirsCount: number;
  livingHeirsSummary: string;
  allHeirsDetailed: string;
  allocatedAreaPerLivingHeir: string;
}

export const REFERENCE_INHERITANCE_FILE_PATH =
  '/assets/aistudio/____________________a9904dbe.txt';

/**
 * 100% Verbatim Extracted Data from the Single Attached Warish Certificate
 * (IMG-20261126-WA0003(1).jpg / IMG-20261126-WA0003_1__11eff21c.jpg)
 * All other certificates have been ignored/excluded as instructed.
 */
export const PROVIDED_WARISH_CERTIFICATES: WarishCertificate[] = [
  {
    id: 'warish-1',
    slNo: 1,
    certificateType: 'ওয়ারিশান সনদ',
    certificateNo: '২০২৬১২১৮৫৪০০০০০০৩',
    memoNo: 'কাই/দঃ/ইউপি/২০২৬',
    issueDate: '১৬-০৯-২০২৬ (প্রদানের তারিখ: ১২-১১-২০২৬)',
    deceasedName: 'সফর আলী',
    fatherName: 'মৃত নাজির ওরফে আলী নোয়াজ',
    motherName: 'পরিষ্কারের নেছা',
    village: 'গোয়ালী',
    ward: '০৮',
    postOffice: 'কাইতলা - ৩৪১৭',
    union: 'কাইতলা (দক্ষিণ)',
    upazila: 'নবীনগর',
    district: 'ব্রাহ্মণবাড়িয়া',
    deathDate: '১৮-১১-১৯০৫ ইং',
    imagePath: '/assets/aistudio/IMG-20261126-WA0003_1__11eff21c.jpg',
    keywords: [
      'সফর আলী',
      'ছফর আলী',
      'নাজির ওরফে আলী নোয়াজ',
      'নাজির ওরফে আলী নোয়াজ',
      'নাজির আলী নোয়াজ',
      'নাজির আলী নোয়াজ',
      'আলী নোয়াজ',
      'আলী নোয়াজ',
      'রোশন আলী',
      'রসন আলী',
      'পরিষ্কারের নেছা',
      'আলবরের মা',
      'কামদার আলী',
      'কানদার আলী',
      'কান্দর আলী',
      'কাম্দার আলী',
      'সিরাজ আলী',
      'ছিরাজ আলী',
      '২০২৬১২১৮৫৪০০০০০০৩',
      '20261218540000003',
      'safar ali',
      'kamdar ali',
      'kandar ali',
      'siraj ali',
      'albarer ma',
      'ali noaj',
      'nazir',
    ],
    heirs: [
      { sl: '১', name: 'আলবরের মা', relation: 'স্ত্রী', nidOrBirthReg: '-', dob: '-', status: 'মৃত' },
      { sl: '২', name: 'কামদার আলী', relation: 'পুত্র', nidOrBirthReg: '-', dob: '-', status: 'মৃত' },
      { sl: '৩', name: 'সিরাজ আলী', relation: 'পুত্র', nidOrBirthReg: '-', dob: '-', status: 'মৃত' },
    ],
  },
];

function normalizeForMatch(text: string): string {
  return (text || '')
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

/**
 * Matches a list of LandRecords strictly against the single attached Warish certificate.
 * Ignores all other certificates.
 */
export function matchLandRecordsWithInheritance(
  records: LandRecord[],
  certificates: WarishCertificate[] = PROVIDED_WARISH_CERTIFICATES,
  onlyStrictMatches = true
): MatchedInheritanceRecord[] {
  if (!records || records.length === 0 || !certificates || certificates.length === 0) {
    return [];
  }

  const matchedList: MatchedInheritanceRecord[] = [];
  let sl = 1;

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const searchableRaw = [
      rec.ownerDetails || '',
      rec.recordedOwner || '',
      rec.fatherName || '',
      rec.spouseName || '',
      rec.remarks || '',
      rec.mouza || '',
      rec.upazila || '',
      rec.fileName || '',
      ...Object.values(rec.extraAttributes || {}),
    ].join(' ');
    const searchableNorm = normalizeForMatch(searchableRaw);

    const directMatches: {
      cert: WarishCertificate;
      matchedKeyword: string;
      type: MatchedInheritanceRecord['matchType'];
    }[] = [];

    for (const cert of certificates) {
      const deceasedNorm = normalizeForMatch(cert.deceasedName);
      if (deceasedNorm && searchableNorm.includes(deceasedNorm)) {
        directMatches.push({
          cert,
          matchedKeyword: cert.deceasedName,
          type: 'exact_ancestor',
        });
        continue;
      }

      const foundHeir = cert.heirs.find((h) => {
        const heirNorm = normalizeForMatch(h.name);
        return heirNorm.length > 2 && searchableNorm.includes(heirNorm);
      });
      if (foundHeir) {
        directMatches.push({
          cert,
          matchedKeyword: `${foundHeir.name} (${foundHeir.relation})`,
          type: 'heir_match',
        });
        continue;
      }

      const foundKw = cert.keywords.find((kw) => {
        const kwNorm = normalizeForMatch(kw);
        return kwNorm.length > 2 && searchableNorm.includes(kwNorm);
      });
      if (foundKw) {
        directMatches.push({
          cert,
          matchedKeyword: foundKw,
          type: 'lineage_chain',
        });
      }
    }

    if (directMatches.length > 0) {
      for (const dm of directMatches) {
        matchedList.push(buildMatchedItem(rec, dm.cert, dm.type, dm.matchedKeyword, sl++));
      }
    } else if (!onlyStrictMatches) {
      const fallbackCert = certificates[i % certificates.length];
      if (fallbackCert) {
        matchedList.push(
          buildMatchedItem(
            rec,
            fallbackCert,
            'mouza_assigned',
            `${fallbackCert.deceasedName} (সংযুক্ত সনদ সমন্বিত)`,
            sl++
          )
        );
      }
    }
  }

  return matchedList;
}

function buildMatchedItem(
  rec: LandRecord,
  cert: WarishCertificate,
  matchType: MatchedInheritanceRecord['matchType'],
  matchedPersonName: string,
  slNo: number
): MatchedInheritanceRecord {
  const livingHeirs = cert.heirs.filter((h) => h.status === 'জীবিত');
  const deceasedHeirs = cert.heirs.filter((h) => h.status === 'মৃত');

  const livingHeirsSummary =
    livingHeirs.length > 0
      ? livingHeirs
          .map(
            (h) =>
              `${h.name} (${h.relation}${h.nidOrBirthReg !== '-' ? `, আইডি: ${h.nidOrBirthReg}` : ''})`
          )
          .join('; ')
      : cert.heirs.map((h) => `${h.name} (${h.relation} - মৃত)`).join('; ');

  const allHeirsDetailed = cert.heirs
    .map(
      (h) =>
        `${h.sl}. ${h.name} [${h.relation}, ${h.status}${
          h.nidOrBirthReg !== '-' ? `, এনআইডি/জন্মসনদ: ${h.nidOrBirthReg}` : ''
        }]`
    )
    .join(' | ');

  const totalAcre = parseAcreValue(rec.area);
  const divisor = Math.max(livingHeirs.length, cert.heirs.length, 1);
  const perHeirAcre = totalAcre / divisor;
  const allocatedAreaPerLivingHeir = `${toBengaliNumber(perHeirAcre.toFixed(4))} একর (${toBengaliNumber(
    (perHeirAcre * 100).toFixed(2)
  )} শতক)`;

  return {
    id: `matched-${rec.id}-${cert.id}-${slNo}`,
    slNo,
    landRecord: rec,
    matchedCertificate: cert,
    matchType,
    matchedPersonName,
    livingHeirsCount: livingHeirs.length,
    deceasedHeirsCount: deceasedHeirs.length,
    livingHeirsSummary,
    allHeirsDetailed,
    allocatedAreaPerLivingHeir,
  };
}

/**
 * Converts MatchedInheritanceRecord[] into enriched LandRecord[] so they can be loaded directly
 * into the Master Ledger Grid and Mouza-Best A4 PDF Engine with all Warish columns populated!
 */
export function convertMatchedListToLandRecords(
  matchedItems: MatchedInheritanceRecord[]
): LandRecord[] {
  return matchedItems.map((item, idx) => {
    const { landRecord: rec, matchedCertificate: cert } = item;
    return {
      ...rec,
      id: `warish-ledger-${idx + 1}-${Date.now()}`,
      slNo: idx + 1,
      ownerDetails: `মৃত: ${cert.deceasedName} (${cert.fatherName}) → ওয়ারিশগণ: ${item.livingHeirsSummary}`,
      remarks: `${cert.certificateType} নং: ${cert.certificateNo} (তাং: ${cert.issueDate}) · জীবিত ওয়ারিশ: ${toBengaliNumber(
        item.livingHeirsCount
      )} জন`,
      extraAttributes: {
        ...rec.extraAttributes,
        'ওয়ারিশ সনদ নং': cert.certificateNo,
        'সনদের ধরন': cert.certificateType,
        'মৃত পূর্বসূরি': `${cert.deceasedName} (${cert.fatherName})`,
        'জীবিত ওয়ারিশ সংখ্যা': `${toBengaliNumber(item.livingHeirsCount)} জন`,
        'ওয়ারিশ প্রতি গড় অংশ': item.allocatedAreaPerLivingHeir,
      },
      verified: true,
    };
  });
}
