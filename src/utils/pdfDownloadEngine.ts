import { DynamicColumn, LandRecord } from '../types/landRecord';
import { MatchedInheritanceRecord, PROVIDED_WARISH_CERTIFICATES } from './inheritanceData';
import { formatAreaBengali, parseAcreValue, toBengaliNumber } from './bengaliNumerals';

// A4 Landscape dimensions at 150 DPI (High-clarity print resolution, fast mobile rendering)
const PAGE_WIDTH = 1754;
const PAGE_HEIGHT = 1240;
const MARGIN_X = 48;
const MARGIN_TOP = 44;
const MARGIN_BOTTOM = 54;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

const FONT_SANS = '"Hind Siliguri", "Noto Sans Bengali", system-ui, -apple-system, sans-serif';

interface EncodedPdfPage {
  width: number;
  height: number;
  jpegBytes: Uint8Array;
}

/**
 * Ensures web fonts (Hind Siliguri) are ready before rendering to canvas.
 */
async function ensureFontsLoaded(): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        (document as any).fonts.ready,
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]);
    } catch {
      // Ignore font loading errors and fallback to system Bengali font
    }
  }
}

/**
 * Breaks a single long unbroken token character-by-character so it fits maxWidth.
 */
function breakLongToken(
  ctx: CanvasRenderingContext2D,
  token: string,
  maxWidth: number
): string[] {
  const parts: string[] = [];
  let current = '';
  for (const ch of Array.from(token)) {
    const candidate = current + ch;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      parts.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts.length > 0 ? parts : [token];
}

/**
 * Wraps text into lines that fit within maxWidth pixels on the given 2D canvas context.
 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (!text) return ['—'];
  const safeMaxWidth = Math.max(maxWidth, 24);
  const paragraphs = String(text).split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const rawWords = para.trim().split(/\s+/).filter(Boolean);
    if (rawWords.length === 0) {
      continue;
    }

    const words: string[] = [];
    for (const w of rawWords) {
      if (ctx.measureText(w).width > safeMaxWidth) {
        words.push(...breakLongToken(ctx, w, safeMaxWidth));
      } else {
        words.push(w);
      }
    }

    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const word = words[i];
      const testLine = `${currentLine} ${word}`;
      if (ctx.measureText(testLine).width <= safeMaxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
    lines.push(currentLine);
  }

  return lines.length > 0 ? lines : ['—'];
}

/**
 * Converts a data:image/jpeg;base64,... URL into a raw Uint8Array.
 */
function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Stamps footer on a completed canvas page, encodes it to JPEG immediately,
 * and releases the canvas bitmap from memory right away to avoid OOM on large uploads.
 */
function finalizeCanvasPage(
  canvas: HTMLCanvasElement,
  footerLeftText: string,
  pageNumber: number,
  dateStr: string
): EncodedPdfPage {
  const ctx = canvas.getContext('2d');
  const width = canvas.width || PAGE_WIDTH;
  const height = canvas.height || PAGE_HEIGHT;

  try {
    if (ctx) {
      const footerY = PAGE_HEIGHT - 38;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X, footerY - 6);
      ctx.lineTo(PAGE_WIDTH - MARGIN_X, footerY - 6);
      ctx.stroke();

      ctx.font = `500 13px ${FONT_SANS}`;
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'left';
      ctx.fillText(`${footerLeftText} | মুদ্রণ: ${dateStr}`, MARGIN_X, footerY);

      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'right';
      ctx.fillText(`পৃষ্ঠা ${toBengaliNumber(pageNumber)}`, PAGE_WIDTH - MARGIN_X, footerY);
      ctx.textAlign = 'left';
    }

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const jpegBytes = dataUrlToUint8Array(dataUrl);
    return { width, height, jpegBytes };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Packs pre-encoded JPEG pages into a genuine ISO-32000 %PDF-1.4 binary Blob.
 */
function buildPdfBlobFromEncodedPages(pages: EncodedPdfPage[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (str: string) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    offset += bytes.length;
  };

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  const objectOffsets: number[] = [0]; // 1-indexed

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  objectOffsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageCount = pages.length;
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjIds.push(3 + i * 3);
  }

  objectOffsets[2] = offset;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  for (let i = 0; i < pageCount; i++) {
    const page = pages[i];
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imageObjId = 5 + i * 3;

    objectOffsets[pageObjId] = offset;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    const contentStream = 'q 841.89 0 0 595.28 0 0 cm /Im0 Do Q';
    objectOffsets[contentObjId] = offset;
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`
    );

    objectOffsets[imageObjId] = offset;
    pushStr(
      `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjects = 2 + pageCount * 3;
  const xrefStart = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let objId = 1; objId <= totalObjects; objId++) {
    const offStr = String(objectOffsets[objId] || 0).padStart(10, '0');
    pushStr(`${offStr} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

/**
 * Triggers a browser file download for a PDF Blob and schedules Blob URL revocation.
 */
function triggerPdfDownload(blob: Blob, fileName: string): void {
  const safeName = (fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`).replace(
    /[^\w.\-\u0980-\u09FF]+/g,
    '_'
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.style.display = 'none';
  link.setAttribute('download', safeName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke error
    }
  }, 4000);
}

/**
 * Creates a fresh white A4 Landscape canvas.
 */
function createPageCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('২ডি ক্যানভাস তৈরি করা যায়নি (Canvas 2D context unavailable)');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
  ctx.textBaseline = 'top';
  return { canvas, ctx };
}

/**
 * Generates and directly downloads the Matched Inheritance & Land Record New List as a multi-page A4 Landscape PDF.
 * Strictly uses the attached Warish certificate(s).
 */
export async function downloadMatchedInheritancePdf(
  matchedList: MatchedInheritanceRecord[],
  fileNamePrefix = 'LR_Warish_Matched_New_List',
  uploadStats?: { totalUploadedCount: number; sourceLabel?: string }
): Promise<void> {
  await ensureFontsLoaded();

  const totalHeirsCount = PROVIDED_WARISH_CERTIFICATES.reduce(
    (sum, c) => sum + c.heirs.length,
    0
  );
  const primaryCert = PROVIDED_WARISH_CERTIFICATES[0];
  const totalMatchedAcre = matchedList.reduce(
    (sum, item) => sum + parseAcreValue(item.landRecord.area),
    0
  );

  const cols = [
    { key: 'sl', label: 'ক্রমিক', width: 64, align: 'center' as const },
    { key: 'mouza', label: 'মৌজা, জে.এল. ও জরিপ', width: 175, align: 'left' as const },
    { key: 'khatianDag', label: 'খতিয়ান ও দাগ নং', width: 135, align: 'left' as const },
    { key: 'owner', label: 'খতিয়ানে লিপিবদ্ধ মালিকের বিবরণ', width: 280, align: 'left' as const },
    { key: 'area', label: 'শ্রেণি, অংশ ও জমির পরিমাণ', width: 185, align: 'left' as const },
    { key: 'ancestor', label: 'সংযুক্ত ওয়ারিশ সনদ ও মৃত পূর্বপুরুষ', width: 245, align: 'left' as const },
    { key: 'heirs', label: 'সনদভুক্ত ওয়ারিশগণের নামের তালিকা', width: 424, align: 'left' as const },
    { key: 'status', label: 'ম্যাচিং ধরন', width: 150, align: 'center' as const },
  ];

  const encodedPages: EncodedPdfPage[] = [];
  const dateStr = new Date().toLocaleString('bn-BD');
  const footerText =
    'LR Master Ledger · সংযুক্ত ওয়ারিশ সনদ (নং ২০২৬১২১৮৫৪০০০০০০৩) ম্যাচিং প্রতিবেদন';

  let activeCanvas: HTMLCanvasElement | null = null;
  let pageNo = 1;

  try {
    let page = createPageCanvas();
    activeCanvas = page.canvas;
    let ctx = page.ctx;

    const drawMainHeader = (isFirstPage: boolean): number => {
      let y = MARGIN_TOP;

      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'left';
      ctx.fillText('বাংলাদেশ ফরম নং ৫৪৬২ (সংশোধিত)', MARGIN_X, y);

      ctx.textAlign = 'center';
      ctx.fillText(
        'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · ভূমি রেকর্ড ও সংযুক্ত ওয়ারিশ সনদ সমন্বয় প্রতিবেদন',
        PAGE_WIDTH / 2,
        y
      );

      ctx.textAlign = 'right';
      ctx.fillText(
        `রেজিস্টার: সনদ নং ${primaryCert?.certificateNo || '২০২৬১২১৮৫৪০০০০০০৩'}`,
        PAGE_WIDTH - MARGIN_X,
        y
      );
      ctx.textAlign = 'left';
      y += 22;

      ctx.font = `700 23px ${FONT_SANS}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(
        'সংযুক্ত ওয়ারিশান সনদের সাথে ম্যাচকৃত ভূমি রেকর্ডের মাস্টার প্রতিবেদন',
        PAGE_WIDTH / 2,
        y
      );
      y += 30;

      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillStyle = '#1e293b';
      ctx.fillText(
        `মৃত: ${primaryCert?.deceasedName || 'সফর আলী'} (পিতা: ${
          primaryCert?.fatherName || 'মৃত নাজির ওরফে আলী নোয়াজ'
        }, মাতা: ${
          primaryCert?.motherName || 'পরিষ্কারের নেছা'
        }) · গ্রাম: গোয়ালী, ওয়ার্ড: ০৮, ডাকঘর: কাইতলা - ৩৪১৭, নবীনগর, ব্রাহ্মণবাড়িয়া`,
        PAGE_WIDTH / 2,
        y
      );
      ctx.textAlign = 'left';
      y += 24;

      if (isFirstPage) {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 40);
        ctx.strokeRect(MARGIN_X, y, CONTENT_WIDTH, 40);

        ctx.font = `700 13.5px ${FONT_SANS}`;
        ctx.fillStyle = '#0f172a';
        const summaryItems = uploadStats
          ? [
              `উৎস: ${(uploadStats.sourceLabel || 'মাস্টারফাইল').slice(0, 26)}`,
              `মোট আপলোড: ${toBengaliNumber(uploadStats.totalUploadedCount)} টি`,
              `সনদে ম্যাচকৃত: ${toBengaliNumber(matchedList.length)} টি (সনদ: ১টি, ${toBengaliNumber(
                totalHeirsCount
              )} জন ওয়ারিশ)`,
              `ম্যাচকৃত জমি: ${formatAreaBengali(totalMatchedAcre)}`,
            ]
          : [
              `সংযুক্ত সনদ: ${toBengaliNumber(PROVIDED_WARISH_CERTIFICATES.length)} টি (${
                primaryCert?.certificateNo || '২০২৬১২১৮৫৪০০০০০০৩'
              })`,
              `সনদভুক্ত ওয়ারিশ: ${toBengaliNumber(totalHeirsCount)} জন`,
              `ম্যাচকৃত রেকর্ড: ${toBengaliNumber(matchedList.length)} টি`,
              `মোট জমি: ${formatAreaBengali(totalMatchedAcre)} (${toBengaliNumber(
                (totalMatchedAcre * 100).toFixed(2)
              )} শতক)`,
            ];

        const colStep = CONTENT_WIDTH / summaryItems.length;
        summaryItems.forEach((txt, idx) => {
          ctx.fillText(txt, MARGIN_X + idx * colStep + 12, y + 11);
        });

        y += 50;
      } else {
        y += 8;
      }

      return y;
    };

    const drawTableHeader = (y: number): number => {
      const headerHeight = 38;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, headerHeight);

      let x = MARGIN_X;
      ctx.font = `700 13px ${FONT_SANS}`;
      ctx.fillStyle = '#ffffff';

      for (const col of cols) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, col.width, headerHeight);
        ctx.fillText(col.label, x + 8, y + 10);
        x += col.width;
      }

      return y + headerHeight;
    };

    let currentY = drawMainHeader(true);
    currentY = drawTableHeader(currentY);

    const lineHeight = 18;
    const cellPadX = 8;
    const cellPadY = 8;
    const maxY = PAGE_HEIGHT - MARGIN_BOTTOM - 20;

    if (matchedList.length === 0) {
      const emptyBoxH = 88;
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, emptyBoxH);
      ctx.strokeRect(MARGIN_X, currentY, CONTENT_WIDTH, emptyBoxH);

      ctx.font = `700 15px ${FONT_SANS}`;
      ctx.fillStyle = '#78350f';
      ctx.textAlign = 'center';
      ctx.fillText(
        `আপলোডকৃত ফাইলে সংযুক্ত ওয়ারিশান সনদ (নং ${
          primaryCert?.certificateNo || '২০২৬১২১৮৫৪০০০০০০৩'
        } — মৃত সফর আলী)-এর সাথে সরাসরি মিলযুক্ত কোনো রেকর্ড পাওয়া যায়নি।`,
        PAGE_WIDTH / 2,
        currentY + 22
      );
      ctx.font = `500 13.5px ${FONT_SANS}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(
        'সকল বহিরাগত/অমিলকৃত সনদ উপেক্ষা করে শুধুমাত্র সংযুক্ত সনদ (স্ত্রী: আলবরের মা, পুত্র: কামদার আলী ও সিরাজ আলী) অনুযায়ী যাচাই সম্পন্ন হয়েছে।',
        PAGE_WIDTH / 2,
        currentY + 50
      );
      ctx.textAlign = 'left';
      currentY += emptyBoxH;
    } else {
      for (let idx = 0; idx < matchedList.length; idx++) {
        const item = matchedList[idx];
        const { landRecord: rec, matchedCertificate: cert } = item;
        const isDirect =
          item.matchType === 'exact_ancestor' ||
          item.matchType === 'heir_match' ||
          item.matchType === 'lineage_chain';

        const heirsCompactText = cert.heirs
          .map((h) => `${h.sl}. ${h.name} (${h.relation}, ${h.status})`)
          .join(' | ');

        const cellTexts: Record<string, string> = {
          sl: toBengaliNumber(idx + 1),
          mouza: `মৌজা: ${rec.mouza || '—'}\nজে.এল: ${rec.jlNo || '—'} | জরিপ: ${
            rec.surveyType || '—'
          }\n${rec.upazila || '—'}, ${rec.district || '—'}`,
          khatianDag: `খতিয়ান: ${rec.khatianNo || '—'}\nদাগ নং: ${rec.dagNo || '—'}`,
          owner: rec.ownerDetails || '—',
          area: `পরিমাণ: ${rec.area || '—'}\nশ্রেণি: ${rec.landClass || '—'} | হিস্যা: ${
            rec.share || '—'
          }\nওয়ারিশ গড়: ${item.allocatedAreaPerLivingHeir}`,
          ancestor: `সনদ: ${cert.certificateNo}\nমৃত: ${cert.deceasedName}\nপিতা: ${cert.fatherName}\nমাতা: ${cert.motherName}`,
          heirs: `মোট ওয়ারিশ: ${toBengaliNumber(cert.heirs.length)} জন (মৃত: ${toBengaliNumber(
            item.deceasedHeirsCount
          )} জন)\n${heirsCompactText}`,
          status: `${isDirect ? 'সরাসরি বংশক্রম ম্যাচ' : 'সংযুক্ত সনদ সমন্বিত'}\n(${
            item.matchedPersonName
          })`,
        };

        ctx.font = `500 13px ${FONT_SANS}`;
        const wrappedCells: Record<string, string[]> = {};
        let maxLines = 1;

        for (const col of cols) {
          const lines = wrapText(ctx, cellTexts[col.key], col.width - cellPadX * 2);
          wrappedCells[col.key] = lines;
          if (lines.length > maxLines) {
            maxLines = lines.length;
          }
        }

        const rowHeight = Math.max(maxLines * lineHeight + cellPadY * 2, 42);

        if (currentY + rowHeight > maxY) {
          encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
          page = createPageCanvas();
          activeCanvas = page.canvas;
          ctx = page.ctx;
          currentY = drawMainHeader(false);
          currentY = drawTableHeader(currentY);
        }

        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, rowHeight);

        let x = MARGIN_X;
        for (const col of cols) {
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, currentY, col.width, rowHeight);

          const lines = wrappedCells[col.key];
          ctx.font =
            col.key === 'sl' || col.key === 'khatianDag'
              ? `700 13px ${FONT_SANS}`
              : `500 13px ${FONT_SANS}`;
          ctx.fillStyle = '#0f172a';

          lines.forEach((line, lineIdx) => {
            ctx.fillText(line, x + cellPadX, currentY + cellPadY + lineIdx * lineHeight);
          });

          x += col.width;
        }

        currentY += rowHeight;
      }
    }

    const sigHeight = 85;
    if (currentY + sigHeight > maxY) {
      encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
      page = createPageCanvas();
      activeCanvas = page.canvas;
      ctx = page.ctx;
      currentY = drawMainHeader(false) + 20;
    } else {
      currentY += 32;
    }

    const sigCols = [
      'ওয়ারিশ ও রেকর্ড সমন্বয়কারী',
      'কানুনগো / যাচাইকারী কর্মকর্তা',
      'সহকারী কমিশনার (ভূমি) / কর্তৃপক্ষ',
    ];
    const sigWidth = CONTENT_WIDTH / 3;
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;

    sigCols.forEach((label, i) => {
      const centerX = MARGIN_X + i * sigWidth + sigWidth / 2;
      ctx.beginPath();
      ctx.moveTo(centerX - 110, currentY + 30);
      ctx.lineTo(centerX + 110, currentY + 30);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillText(label, centerX, currentY + 38);
    });
    ctx.textAlign = 'left';

    encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
    activeCanvas = null;

    const pdfBlob = buildPdfBlobFromEncodedPages(encodedPages);
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerPdfDownload(pdfBlob, `${fileNamePrefix}_${dateTag}.pdf`);
  } finally {
    if (activeCanvas) {
      activeCanvas.width = 0;
      activeCanvas.height = 0;
    }
  }
}

/**
 * Automatic internal workflow report generator triggered immediately upon land record masterfile upload.
 * Strictly matches ONLY against the attached Warish certificate (20261218540000003) and produces a downloadable PDF.
 */
export async function downloadAutoUploadMatchReportPdf(
  uploadedRecords: LandRecord[],
  strictMatchedList: MatchedInheritanceRecord[],
  sourceLabel = 'Uploaded_Masterfile'
): Promise<void> {
  const cleanSource = sourceLabel.replace(/[^\w.\-\u0980-\u09FF]+/g, '_').slice(0, 32);
  await downloadMatchedInheritancePdf(
    strictMatchedList,
    `LR_Auto_Matched_Report_${cleanSource || 'Upload'}`,
    {
      totalUploadedCount: uploadedRecords.length,
      sourceLabel,
    }
  );
}

/**
 * Generates and directly downloads Mouza-wise Land Record Tables as a multi-page A4 Landscape PDF.
 */
export async function downloadMouzaLandRecordsPdf(
  records: LandRecord[],
  columns: DynamicColumn[],
  scopeName = 'All_Mouzas'
): Promise<void> {
  await ensureFontsLoaded();

  const rawVisibleCols = columns.filter((c) => c.visible).sort((a, b) => a.order - b.order);
  const visibleCols =
    rawVisibleCols.length > 0
      ? rawVisibleCols
      : [
          { id: 'slNo', label: 'ক্রমিক', visible: true, order: 1, width: 65, type: 'number' as const },
          { id: 'mouza', label: 'মৌজা', visible: true, order: 2, width: 150, type: 'text' as const },
          { id: 'khatianNo', label: 'খতিয়ান', visible: true, order: 3, width: 110, type: 'text' as const },
          { id: 'dagNo', label: 'দাগ নং', visible: true, order: 4, width: 110, type: 'text' as const },
          { id: 'ownerDetails', label: 'মালিকের বিবরণ', visible: true, order: 5, width: 320, type: 'text' as const },
          { id: 'area', label: 'জমির পরিমাণ', visible: true, order: 6, width: 150, type: 'text' as const },
        ];

  const totalWeight = visibleCols.reduce((sum, c) => sum + (c.width || 130), 0) || 1;
  const scaledCols = visibleCols.map((c) => ({
    ...c,
    pixelWidth: Math.max(Math.floor(((c.width || 130) / totalWeight) * CONTENT_WIDTH), 65),
  }));
  const usedWidth = scaledCols.reduce((sum, c) => sum + c.pixelWidth, 0);
  if (scaledCols.length > 0) {
    scaledCols[scaledCols.length - 1].pixelWidth += CONTENT_WIDTH - usedWidth;
  }

  const mouzaGroups = new Map<string, LandRecord[]>();
  for (const r of records) {
    const key = `${r.upazila || '—'}__${r.mouza || '—'}__${r.jlNo || '—'}`;
    if (!mouzaGroups.has(key)) {
      mouzaGroups.set(key, []);
    }
    mouzaGroups.get(key)!.push(r);
  }

  const encodedPages: EncodedPdfPage[] = [];
  const dateStr = new Date().toLocaleString('bn-BD');
  const footerText = 'LR Master Ledger & Inventory Studio · মৌজাভিত্তিক মাস্টার পিডিএফ রিপোর্ট';
  let activeCanvas: HTMLCanvasElement | null = null;
  let pageNo = 1;

  try {
    let page = createPageCanvas();
    activeCanvas = page.canvas;
    let ctx = page.ctx;

    const totalAcreAll = records.reduce((s, r) => s + parseAcreValue(r.area), 0);

    const drawReportHeader = (isFirst: boolean): number => {
      let y = MARGIN_TOP;
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.fillStyle = '#475569';
      ctx.fillText('বাংলাদেশ ফরম নং ৫৪৬২ (সংশোধিত)', MARGIN_X, y);
      ctx.textAlign = 'center';
      ctx.fillText(
        'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার · ভূমি রেকর্ড ও জরিপ অধিদপ্তর',
        PAGE_WIDTH / 2,
        y
      );
      ctx.textAlign = 'right';
      ctx.fillText('মৌজাভিত্তিক মাস্টার খতিয়ান ও দাগ লেজার', PAGE_WIDTH - MARGIN_X, y);
      ctx.textAlign = 'left';
      y += 22;

      ctx.font = `700 23px ${FONT_SANS}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(
        'মৌজাভিত্তিক মাস্টার ল্যান্ড রেকর্ড ও খতিয়ান-দাগ ইনভেন্টরি লেজার (Mouza-Best PDF)',
        PAGE_WIDTH / 2,
        y
      );
      ctx.textAlign = 'left';
      y += 30;

      if (isFirst) {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 34);
        ctx.strokeRect(MARGIN_X, y, CONTENT_WIDTH, 34);

        ctx.font = `700 13px ${FONT_SANS}`;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(
          `মোট মৌজা: ${toBengaliNumber(mouzaGroups.size)} টি   |   মোট রেকর্ড: ${toBengaliNumber(
            records.length
          )} টি (১০০% অন্তর্ভুক্ত)   |   সর্বমোট জমি: ${formatAreaBengali(totalAcreAll)}`,
          MARGIN_X + 14,
          y + 8
        );
        y += 44;
      } else {
        y += 6;
      }

      return y;
    };

    let currentY = drawReportHeader(true);
    const maxY = PAGE_HEIGHT - MARGIN_BOTTOM - 16;
    const lineHeight = 18;
    const padX = 7;
    const padY = 7;

    if (mouzaGroups.size === 0) {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#64748b';
      ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, 64);
      ctx.strokeRect(MARGIN_X, currentY, CONTENT_WIDTH, 64);
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'center';
      ctx.fillText('এই পরিসরে কোনো ভূমি রেকর্ড পাওয়া যায়নি।', PAGE_WIDTH / 2, currentY + 22);
      ctx.textAlign = 'left';
    } else {
      let mouzaIndex = 0;
      for (const [, mouzaRecords] of mouzaGroups.entries()) {
        mouzaIndex++;
        const sample = mouzaRecords[0];
        const mouzaAcre = mouzaRecords.reduce((s, r) => s + parseAcreValue(r.area), 0);

        if (currentY + 120 > maxY) {
          encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
          page = createPageCanvas();
          activeCanvas = page.canvas;
          ctx = page.ctx;
          currentY = drawReportHeader(false);
        }

        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, 34);
        ctx.strokeRect(MARGIN_X, currentY, CONTENT_WIDTH, 34);

        ctx.font = `700 15px ${FONT_SANS}`;
        ctx.fillStyle = '#0f172a';
        ctx.fillText(
          `মৌজা টেবিল #${toBengaliNumber(mouzaIndex)}: মৌজা ${sample.mouza} (জে.এল. নং ${
            sample.jlNo
          }) · উপজেলা: ${sample.upazila} · জেলা: ${sample.district} · মোট রেকর্ড: ${toBengaliNumber(
            mouzaRecords.length
          )} টি (${formatAreaBengali(mouzaAcre)})`,
          MARGIN_X + 12,
          currentY + 8
        );
        currentY += 34;

        const drawColsHeader = (y: number): number => {
          const h = 34;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, h);
          let x = MARGIN_X;
          ctx.font = `700 12px ${FONT_SANS}`;
          ctx.fillStyle = '#ffffff';
          for (const col of scaledCols) {
            ctx.strokeStyle = '#334155';
            ctx.strokeRect(x, y, col.pixelWidth, h);
            ctx.fillText(col.label, x + padX, y + 8);
            x += col.pixelWidth;
          }
          return y + h;
        };

        currentY = drawColsHeader(currentY);

        for (let rIdx = 0; rIdx < mouzaRecords.length; rIdx++) {
          const rec = mouzaRecords[rIdx];
          ctx.font = `500 12.5px ${FONT_SANS}`;

          const wrappedByCol: Record<string, string[]> = {};
          let maxLines = 1;

          for (const col of scaledCols) {
            let cellVal = '';
            if (col.id === 'slNo') cellVal = toBengaliNumber(rIdx + 1);
            else if (col.id === 'mouza') cellVal = `${rec.mouza} (JL ${rec.jlNo})`;
            else if (col.id in rec) cellVal = String((rec as any)[col.id] || '—');
            else if (rec.extraAttributes && col.id in rec.extraAttributes)
              cellVal = String(rec.extraAttributes[col.id] || '—');
            else cellVal = '—';

            const lines = wrapText(ctx, cellVal, col.pixelWidth - padX * 2);
            wrappedByCol[col.id] = lines;
            if (lines.length > maxLines) maxLines = lines.length;
          }

          const rowH = Math.max(maxLines * lineHeight + padY * 2, 34);

          if (currentY + rowH > maxY) {
            encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
            page = createPageCanvas();
            activeCanvas = page.canvas;
            ctx = page.ctx;
            currentY = drawReportHeader(false);
            currentY = drawColsHeader(currentY);
          }

          ctx.fillStyle = rIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
          ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, rowH);

          let x = MARGIN_X;
          for (const col of scaledCols) {
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 1;
            ctx.strokeRect(x, currentY, col.pixelWidth, rowH);

            ctx.fillStyle = '#0f172a';
            ctx.font =
              col.id === 'khatianNo' || col.id === 'dagNo'
                ? `700 12.5px ${FONT_SANS}`
                : `500 12.5px ${FONT_SANS}`;

            wrappedByCol[col.id].forEach((line, lIdx) => {
              ctx.fillText(line, x + padX, currentY + padY + lIdx * lineHeight);
            });
            x += col.pixelWidth;
          }

          currentY += rowH;
        }

        currentY += 20;
      }
    }

    encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
    activeCanvas = null;

    const pdfBlob = buildPdfBlobFromEncodedPages(encodedPages);
    const dateTag = new Date().toISOString().slice(0, 10);
    const cleanScope = scopeName.replace(/\s+/g, '_');
    triggerPdfDownload(pdfBlob, `LR_Mouza_Ledger_${cleanScope}_${dateTag}.pdf`);
  } finally {
    if (activeCanvas) {
      activeCanvas.width = 0;
      activeCanvas.height = 0;
    }
  }
}

/**
 * Generates and directly downloads any Forensic Audit Report (Reports 1–10) as a multi-page A4 Landscape PDF
 * retaining all Evidence IDs, source references, and forensic classifications.
 */
export async function downloadForensicReportTablePdf(params: {
  reportTitle: string;
  reportSubtitle: string;
  headers: { key: string; label: string; width: number }[];
  rows: Record<string, string>[];
  fileNamePrefix: string;
}): Promise<void> {
  await ensureFontsLoaded();

  const { reportTitle, reportSubtitle, headers, rows, fileNamePrefix } = params;
  const safeHeaders =
    headers.length > 0 ? headers : [{ key: 'summary', label: 'বিবরণ', width: CONTENT_WIDTH }];
  const totalRequestedWidth = safeHeaders.reduce((s, h) => s + (h.width || 120), 0) || 1;
  const scaledHeaders = safeHeaders.map((h) => ({
    ...h,
    pixelWidth: Math.max(Math.floor(((h.width || 120) / totalRequestedWidth) * CONTENT_WIDTH), 60),
  }));
  const sumW = scaledHeaders.reduce((s, h) => s + h.pixelWidth, 0);
  if (scaledHeaders.length > 0) {
    scaledHeaders[scaledHeaders.length - 1].pixelWidth += CONTENT_WIDTH - sumW;
  }

  const encodedPages: EncodedPdfPage[] = [];
  const dateStr = new Date().toLocaleString('bn-BD');
  const footerText =
    'LR Master Ledger & Forensic Audit Engine · Evidence-Linked Forensic Report (Traceable)';
  let activeCanvas: HTMLCanvasElement | null = null;
  let pageNo = 1;

  try {
    let page = createPageCanvas();
    activeCanvas = page.canvas;
    let ctx = page.ctx;

    const drawHeader = (isFirst: boolean): number => {
      let y = MARGIN_TOP;
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.fillStyle = '#475569';
      ctx.fillText(
        'BANGLADESH HISTORICAL LAND RECORD FORENSIC MATCHING & GENEALOGY ENGINE',
        MARGIN_X,
        y
      );
      ctx.textAlign = 'right';
      ctx.fillText(
        'বংশধারা নোঙর: রোশন আলী → আলী নেওয়াজ → সফর আলী → কামদার আলী ও সিরাজ আলী',
        PAGE_WIDTH - MARGIN_X,
        y
      );
      ctx.textAlign = 'left';
      y += 22;

      ctx.font = `700 21px ${FONT_SANS}`;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(reportTitle, MARGIN_X, y);
      y += 28;

      if (isFirst) {
        ctx.font = `500 13.5px ${FONT_SANS}`;
        ctx.fillStyle = '#334155';
        ctx.fillText(reportSubtitle, MARGIN_X, y);
        y += 24;
      }

      const thHeight = 36;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, thHeight);
      let x = MARGIN_X;
      ctx.font = `700 12.5px ${FONT_SANS}`;
      ctx.fillStyle = '#ffffff';
      for (const h of scaledHeaders) {
        ctx.strokeStyle = '#334155';
        ctx.strokeRect(x, y, h.pixelWidth, thHeight);
        ctx.fillText(h.label, x + 7, y + 9);
        x += h.pixelWidth;
      }
      return y + thHeight;
    };

    let currentY = drawHeader(true);
    const maxY = PAGE_HEIGHT - MARGIN_BOTTOM - 18;
    const lineHeight = 18;
    const padX = 7;
    const padY = 7;

    if (rows.length === 0) {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#64748b';
      ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, 56);
      ctx.strokeRect(MARGIN_X, currentY, CONTENT_WIDTH, 56);
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'center';
      ctx.fillText('এই প্রতিবেদনে প্রদর্শনের মতো কোনো সারি পাওয়া যায়নি।', PAGE_WIDTH / 2, currentY + 18);
      ctx.textAlign = 'left';
    } else {
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        ctx.font = `500 12.5px ${FONT_SANS}`;
        const wrapped: Record<string, string[]> = {};
        let maxLines = 1;

        for (const h of scaledHeaders) {
          const val = String(row[h.key] ?? '—');
          const lines = wrapText(ctx, val, h.pixelWidth - padX * 2);
          wrapped[h.key] = lines;
          if (lines.length > maxLines) maxLines = lines.length;
        }

        const rowH = Math.max(maxLines * lineHeight + padY * 2, 34);
        if (currentY + rowH > maxY) {
          encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
          page = createPageCanvas();
          activeCanvas = page.canvas;
          ctx = page.ctx;
          currentY = drawHeader(false);
        }

        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#f8fafc';
        ctx.fillRect(MARGIN_X, currentY, CONTENT_WIDTH, rowH);

        let x = MARGIN_X;
        for (const h of scaledHeaders) {
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, currentY, h.pixelWidth, rowH);

          ctx.fillStyle = '#0f172a';
          ctx.font = `500 12.5px ${FONT_SANS}`;
          wrapped[h.key].forEach((line, lIdx) => {
            ctx.fillText(line, x + padX, currentY + padY + lIdx * lineHeight);
          });
          x += h.pixelWidth;
        }

        currentY += rowH;
      }
    }

    encodedPages.push(finalizeCanvasPage(page.canvas, footerText, pageNo++, dateStr));
    activeCanvas = null;

    const pdfBlob = buildPdfBlobFromEncodedPages(encodedPages);
    const dateTag = new Date().toISOString().slice(0, 10);
    triggerPdfDownload(pdfBlob, `${fileNamePrefix}_${dateTag}.pdf`);
  } finally {
    if (activeCanvas) {
      activeCanvas.width = 0;
      activeCanvas.height = 0;
    }
  }
}


