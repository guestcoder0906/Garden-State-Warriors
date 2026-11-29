export const VERIFIED_SPREADSHEET_ID = '1-qP7fgEI1mvwjE8cplR9_Rn-9tnHFaBP3beH6ETZC7s';
export const VERIFIED_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbyT9GLf7EcrsnEZZVlHDG__39w5g3R9CAXfWsunnJ7uxH2xtk7dg2fjKmaQRlm6weBFgw/exec';

export const EXACT_SHEET_HEADERS = [
  'Last Name',
  'First Name',
  'Jersey Number',
  'Position',
  'RosterTab',
  'Military Branch',
  'Military Rank',
  'Service Era',
  'Hometown',
  'Role Badge',
  'JerseyPhotoUrl',
  'MilitaryPhotoUrl',
  'Bio',
  'WhatWarriorMeans',
  'MediaUrlsCsv',
  'PreferredContact',
  'QuestionsInfo',
  'Experience',
  'Phone',
  'Email',
  'Profile Picture',
] as const;

export interface PlayerMediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  caption: string;
  placeholderInstruction?: string;
}

export interface PlayerProfile {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  jerseyNumber: string;
  position: string;
  branch: string;
  rank: string;
  tierTab: string;
  yearsOfService: string;
  hometown?: string;
  roleBadge?: 'Captain' | 'Alternate Captain' | 'Player' | 'None';
  shortCaption: string;
  bio: string;
  whatWarriorsMeans: string;
  preferredContact?: string;
  questionsInfo?: string;
  experience?: string;
  phone?: string;
  email?: string;
  isTestimonyFeatured?: boolean;
  jerseyPhotoUrl?: string;
  profilePictureUrl?: string;
  militaryPhotoUrl?: string;
  jerseyPhotoPlaceholder: string;
  militaryPhotoPlaceholder: string;
  mediaGallery: PlayerMediaItem[];
  isPlaceholder?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  category: 'Board' | 'Coach';
  branchOrBackground?: string;
  rank?: string;
  serviceEra?: string;
  hometown?: string;
  whatWarriorMeans?: string;
  caption: string;
  photoUrl?: string;
  militaryPhotoUrl?: string;
  mediaGallery?: PlayerMediaItem[];
  photoPlaceholder: string;
  isPlaceholder?: boolean;
}

export interface FanItem {
  id: string;
  title: string;
  category: 'Family' | 'Friends' | 'Pets';
  roleLabel?: string;
  relatedPlayer?: string;
  caption: string;
  photoUrl?: string;
  photoPlaceholder: string;
}

export interface SponsorItem {
  id: string;
  name: string;
  tier: string;
  description: string;
  message?: string;
  website?: string;
  logoUrl?: string;
  placeholderNote: string;
}

export interface ClubEvent {
  id: string;
  title: string;
  date: string;
  time?: string;
  location: string;
  category: string;
  description: string;
  imageUrl?: string;
  placeholderBanner: string;
  externalUrl?: string;
  status?: string;
  isPast?: boolean;
  archivedAt?: string;
  isPlaceholder?: boolean;
}

export interface HomeSlide {
  id: string;
  title: string;
  caption: string;
  imageUrl?: string;
  tag?: string;
  dateLabel?: string;
}

/**
 * Extracts a clean Google Spreadsheet ID from either a full Google Sheets URL or a raw ID string.
 */
export function extractSpreadsheetId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}

/**
 * Formats a standardized missing-media or missing-info instruction string:
 * [Replace with (name of info and instructions to get it) - (media type)]
 */
export function formatReplaceTag(infoAndInstructions: string, mediaType: string): string {
  const cleanInfo = infoAndInstructions.trim();
  const cleanType = mediaType.trim();
  return `[Replace with ${cleanInfo} - ${cleanType}]`;
}

/**
 * Normalizes a header string by lowercasing and stripping spaces/underscores
 * so "Last Name" and "LastName", or "WhatWarriorMeans" and "WhatWarriorsMeans" match identically.
 */
function normalizeHeaderKey(header: string): string {
  return String(header || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/**
 * Cleans a raw cell value from Google Sheets or Apps Script.
 * Any empty string, "--", "—", or internal "[Replace with ...]" placeholder tag is treated as empty ('')
 * while preserving user-entered text in Google Sheets (such as "[Bio Inserted Here]" or "[Insert Name]").
 */
export function cleanSheetCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (!str || str === '--' || str === '—' || str === 'CellImage') return '';
  if (/^\[replace with\b.*\]$/i.test(str)) return '';
  return str;
}

/**
 * Normalizes any image cell value from Google Sheets:
 * - Extracts the URL inside `=IMAGE("https://...")` formulas if present
 * - Converts Google Drive sharing links (`drive.google.com/file/d/ID/view`, `drive.google.com/open?id=ID`, `drive.google.com/uc?id=ID`)
 *   into direct embeddable `https://lh3.googleusercontent.com/d/ID` image URLs
 * - Preserves Firebase Storage URLs, `lh3.googleusercontent.com` in-cell/Google Photos URLs, `data:image/...` URLs, and standard URLs
 */
/**
 * Unwraps Google Sheets `=HYPERLINK("https://...", "Label")` formulas or Markdown `[Label](https://...)`
 * links into their underlying URL string when a cell represents a direct URL field.
 */
export function unwrapHyperlinkOrMarkdownUrl(val: unknown): string {
  const cleaned = cleanSheetCell(val);
  if (!cleaned) return '';

  const hlMatch = cleaned.match(
    /^=\s*HYPERLINK\s*\(\s*["']([^"']+)["'](?:\s*[,;]\s*["']([^"']*)["'])?\s*\)$/i
  );
  if (hlMatch && hlMatch[1]) {
    return hlMatch[1].trim();
  }

  const mdMatch = cleaned.match(/^\[([^\]]*)\]\(<?([^>\s]+)>?\)$/);
  if (mdMatch && mdMatch[2]) {
    return mdMatch[2].trim();
  }

  return cleaned;
}

/**
 * Strips Markdown and Google Sheets hyperlink wrappers to plain readable text for matching and search.
 */
function stripMarkdownSyntax(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(
      /=\s*HYPERLINK\s*\(\s*["']([^"']+)["']\s*[,;]\s*["']([^"']*)["']\s*\)/gi,
      (_m, u, l) => (l || u || '').trim()
    )
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/^```[^\n]*\n?|```$/g, ''))
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*\*|___)(.*?)\1/g, '$2')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\\([\\`*_{}[\]()#+\-.!~|])/g, '$1')
    .trim();
}

function normalizeForSyncMatch(raw?: string | null): string {
  return stripMarkdownSyntax(raw).toLowerCase().replace(/\s+/g, ' ').trim();
}

function preferRichSheetText(
  gVal?: string,
  aVal?: string,
  hasLiveAppsScript = false
): string {
  const gTrim = (gVal || '').trim();
  const aTrim = (aVal || '').trim();
  if (!aTrim) return gTrim;
  if (!gTrim) {
    return hasLiveAppsScript ? aTrim : '';
  }
  if (aTrim === gTrim) return aTrim;

  // When stripped display text matches live gviz, preserve Apps Script's rich hyperlinks & Markdown
  if (normalizeForSyncMatch(aTrim) === normalizeForSyncMatch(gTrim)) {
    return aTrim;
  }

  return gTrim;
}

function preferResolvedUrl(
  gVal?: string,
  aVal?: string,
  hasLiveAppsScript = false
): string | undefined {
  const gClean = unwrapHyperlinkOrMarkdownUrl(gVal);
  const aClean = unwrapHyperlinkOrMarkdownUrl(aVal);
  if (!aClean) return gClean || undefined;
  if (!gClean) {
    return hasLiveAppsScript ? aClean : undefined;
  }

  const aLooksValid =
    isValidWebsiteUrl(aClean) || /^(https?:\/\/|mailto:|tel:|\/)/i.test(aClean);
  const gLooksValid =
    isValidWebsiteUrl(gClean) || /^(https?:\/\/|mailto:|tel:|\/)/i.test(gClean);

  if (aLooksValid && !gLooksValid) return aClean;
  if (gLooksValid && !aLooksValid) return gClean;
  if (hasLiveAppsScript && aLooksValid) return aClean;
  return aLooksValid ? aClean : gClean;
}

export function normalizeSheetImageUrl(val: unknown): string {
  const cleaned = unwrapHyperlinkOrMarkdownUrl(val);
  if (!cleaned) return '';

  // 1. Unwrap =IMAGE("https://...") formula if present
  const formulaMatch = cleaned.match(/^=\s*IMAGE\s*\(\s*["']([^"']+)["']/i);
  const candidate = formulaMatch && formulaMatch[1] ? formulaMatch[1].trim() : cleaned;
  if (!candidate || candidate === 'CellImage') return '';

  // 2. Reject local-only blob:, base64 data:image strings, or non-URL placeholder notes from sheet cells
  if (
    candidate.startsWith('blob:') ||
    candidate.startsWith('data:image/') ||
    candidate.startsWith('[') ||
    candidate.endsWith(']')
  ) {
    return '';
  }

  // 3. Normalize permanent Firebase server asset URLs (/api/firebase-image?id=<assetId> or /documents/sponsor_assets/<assetId>)
  const fbApiMatch = candidate.match(/\/api\/firebase-image\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i);
  const fbDocMatch = candidate.match(/\/documents\/sponsor_assets\/([a-zA-Z0-9_-]+)/i);
  const fbAssetId = fbApiMatch?.[1] || fbDocMatch?.[1];
  if (fbAssetId) {
    const origin =
      typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
    return `${origin}/api/firebase-image?id=${encodeURIComponent(fbAssetId)}`;
  }

  // 4. Convert Google Drive file sharing links to direct embeddable image URLs
  const driveFileMatch = candidate.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (driveFileMatch && driveFileMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveFileMatch[1]}`;
  }
  const driveIdParamMatch = candidate.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (driveIdParamMatch && driveIdParamMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveIdParamMatch[1]}`;
  }

  // 5. Optimize huge Google Sheets in-cell image URLs (=s2048 -> =s900) for fast page loading
  if (/^https:\/\/docs\.google\.com\/sheets-images-rt\//i.test(candidate)) {
    return candidate.replace(/=s(\d+)(\?|$)/i, (_match, sizeStr, suffix) => {
      const size = Number(sizeStr);
      return Number.isFinite(size) && size > 900 ? `=s900${suffix}` : `=s${sizeStr}${suffix}`;
    });
  }

  return candidate;
}

/**
 * Splits a MediaUrlsCsv cell that may contain either:
 * - A single in-cell image URL / Google Photos URL / `data:image/...` URL, OR
 * - Multiple comma-separated image/video URLs
 */
export function splitMediaUrlsCell(rawMedia: unknown): string[] {
  const cleaned = cleanSheetCell(rawMedia);
  if (!cleaned) return [];
  if (cleaned.startsWith('data:image/')) {
    return [cleaned];
  }
  if (/^=\s*IMAGE\s*\(/i.test(cleaned)) {
    const single = normalizeSheetImageUrl(cleaned);
    return single ? [single] : [];
  }
  return cleaned
    .split(',')
    .map((u) => normalizeSheetImageUrl(u))
    .filter(Boolean);
}

/**
 * Parses a 2D string array from a Google Sheet tab into PlayerProfile objects.
 * Matches the user's exact 15-column sheet format:
 * Last Name | First Name | Jersey Number | Position | RosterTab | Military Branch | Military Rank | Service Era | Hometown | Role Badge | JerseyPhotoUrl | MilitaryPhotoUrl | Bio | WhatWarriorMeans | MediaUrlsCsv
 *
 * Empty cells remain empty ('') so their corresponding UI elements are not rendered while empty.
 */
export function parseSheetRowsToPlayers(
  rows: string[][],
  defaultTabName = ''
): PlayerProfile[] {
  if (!rows || rows.length < 2) return [];
  const normHeaders = rows[0].map(normalizeHeaderKey);

  const findCol = (exactKeys: string[], partialKeys: string[]) => {
    const exactIdx = normHeaders.findIndex((h) => exactKeys.includes(h));
    if (exactIdx >= 0) return exactIdx;
    return normHeaders.findIndex((h) => partialKeys.some((k) => h.includes(k)));
  };

  const idxVerified = findCol(['verified', 'approved'], ['verified', 'approved']);
  const idxLastName = findCol(['lastname', 'last'], ['lastname']);
  const idxFirstName = findCol(['firstname', 'first'], ['firstname']);
  const idxFullName = findCol(['name', 'fullname', 'playername'], ['player']);
  const idxJersey = findCol(['jerseynumber', 'jersey', 'number', '#'], ['jersey', 'number']);
  const idxPos = findCol(['position', 'pos'], ['position', 'pos']);
  const idxRosterTab = findCol(['rostertab', 'tier', 'tab', 'division'], ['rostertab', 'tier', 'tab']);
  const idxBranch = findCol(['militarybranch', 'branch', 'servicebranch'], ['branch', 'service']);
  const idxRank = findCol(['militaryrank', 'rank', 'grade'], ['rank', 'grade']);
  const idxEra = findCol(['serviceera', 'era', 'yearsofservice', 'years'], ['serviceera', 'era', 'years']);
  const idxHometown = findCol(['hometown', 'city', 'town'], ['hometown', 'town']);
  const idxRole = findCol(['rolebadge', 'role', 'badge', 'captain'], ['role', 'badge', 'captain']);
  const idxJerseyPhoto = findCol(['jerseyphotourl', 'jerseyphoto'], ['jerseyphoto']);
  const idxProfilePicture = findCol(
    ['profilepicture', 'profilephotourl', 'profilephoto', 'headshot', 'portrait'],
    ['profilepicture', 'profilephoto', 'headshot', 'portrait']
  );
  const idxMilitaryPhoto = findCol(['militaryphotourl', 'militaryphoto', 'servicephoto'], ['militaryphoto', 'servicephoto']);
  const idxBio = findCol(['bio', 'biography'], ['bio', 'history']);
  const idxMeaning = findCol(
    ['whatwarriormeans', 'whatwarriorsmeans', 'testimony', 'meaning'],
    ['warriormeans', 'warriorsmeans', 'meaning', 'testimony', 'quote']
  );
  const idxMedia = findCol(['mediaurlscsv', 'mediaurls', 'media'], ['media', 'gallery']);
  const idxPreferredContact = findCol(
    ['preferredcontact', 'preferredmethodofcontact', 'contactmethod'],
    ['preferredcontact', 'contactmethod']
  );
  const idxQuestionsInfo = findCol(
    ['questionsinfo', 'additionalquestionsinfo', 'questions', 'additionalinfo'],
    ['questionsinfo', 'additionalquestions']
  );
  const idxExperience = findCol(
    ['experience', 'hockeyexperience'],
    ['experience', 'hockey']
  );
  const idxPhone = findCol(
    ['phone', 'phonenumber', 'contactphone'],
    ['phone', 'telephone']
  );
  const idxEmail = findCol(
    ['email', 'emailaddress', 'contactemail'],
    ['email', 'mail']
  );

  const isGenericSheetName = (name: string) =>
    !name ||
    /^(sheet\d*|roster|garden state warriors roster|veterans roster|players|become warrior|become a warrior|becomewarrior)$/i.test(
      name.trim()
    );

  const players: PlayerProfile[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !cleanSheetCell(cell))) continue;

    // If a Verified column exists (e.g. in the "Become Warrior" tab), only include rows where Verified is checked (TRUE)
    if (idxVerified >= 0) {
      if (!isSheetCheckmarkTrue(row[idxVerified])) {
        continue;
      }
    }

    const getCell = (idx: number) =>
      idx >= 0 && row[idx] !== undefined ? cleanSheetCell(row[idx]) : '';

    // Skip rows that are explicitly marked as Board, Coach, Events, Fans, or Sponsors in RosterTab
    const rawRosterTab = getCell(idxRosterTab);
    const rawRoleBadge = getCell(idxRole);
    if (
      /^(board|staff|coach|coaches|event|events|schedule|fan|fans|sponsor|sponsors)$/i.test(
        rawRosterTab
      )
    ) {
      continue;
    }

    const firstName = getCell(idxFirstName);
    const lastName = getCell(idxLastName);
    const explicitFull =
      idxFullName >= 0 && idxFullName !== idxFirstName && idxFullName !== idxLastName
        ? getCell(idxFullName)
        : '';

    let displayName = '';
    if (firstName && lastName) {
      displayName = `${firstName} ${lastName}`;
    } else if (firstName || lastName) {
      displayName = firstName || lastName;
    } else if (explicitFull) {
      displayName = explicitFull;
    }

    const jerseyNumber = getCell(idxJersey);
    const position = getCell(idxPos);
    const branch = getCell(idxBranch);
    const rank = getCell(idxRank);
    const fallbackTab = isGenericSheetName(defaultTabName) ? '' : defaultTabName.trim();
    const rawTier = rawRosterTab || fallbackTab;
    const yearsOfService = getCell(idxEra);
    const hometown = getCell(idxHometown);
    const rawBio = getCell(idxBio);
    const rawMeaning = getCell(idxMeaning);
    const jerseyPhotoUrl = normalizeSheetImageUrl(getCell(idxJerseyPhoto)) || undefined;
    const profilePictureUrl = normalizeSheetImageUrl(getCell(idxProfilePicture)) || undefined;
    const militaryPhotoUrl = normalizeSheetImageUrl(getCell(idxMilitaryPhoto)) || undefined;
    const rawMedia = getCell(idxMedia);
    const preferredContact = getCell(idxPreferredContact) || undefined;
    const questionsInfo = getCell(idxQuestionsInfo) || undefined;
    const experience = getCell(idxExperience) || undefined;
    const phone = getCell(idxPhone) || undefined;
    const email = getCell(idxEmail) || undefined;

    let tierTab = rawTier;
    if (/^captain/i.test(rawTier)) {
      tierTab = 'Captains';
    } else if (/^alpha/i.test(rawTier)) {
      tierTab = 'Alpha';
    } else if (/^bravo/i.test(rawTier)) {
      tierTab = 'Bravo';
    } else if (/^charlie/i.test(rawTier)) {
      tierTab = 'Charlie';
    }

    let roleBadge: PlayerProfile['roleBadge'] = 'None';
    if (/alternate|\ba\b/i.test(rawRoleBadge)) {
      roleBadge = 'Alternate Captain';
    } else if (/captain|\bc\b/i.test(rawRoleBadge) || /^captains$/i.test(defaultTabName)) {
      roleBadge = 'Captain';
    } else if (rawRoleBadge) {
      roleBadge = 'Player';
    }

    const shortParts = [
      rank,
      branch,
      jerseyNumber ? `#${jerseyNumber}` : '',
      position,
      hometown,
    ].filter(Boolean);

    const shortCaption = shortParts.join(' · ');
    const bio = rawBio;
    const whatWarriorsMeans = rawMeaning;

    const mediaUrls = splitMediaUrlsCell(rawMedia);

    const mediaGallery: PlayerMediaItem[] = mediaUrls.map((url, idx) => ({
      id: `sheet-media-${i}-${idx}`,
      type: /\.(mp4|webm|mov)$/i.test(url) ? 'video' : 'image',
      url,
      caption: displayName ? `${displayName} — Media #${idx + 1}` : `Media #${idx + 1}`,
    }));

    players.push({
      id: `sheet-${(defaultTabName || 'roster').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}-${(
        displayName || `row-${i}`
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}`,
      name: displayName,
      firstName: firstName || undefined,
      lastName: lastName || undefined,
      jerseyNumber,
      position,
      branch,
      rank,
      tierTab,
      yearsOfService,
      hometown: hometown || undefined,
      roleBadge,
      shortCaption,
      bio,
      whatWarriorsMeans,
      preferredContact,
      questionsInfo,
      experience,
      phone,
      email,
      isTestimonyFeatured: Boolean(rawMeaning),
      jerseyPhotoUrl,
      profilePictureUrl,
      militaryPhotoUrl,
      jerseyPhotoPlaceholder: '',
      militaryPhotoPlaceholder: '',
      mediaGallery,
      isPlaceholder: false,
    });
  }

  return players;
}

/**
 * Extracts Board & Coaching Staff rows either from a dedicated "Board" / "Coaches" tab
 * OR from rows in the 15-column sheet where RosterTab is "Board"/"Coach" or Role Badge is
 * "President", "Vice President", "Secretary", "Treasurer", "Head Coach", or "Associate Coach".
 */
export function parseSheetRowsToStaff(
  rows: string[][],
  defaultCategory: 'Board' | 'Coach' | 'Auto' = 'Auto'
): StaffMember[] {
  if (!rows || rows.length < 2) return [];
  const normHeaders = rows[0].map(normalizeHeaderKey);
  const findCol = (keys: string[]) => {
    const exactIdx = normHeaders.findIndex((h) => keys.includes(h));
    if (exactIdx >= 0) return exactIdx;
    return normHeaders.findIndex((h) => keys.some((k) => h.includes(k)));
  };

  const idxLast = findCol(['lastname', 'last']);
  const idxFirst = findCol(['firstname', 'first']);
  const idxName = findCol(['name', 'fullname', 'officer', 'coach', 'member']);
  const idxRole = findCol(['role', 'rolebadge', 'title', 'position', 'office']);
  const idxRosterTab = findCol(['rostertab', 'category', 'type', 'group']);
  const idxBranch = findCol(['militarybranch', 'branch', 'servicebranch', 'background']);
  const idxRank = findCol(['militaryrank', 'rank']);
  const idxEra = findCol(['serviceera', 'era', 'yearsofservice']);
  const idxHometown = findCol(['hometown', 'city', 'town']);
  const captionColIndices = normHeaders
    .map((h, idx) =>
      ['caption', 'bio', 'biography', 'description', 'about', 'story', 'notes'].some(
        (k) => h === k || h.includes(k)
      )
        ? idx
        : -1
    )
    .filter((idx) => idx >= 0);
  const idxCaption = findCol(['caption', 'bio', 'description', 'about', 'story', 'notes']);
  const idxMeaning = findCol(['whatwarriormeans', 'whatwarriorsmeans', 'testimony']);
  const idxPhoto = findCol(['photourl', 'jerseyphotourl', 'profilepicture', 'photo', 'imageurl', 'image', 'headshot']);
  const idxMilitaryPhoto = findCol(['militaryphotourl', 'militaryphoto', 'servicephoto']);
  const idxMedia = findCol(['mediaurlscsv', 'mediaurls', 'media']);

  const staffList: StaffMember[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => !cleanSheetCell(c))) continue;
    const getCell = (idx: number) =>
      idx >= 0 && row[idx] !== undefined ? cleanSheetCell(row[idx]) : '';

    const rawTab = getCell(idxRosterTab);
    const rawRole = getCell(idxRole);

    const isBoardRow =
      defaultCategory === 'Board' ||
      /^(board|staff|officer|officers)$/i.test(rawTab) ||
      (defaultCategory === 'Auto' &&
        !rawTab &&
        /^(president|vice president|secretary|treasurer)$/i.test(rawRole));
    const isCoachRow =
      defaultCategory === 'Coach' ||
      /^(coach|coaches|coaching)$/i.test(rawTab) ||
      (defaultCategory === 'Auto' && !rawTab && /coach/i.test(rawRole));

    if (defaultCategory === 'Auto' && !isBoardRow && !isCoachRow) {
      continue;
    }

    const category: 'Board' | 'Coach' = isCoachRow ? 'Coach' : 'Board';
    const first = getCell(idxFirst);
    const last = getCell(idxLast);
    const full =
      idxName >= 0 && idxName !== idxFirst && idxName !== idxLast ? getCell(idxName) : '';
    const role = rawRole;
    const name = first || last ? [first, last].filter(Boolean).join(' ') : full;

    const branchOrBackground = getCell(idxBranch);
    const rank = getCell(idxRank);
    const serviceEra = getCell(idxEra);
    const hometown = getCell(idxHometown);
    const captionFromAllCols = captionColIndices
      .map((colIdx) => getCell(colIdx))
      .filter(Boolean);
    const caption =
      captionFromAllCols.length > 0
        ? Array.from(new Set(captionFromAllCols)).join(' — ')
        : getCell(idxCaption);
    const whatWarriorMeans = getCell(idxMeaning);
    const photoUrl = normalizeSheetImageUrl(getCell(idxPhoto)) || undefined;
    const militaryPhotoUrl = normalizeSheetImageUrl(getCell(idxMilitaryPhoto)) || undefined;
    const mediaUrls = splitMediaUrlsCell(getCell(idxMedia));
    const mediaGallery: PlayerMediaItem[] = mediaUrls.map((url, idx) => ({
      id: `staff-media-${i}-${idx}`,
      type: /\.(mp4|webm|mov)$/i.test(url) ? 'video' : 'image',
      url,
      caption: name ? `${name} — Media #${idx + 1}` : `Media #${idx + 1}`,
    }));

    if (
      !name &&
      !role &&
      !caption &&
      !photoUrl &&
      !militaryPhotoUrl &&
      !branchOrBackground &&
      !whatWarriorMeans
    ) {
      continue;
    }

    staffList.push({
      id: `sheet-staff-${category.toLowerCase()}-${i}-${(role || name || `row-${i}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}`,
      name,
      role,
      category,
      branchOrBackground: branchOrBackground || undefined,
      rank: rank || undefined,
      serviceEra: serviceEra || undefined,
      hometown: hometown || undefined,
      whatWarriorMeans: whatWarriorMeans || undefined,
      caption,
      photoUrl,
      militaryPhotoUrl,
      mediaGallery: mediaGallery.length > 0 ? mediaGallery : undefined,
      photoPlaceholder: '',
      isPlaceholder: false,
    });
  }
  return staffList;
}

/**
 * Parses an "Events" tab from the Google Sheet, OR inline rows in the 15-column sheet where RosterTab is "Events".
 * Dedicated Events Tab Columns (all optional):
 * Title | Date | Time | Location | Category | Description | FlyerUrl | ExternalUrl | Status
 */
export function parseSheetRowsToEvents(
  rows: string[][],
  mode: 'DedicatedTab' | 'InlineRosterTab' | 'PastTab' = 'DedicatedTab'
): ClubEvent[] {
  if (!rows || rows.length < 2) return [];
  const normHeaders = rows[0].map(normalizeHeaderKey);
  const findCol = (keys: string[]) => {
    const exactIdx = normHeaders.findIndex((h) => keys.includes(h));
    if (exactIdx >= 0) return exactIdx;
    return normHeaders.findIndex((h) => keys.some((k) => h.includes(k)));
  };

  const idxRosterTab = findCol(['rostertab', 'tab']);
  const idxTitle = findCol(['title', 'event', 'eventname', 'name']);
  const idxDate = findCol(['date', 'eventdate', 'day']);
  const idxTime = findCol(['time', 'eventtime']);
  const idxLoc = findCol(['location', 'venue', 'rink', 'place']);
  const idxCategory = findCol(['category', 'type']);
  const idxDesc = findCol(['description', 'details', 'bio', 'info']);
  const idxImg = findCol(['flyerurl', 'imageurl', 'photourl', 'flyer', 'image', 'photo', 'banner']);
  const idxUrl = findCol(['externalurl', 'url', 'link']);
  const idxPast = findCol(['pastevent', 'past', 'ispast', 'moveToPast'.toLowerCase(), 'completed']);
  const idxStatus = findCol(['status', 'state', 'eventstatus', 'archived']);

  const hasPastCheckboxCol = idxPast >= 0;

  const events: ClubEvent[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => !cleanSheetCell(c))) continue;
    const getCell = (idx: number) =>
      idx >= 0 && row[idx] !== undefined ? cleanSheetCell(row[idx]) : '';

    if (mode === 'InlineRosterTab') {
      const rawTab = getCell(idxRosterTab);
      if (!/^(event|events|schedule)$/i.test(rawTab)) continue;
    }

    const title = getCell(idxTitle);
    const date = getCell(idxDate);
    const time = getCell(idxTime);
    const location = getCell(idxLoc);
    const category = getCell(idxCategory);
    const description = getCell(idxDesc);
    const imageUrl = normalizeSheetImageUrl(getCell(idxImg)) || undefined;
    const rawExternalUrl = unwrapHyperlinkOrMarkdownUrl(getCell(idxUrl));
    const externalUrl = rawExternalUrl
      ? /^(https?:\/\/|mailto:|tel:|\/)/i.test(rawExternalUrl)
        ? rawExternalUrl
        : isValidWebsiteUrl(rawExternalUrl)
        ? normalizeWebsiteUrl(rawExternalUrl)
        : rawExternalUrl
      : undefined;
    const pastCheckbox = hasPastCheckboxCol && isSheetCheckmarkTrue(row[idxPast]);
    const status = getCell(idxStatus) || undefined;

    if (!title && !date && !time && !location && !category && !description && !imageUrl) continue;

    const statusIndicatesPast = /\b(past|completed|archived|deleted|ended|finished)\b/i.test(
      `${status || ''} ${category}`
    );
    const markedPast =
      mode === 'PastTab' || (hasPastCheckboxCol ? pastCheckbox : statusIndicatesPast);

    events.push({
      id: `sheet-event-${mode}-${i}`,
      title,
      date,
      time: time || undefined,
      location,
      category,
      description,
      imageUrl,
      placeholderBanner: '',
      externalUrl,
      status,
      isPast: mode === 'PastTab' || hasPastCheckboxCol ? markedPast : markedPast || undefined,
      isPlaceholder: false,
    });
  }
  return events;
}

/**
 * Parses a "Home Slides" (or "Hero Slides" / "Team Photos" / "Slides") tab from the Google Sheet.
 * Supports Title | Caption | ImageUrl | Tag | DateLabel (all optional; works with image-only rows too).
 */
export function parseSheetRowsToHomeSlides(rows: string[][]): HomeSlide[] {
  if (!rows || rows.length < 2) return [];
  const normHeaders = rows[0].map(normalizeHeaderKey);
  const findCol = (keys: string[]) => {
    const exactIdx = normHeaders.findIndex((h) => keys.includes(h));
    if (exactIdx >= 0) return exactIdx;
    return normHeaders.findIndex((h) => keys.some((k) => h.includes(k)));
  };

  const idxTitle = findCol(['title', 'headline', 'name', 'slide']);
  const idxCaption = findCol(['caption', 'subtitle', 'description', 'details', 'notes']);
  const idxImg = findCol(['imageurl', 'photourl', 'image', 'photo', 'picture', 'slideimage', 'url']);
  const idxTag = findCol(['tag', 'handle', 'category', 'label']);
  const idxDate = findCol(['datelabel', 'date', 'location', 'when']);

  const slides: HomeSlide[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => !cleanSheetCell(c))) continue;
    const getCell = (idx: number) =>
      idx >= 0 && row[idx] !== undefined ? cleanSheetCell(row[idx]) : '';

    const title = getCell(idxTitle);
    const caption = getCell(idxCaption);
    const imageUrl = normalizeSheetImageUrl(getCell(idxImg)) || undefined;
    const tag = getCell(idxTag) || undefined;
    const dateLabel = getCell(idxDate) || undefined;

    if (!title && !caption && !imageUrl && !tag && !dateLabel) continue;

    slides.push({
      id: `sheet-home-slide-${i}`,
      title,
      caption,
      imageUrl,
      tag,
      dateLabel,
    });
  }
  return slides;
}

/**
 * Parses an optional "Fans" tab from the Google Sheet.
 * Dedicated Fans Tab Columns (supports both `Role,Name,Caption,PhotoUrl` and `Title,Category,RelatedPlayer,Caption,PhotoUrl`):
 */
export function parseSheetRowsToFans(rows: string[][]): FanItem[] {
  if (!rows || rows.length < 2) return [];
  const normHeaders = rows[0].map(normalizeHeaderKey);
  const findCol = (keys: string[]) => {
    const exactIdx = normHeaders.findIndex((h) => keys.includes(h));
    if (exactIdx >= 0) return exactIdx;
    return normHeaders.findIndex((h) => keys.some((k) => h.includes(k)));
  };

  const idxTitle = findCol(['name', 'title', 'fullname', 'fan']);
  const idxCategory = findCol(['role', 'category', 'rolebadge', 'type', 'group']);
  const idxPlayer = findCol(['relatedplayer', 'player', 'warrior']);
  const idxCaption = findCol(['caption', 'bio', 'description']);
  const idxPhoto = findCol(['photourl', 'photo', 'imageurl', 'image']);

  const fans: FanItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => !cleanSheetCell(c))) continue;
    const getCell = (idx: number) =>
      idx >= 0 && row[idx] !== undefined ? cleanSheetCell(row[idx]) : '';

    const title = getCell(idxTitle);
    const rawCat = getCell(idxCategory);
    const category: 'Family' | 'Friends' | 'Pets' = /pet|dog|cat|pup|k9/i.test(rawCat)
      ? 'Pets'
      : /friend|supporter|fan/i.test(rawCat)
      ? 'Friends'
      : 'Family';
    const relatedPlayer = getCell(idxPlayer) || undefined;
    const caption = getCell(idxCaption);
    const photoUrl = normalizeSheetImageUrl(getCell(idxPhoto)) || undefined;

    if (!title && !rawCat && !caption && !photoUrl) continue;

    fans.push({
      id: `sheet-fan-${i}`,
      title,
      category: rawCat ? category : ('' as any),
      roleLabel: rawCat || undefined,
      relatedPlayer,
      caption,
      photoUrl,
      photoPlaceholder: '',
    });
  }
  return fans;
}

/**
 * Returns true if a Google Sheets checkbox / Verified column cell is checked.
 */
export function isSheetCheckmarkTrue(val: unknown): boolean {
  if (val === true || val === 1) return true;
  if (val === null || val === undefined || val === false) return false;
  const s = String(val).trim().toLowerCase();
  return (
    s === 'true' ||
    s === 'yes' ||
    s === '1' ||
    s === 'checked' ||
    s === '✓' ||
    s === '✔' ||
    s === '☑' ||
    s === 'x' ||
    s === 'y'
  );
}

/**
 * Regex pattern for validating a sponsor website URL (supports optional http/https, subdomains, domain, TLD, and optional path/query).
 */
export const WEBSITE_URL_REGEX =
  /^(https?:\/\/)?(www\.)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?(\/[^\s]*)?$/i;

/**
 * Validates whether a given string is a valid website URL using WEBSITE_URL_REGEX.
 */
export function isValidWebsiteUrl(input: string): boolean {
  const trimmed = String(input || '').trim();
  if (!trimmed) return false;
  return WEBSITE_URL_REGEX.test(trimmed);
}

/**
 * Ensures a valid website URL includes an http:// or https:// protocol prefix for anchor hrefs.
 */
export function normalizeWebsiteUrl(input: string): string {
  const unwrapped = unwrapHyperlinkOrMarkdownUrl(input);
  if (!unwrapped) return '';
  if (/^(https?:\/\/|mailto:|tel:)/i.test(unwrapped)) return unwrapped;
  if (/^(javascript:|data:|vbscript:)/i.test(unwrapped)) return '';
  return `https://${unwrapped}`;
}

/**
 * Resolves a safe clickable href for URL-only sheet columns (Sponsors.Website, Events.ExternalUrl).
 * Rejects unresolved link-label text (e.g., "Click Here" before rich-text enrichment) and unsafe protocols.
 */
export function resolveSafeExternalHref(raw?: string): string {
  const unwrapped = unwrapHyperlinkOrMarkdownUrl(raw);
  if (!unwrapped) return '';
  if (/^(javascript:|data:|vbscript:)/i.test(unwrapped)) return '';
  if (/^(mailto:|tel:|\/)/i.test(unwrapped)) return unwrapped;
  if (/^https?:\/\//i.test(unwrapped)) {
    return isValidWebsiteUrl(unwrapped) ? unwrapped : '';
  }
  if (isValidWebsiteUrl(unwrapped)) {
    return `https://${unwrapped}`;
  }
  return '';
}

/**
 * Parses the "Sponsors" tab from the Google Sheet.
 * Dedicated Sponsors Tab Columns:
 * Verified, Timestamp Submitted, Name, Phone, Email, Preferred Contact, Website, Message, LogoUrl, Tier
 *
 * Only rows where the "Verified" column checkbox is checked (TRUE) are returned for the Home page.
 */
export function parseSheetRowsToSponsors(rows: string[][]): SponsorItem[] {
  if (!rows || rows.length < 2) return [];
  const normHeaders = rows[0].map(normalizeHeaderKey);
  const findCol = (keys: string[]) => {
    const exactIdx = normHeaders.findIndex((h) => keys.includes(h));
    if (exactIdx >= 0) return exactIdx;
    return normHeaders.findIndex((h) => keys.some((k) => h.includes(k)));
  };

  const idxVerified = findCol(['verified', 'approved', 'active', 'show']);
  const idxName = findCol(['name', 'sponsorname', 'sponsor', 'title', 'company', 'organization']);
  const idxTier = findCol(['tier', 'level', 'category', 'type']);
  const idxMsg = findCol(['message', 'quote', 'note', 'comment', 'testimony']);
  const idxDesc = findCol(['description', 'caption', 'bio', 'details']);
  const idxWeb = findCol(['website', 'url', 'link', 'site', 'webpage']);
  const idxLogo = findCol([
    'logourl',
    'logo',
    'sponsorlogo',
    'sponsorlogoflyerimageupload',
    'sponsorlogoflyer',
    'flyerurl',
    'flyer',
    'photourl',
    'photo',
    'imageurl',
    'image',
    'upload',
  ]);

  const sponsors: SponsorItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => !cleanSheetCell(c))) continue;
    const getCell = (idx: number) =>
      idx >= 0 && row[idx] !== undefined ? cleanSheetCell(row[idx]) : '';

    // If a Verified column exists in the sheet, only include rows where Verified is checked (TRUE)
    if (idxVerified >= 0) {
      const rawVerified = row[idxVerified];
      if (!isSheetCheckmarkTrue(rawVerified)) {
        continue;
      }
    }

    const name = getCell(idxName);
    const tier = getCell(idxTier);
    const rawMsg = getCell(idxMsg);
    const rawDesc = getCell(idxDesc);
    const message = rawMsg || rawDesc;
    const description = message;
    const rawWeb = unwrapHyperlinkOrMarkdownUrl(getCell(idxWeb));
    const website = rawWeb || undefined;
    const logoUrl = normalizeSheetImageUrl(getCell(idxLogo)) || undefined;

    if (!name && !logoUrl && !message && !website && !tier) continue;

    sponsors.push({
      id: `sheet-sponsor-${i}`,
      name,
      tier,
      description,
      message: message || undefined,
      website,
      logoUrl,
      placeholderNote: '',
    });
  }
  return sponsors;
}

/**
 * Parses a multi-tab JSON payload returned by the Google Apps Script Web App (`doGet`) or `/api/sync`.
 * Supports BOTH:
 * 1) `{ sheets: Record<string, string[][]> }` (raw 2D rows per tab), AND
 * 2) `{ players: [...], board: [...], coaches: [...], events: [...], fans: [...], sponsors: [...] }` (structured Apps Script payload).
 */
export function parseAppsScriptPayload(payload: {
  title?: string;
  tabs?: string[];
  sheets?: Record<string, string[][]>;
  players?: any[];
  board?: any[];
  coaches?: any[];
  events?: any[];
  pastEvents?: any[];
  homeSlides?: any[];
  fans?: any[];
  sponsors?: any[];
}): {
  players: PlayerProfile[];
  staff: StaffMember[];
  events: ClubEvent[];
  pastEvents: ClubEvent[];
  homeSlides: HomeSlide[];
  eventsTabPresent: boolean;
  fans: FanItem[];
  sponsors: SponsorItem[];
  detectedTabs: string[];
} {
  const sheets = payload?.sheets || {};
  const tabNames = Object.keys(sheets);
  const allPlayers: PlayerProfile[] = [];
  const allStaff: StaffMember[] = [];
  const allEvents: ClubEvent[] = [];
  const allPastEvents: ClubEvent[] = [];
  const allHomeSlides: HomeSlide[] = [];
  const allFans: FanItem[] = [];
  const allSponsors: SponsorItem[] = [];
  const playerTabsSet = new Set<string>();

  const hasDedicatedBoardSheet = tabNames.some((t) =>
    /^(board|staff|officers|board and staff)$/i.test(t.trim())
  );
  const hasDedicatedCoachesSheet = tabNames.some((t) =>
    /^(coaches|coach|coaching|coaching staff)$/i.test(t.trim())
  );
  const hasDedicatedEventsSheet = tabNames.some((t) =>
    /^(events|event|schedule|calendar)$/i.test(t.trim())
  );
  const hasDedicatedPastEventsSheet = tabNames.some((t) =>
    /^(past events|past_events|archived events|pastevents)$/i.test(t.trim())
  );
  const hasDedicatedHomeSlidesSheet = tabNames.some((t) =>
    /^(home slides|hero slides|team photos|slides|homeslides)$/i.test(t.trim())
  );
  const hasDedicatedFansSheet = tabNames.some((t) =>
    /^(fans|fan|fan wall|supporters|family)$/i.test(t.trim())
  );
  const hasDedicatedSponsorsSheet = tabNames.some((t) =>
    /^(sponsors|sponsor|partners)$/i.test(t.trim())
  );
  const hasGardenStateWarriorsRosterSheet = tabNames.some((t) =>
    /^garden state warriors roster$/i.test(t.trim())
  );

  // 1. Parse raw 2D tab arrays if present in `payload.sheets`
  for (const tabName of tabNames) {
    const rows = sheets[tabName];
    if (!Array.isArray(rows) || rows.length < 2) continue;

    if (/^(board|staff|officers|board and staff)$/i.test(tabName.trim())) {
      allStaff.push(...parseSheetRowsToStaff(rows, 'Board'));
    } else if (/^(coaches|coach|coaching|coaching staff)$/i.test(tabName.trim())) {
      allStaff.push(...parseSheetRowsToStaff(rows, 'Coach'));
    } else if (/^(past events|past_events|archived events|pastevents)$/i.test(tabName.trim())) {
      allPastEvents.push(...parseSheetRowsToEvents(rows, 'PastTab'));
    } else if (/^(events|event|schedule|calendar)$/i.test(tabName.trim())) {
      allEvents.push(...parseSheetRowsToEvents(rows, 'DedicatedTab'));
    } else if (/^(home slides|hero slides|team photos|slides|homeslides)$/i.test(tabName.trim())) {
      allHomeSlides.push(...parseSheetRowsToHomeSlides(rows));
    } else if (/^(fans|fan|fan wall|supporters|family)$/i.test(tabName.trim())) {
      allFans.push(...parseSheetRowsToFans(rows));
    } else if (/^(sponsors|sponsor|partners)$/i.test(tabName.trim())) {
      allSponsors.push(...parseSheetRowsToSponsors(rows));
    } else if (/^(become warrior|become a warrior|becomewarrior|warrior applications)$/i.test(tabName.trim())) {
      // Verified applications are copied by Apps Script into the last available row of the Garden State Warriors Roster tab
      continue;
    } else if (hasGardenStateWarriorsRosterSheet && /^roster$/i.test(tabName.trim())) {
      // Ignore accidental duplicate 'Roster' tab when the main 'Garden State Warriors Roster' tab exists
      continue;
    } else {
      const parsedPlayers = parseSheetRowsToPlayers(rows, tabName);
      const inlineStaff = parseSheetRowsToStaff(rows, 'Auto');
      const inlineEvents = parseSheetRowsToEvents(rows, 'InlineRosterTab');
      if (parsedPlayers.length > 0) {
        const tabSlug = `sheet-${(tabName || 'roster').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-`;
        for (const pl of parsedPlayers) {
          const key = pl.name.trim().toLowerCase();
          const existingIdx = allPlayers.findIndex(
            (existing) =>
              key &&
              existing.name.trim().toLowerCase() === key &&
              !existing.id.startsWith(tabSlug) &&
              (!existing.jerseyNumber || !pl.jerseyNumber || existing.jerseyNumber === pl.jerseyNumber)
          );
          if (existingIdx === -1) {
            allPlayers.push(pl);
          } else {
            const ex = allPlayers[existingIdx];
            allPlayers[existingIdx] = {
              ...ex,
              ...pl,
              jerseyNumber: pl.jerseyNumber || ex.jerseyNumber,
              position: pl.position || ex.position,
              tierTab: pl.tierTab || ex.tierTab,
              jerseyPhotoUrl: pl.jerseyPhotoUrl || ex.jerseyPhotoUrl,
              profilePictureUrl: pl.profilePictureUrl || ex.profilePictureUrl,
              militaryPhotoUrl: pl.militaryPhotoUrl || ex.militaryPhotoUrl,
              bio: pl.bio || ex.bio,
              whatWarriorsMeans: pl.whatWarriorsMeans || ex.whatWarriorsMeans,
              preferredContact: pl.preferredContact || ex.preferredContact,
              questionsInfo: pl.questionsInfo || ex.questionsInfo,
              experience: pl.experience || ex.experience,
              phone: pl.phone || ex.phone,
              email: pl.email || ex.email,
              mediaGallery: pl.mediaGallery.length > 0 ? pl.mediaGallery : ex.mediaGallery,
            };
          }
          if (pl.tierTab) playerTabsSet.add(pl.tierTab);
        }
      }
      if (inlineStaff.length > 0) {
        allStaff.push(...inlineStaff);
      }
      if (inlineEvents.length > 0) {
        allEvents.push(...inlineEvents);
      }
    }
  }

  // 2. Also support structured arrays (`players`, `board`, `coaches`, `events`, `homeSlides`, `fans`, `sponsors`) when raw `sheets` 2D arrays are not present
  const hasRosterSheetInPayload = tabNames.some(
    (t) =>
      !/^(board|staff|officers|board and staff|coaches|coach|coaching|coaching staff|events|event|schedule|calendar|home slides|hero slides|team photos|slides|homeslides|fans|fan|fan wall|supporters|family|sponsors|sponsor|partners|become warrior|become a warrior|becomewarrior|warrior applications)$/i.test(
        t.trim()
      )
  );

  if (
    !hasRosterSheetInPayload &&
    allPlayers.length === 0 &&
    Array.isArray(payload?.players) &&
    payload.players.length > 0
  ) {
    payload.players.forEach((p: any, i: number) => {
      if (String(p?.id || '').startsWith('verified-warrior')) {
        return;
      }
      const firstName = cleanSheetCell(p.firstName);
      const lastName = cleanSheetCell(p.lastName);
      const rawFull = cleanSheetCell(p.fullName || p.name);
      const name =
        [firstName, lastName].filter(Boolean).join(' ') ||
        (/^warrior #\d+$/i.test(rawFull) ? '' : rawFull);
      const rawTier = cleanSheetCell(p.rosterTab || p.tierTab);
      let tierTab = rawTier;
      if (/^captain/i.test(rawTier)) tierTab = 'Captains';
      else if (/^alpha/i.test(rawTier)) tierTab = 'Alpha';
      else if (/^bravo/i.test(rawTier)) tierTab = 'Bravo';
      else if (/^charlie/i.test(rawTier)) tierTab = 'Charlie';

      if (tierTab) playerTabsSet.add(tierTab);

      const jerseyNumber = cleanSheetCell(p.jerseyNumber);
      const rawPos = cleanSheetCell(p.position);
      const position = rawPos === 'Player' ? '' : rawPos;
      const rawBranch = cleanSheetCell(p.branch);
      const branch = rawBranch === 'U.S. Armed Forces' ? '' : rawBranch;
      const rank = cleanSheetCell(p.militaryRank || p.rank);
      const yearsOfService = cleanSheetCell(p.serviceEra || p.yearsOfService);
      const rawHometown = cleanSheetCell(p.hometown);
      const hometown = rawHometown;
      const bio = cleanSheetCell(p.bio);
      const whatWarriorsMeans = cleanSheetCell(p.whatWarriorMeans || p.whatWarriorsMeans);
      const preferredContact = cleanSheetCell(p.preferredContact) || undefined;
      const questionsInfo = cleanSheetCell(p.questionsInfo) || undefined;
      const experience = cleanSheetCell(p.experience) || undefined;
      const phone = cleanSheetCell(p.phone) || undefined;
      const email = cleanSheetCell(p.email) || undefined;
      const jerseyPhotoUrl = normalizeSheetImageUrl(p.jerseyPhotoUrl) || undefined;
      const profilePictureUrl =
        normalizeSheetImageUrl(p.profilePictureUrl || p.profilePicture) || undefined;
      const militaryPhotoUrl = normalizeSheetImageUrl(p.militaryPhotoUrl) || undefined;
      const rawRoleBadge = cleanSheetCell(p.roleBadge);

      allPlayers.push({
        id: p.id || `as-player-${i}`,
        name,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        jerseyNumber,
        position,
        branch,
        rank,
        tierTab,
        yearsOfService,
        hometown: hometown || undefined,
        roleBadge:
          /alternate|\ba\b/i.test(rawRoleBadge)
            ? 'Alternate Captain'
            : /captain|\bc\b/i.test(rawRoleBadge)
            ? 'Captain'
            : rawRoleBadge
            ? 'Player'
            : 'None',
        shortCaption: [rank, branch, jerseyNumber ? `#${jerseyNumber}` : '', position, hometown]
          .filter(Boolean)
          .join(' · '),
        bio,
        whatWarriorsMeans,
        preferredContact,
        questionsInfo,
        experience,
        phone,
        email,
        isTestimonyFeatured: Boolean(whatWarriorsMeans),
        jerseyPhotoUrl,
        profilePictureUrl,
        militaryPhotoUrl,
        jerseyPhotoPlaceholder: '',
        militaryPhotoPlaceholder: '',
        mediaGallery: Array.isArray(p.mediaGallery)
          ? p.mediaGallery
              .map((url: any, idx: number) =>
                typeof url === 'string'
                  ? {
                      id: `m-${i}-${idx}`,
                      type: /\.(mp4|webm|mov)$/i.test(url) ? 'video' : 'image',
                      url: normalizeSheetImageUrl(url),
                      caption: name ? `${name} — Media #${idx + 1}` : `Media #${idx + 1}`,
                    }
                  : url
              )
              .filter((m: any) => Boolean(m && m.url))
          : [],
        isPlaceholder: false,
      });
    });
  }

  if (!hasDedicatedBoardSheet && Array.isArray(payload?.board)) {
    payload.board.forEach((b: any, i: number) => {
      const name = cleanSheetCell(b.name);
      const role = cleanSheetCell(b.role);
      const caption = cleanSheetCell(b.caption || b.bio || b.description);
      const photoUrl = normalizeSheetImageUrl(b.photoUrl) || undefined;
      const rank = cleanSheetCell(b.rank || b.militaryRank) || undefined;
      const branchOrBackground =
        cleanSheetCell(b.branch || b.militaryBranch || b.branchOrBackground) || undefined;
      if (!name && !role && !caption && !photoUrl && !rank && !branchOrBackground) return;
      allStaff.push({
        id: b.id || `as-board-${i}`,
        name,
        role,
        category: 'Board',
        branchOrBackground,
        rank,
        caption,
        photoUrl,
        photoPlaceholder: '',
        isPlaceholder: false,
      });
    });
  }

  if (!hasDedicatedCoachesSheet && Array.isArray(payload?.coaches)) {
    payload.coaches.forEach((c: any, i: number) => {
      const name = cleanSheetCell(c.name);
      const role = cleanSheetCell(c.role);
      const caption = cleanSheetCell(c.caption || c.bio || c.description);
      const photoUrl = normalizeSheetImageUrl(c.photoUrl) || undefined;
      const militaryPhotoUrl = normalizeSheetImageUrl(c.militaryPhotoUrl) || undefined;
      const rank = cleanSheetCell(c.rank || c.militaryRank) || undefined;
      const branchOrBackground =
        cleanSheetCell(c.branch || c.militaryBranch || c.branchOrBackground) || undefined;
      const serviceEra = cleanSheetCell(c.serviceEra) || undefined;
      const hometown = cleanSheetCell(c.hometown) || undefined;
      const whatWarriorMeans = cleanSheetCell(c.whatWarriorMeans) || undefined;
      const mediaGallery: PlayerMediaItem[] = Array.isArray(c.mediaGallery)
        ? c.mediaGallery
            .map((url: any, idx: number) =>
              typeof url === 'string'
                ? {
                    id: `coach-m-${i}-${idx}`,
                    type: /\.(mp4|webm|mov)$/i.test(url) ? 'video' : 'image',
                    url: normalizeSheetImageUrl(url),
                    caption: name ? `${name} — Media #${idx + 1}` : `Media #${idx + 1}`,
                  }
                : url
            )
            .filter((m: any) => Boolean(m && m.url))
        : [];
      if (
        !name &&
        !role &&
        !caption &&
        !photoUrl &&
        !militaryPhotoUrl &&
        !rank &&
        !branchOrBackground &&
        !whatWarriorMeans
      ) {
        return;
      }
      allStaff.push({
        id: c.id || `as-coach-${i}`,
        name,
        role,
        category: 'Coach',
        rank,
        branchOrBackground,
        serviceEra,
        hometown,
        whatWarriorMeans,
        caption,
        photoUrl,
        militaryPhotoUrl,
        mediaGallery: mediaGallery.length > 0 ? mediaGallery : undefined,
        photoPlaceholder: '',
        isPlaceholder: false,
      });
    });
  }

  if (!hasDedicatedEventsSheet && Array.isArray(payload?.events)) {
    payload.events.forEach((ev: any, i: number) => {
      const title = cleanSheetCell(ev.title);
      const date = cleanSheetCell(ev.date);
      const time = cleanSheetCell(ev.time);
      const location = cleanSheetCell(ev.location);
      const category = cleanSheetCell(ev.category);
      const description = cleanSheetCell(ev.description);
      const imgCandidate = normalizeSheetImageUrl(ev.imageUrl || ev.flyerPlaceholder);
      const rawExt = unwrapHyperlinkOrMarkdownUrl(ev.externalUrl);
      const externalUrl = rawExt ? normalizeWebsiteUrl(rawExt) : '';
      const status = cleanSheetCell(ev.status);
      if (!title && !date && !location && !description && !imgCandidate) return;
      allEvents.push({
        id: ev.id || `as-event-${i}`,
        title,
        date,
        time: time || undefined,
        location,
        category,
        description,
        imageUrl: imgCandidate || undefined,
        placeholderBanner: '',
        externalUrl: externalUrl || undefined,
        status: status || undefined,
        isPast: typeof ev.isPast === 'boolean' ? ev.isPast : undefined,
        archivedAt: cleanSheetCell(ev.archivedAt) || undefined,
        isPlaceholder: false,
      });
    });
  }

  if (!hasDedicatedEventsSheet && !hasDedicatedPastEventsSheet && Array.isArray(payload?.pastEvents)) {
    payload.pastEvents.forEach((ev: any, i: number) => {
      const title = cleanSheetCell(ev.title);
      const date = cleanSheetCell(ev.date);
      const time = cleanSheetCell(ev.time);
      const location = cleanSheetCell(ev.location);
      const category = cleanSheetCell(ev.category);
      const description = cleanSheetCell(ev.description);
      const imgCandidate = normalizeSheetImageUrl(ev.imageUrl || ev.flyerPlaceholder);
      const rawExt = unwrapHyperlinkOrMarkdownUrl(ev.externalUrl);
      const externalUrl = rawExt ? normalizeWebsiteUrl(rawExt) : '';
      const status = cleanSheetCell(ev.status);
      if (!title && !date && !location && !description && !imgCandidate) return;
      allPastEvents.push({
        id: ev.id || `as-past-event-${i}`,
        title,
        date,
        time: time || undefined,
        location,
        category,
        description,
        imageUrl: imgCandidate || undefined,
        placeholderBanner: '',
        externalUrl: externalUrl || undefined,
        status: status || undefined,
        isPast: true,
        archivedAt: cleanSheetCell(ev.archivedAt) || undefined,
        isPlaceholder: false,
      });
    });
  }

  if (!hasDedicatedFansSheet && Array.isArray(payload?.fans)) {
    payload.fans.forEach((f: any, i: number) => {
      const title = cleanSheetCell(f.title || f.name);
      const rawCat = cleanSheetCell(f.category || f.role);
      const category: 'Family' | 'Friends' | 'Pets' = /pet|dog|cat|pup|k9/i.test(rawCat)
        ? 'Pets'
        : /friend|supporter|fan/i.test(rawCat)
        ? 'Friends'
        : 'Family';
      const relatedPlayer = cleanSheetCell(f.relatedPlayer) || undefined;
      const caption = cleanSheetCell(f.caption);
      const photoUrl = normalizeSheetImageUrl(f.photoUrl) || undefined;
      if (!title && !rawCat && !caption && !photoUrl) return;
      allFans.push({
        id: f.id || `as-fan-${i}`,
        title,
        category: rawCat ? category : ('' as any),
        roleLabel: rawCat || undefined,
        relatedPlayer,
        caption,
        photoUrl,
        photoPlaceholder: '',
      });
    });
  }

  if (!hasDedicatedSponsorsSheet && Array.isArray(payload?.sponsors)) {
    payload.sponsors.forEach((sp: any, i: number) => {
      if (sp.verified !== undefined && !isSheetCheckmarkTrue(sp.verified)) {
        return;
      }
      const name = cleanSheetCell(sp.name);
      const tier = cleanSheetCell(sp.tier);
      const message = cleanSheetCell(sp.message || sp.description);
      const description = message;
      const website = unwrapHyperlinkOrMarkdownUrl(sp.website) || undefined;
      const logoUrl = normalizeSheetImageUrl(sp.logoUrl || sp.photoUrl || sp.imageUrl) || undefined;
      if (!name && !logoUrl && !message && !website && !tier) return;
      allSponsors.push({
        id: sp.id || `as-sponsor-${i}`,
        name,
        tier,
        description,
        message: message || undefined,
        website,
        logoUrl,
        placeholderNote: '',
      });
    });
  }

  if (!hasDedicatedHomeSlidesSheet && Array.isArray(payload?.homeSlides)) {
    payload.homeSlides.forEach((sl: any, i: number) => {
      const title = cleanSheetCell(sl.title);
      const caption = cleanSheetCell(sl.caption || sl.subtitle || sl.description);
      const imageUrl = normalizeSheetImageUrl(sl.imageUrl || sl.photoUrl || sl.image) || undefined;
      const tag = cleanSheetCell(sl.tag) || undefined;
      const dateLabel = cleanSheetCell(sl.dateLabel || sl.date) || undefined;
      if (!title && !caption && !imageUrl && !tag && !dateLabel) return;
      allHomeSlides.push({
        id: sl.id || `as-home-slide-${i}`,
        title,
        caption,
        imageUrl,
        tag,
        dateLabel,
      });
    });
  }

  return {
    players: allPlayers,
    staff: allStaff,
    events: allEvents,
    pastEvents: allPastEvents,
    homeSlides: allHomeSlides,
    eventsTabPresent: hasDedicatedEventsSheet || hasDedicatedPastEventsSheet || Array.isArray(payload?.events),
    fans: allFans,
    sponsors: allSponsors,
    detectedTabs: Array.from(playerTabsSet),
  };
}

/**
 * Filters players by rank, tier tab, or search query.
 */
export function filterPlayers(
  players: PlayerProfile[],
  options: {
    tierTab?: string;
    rankFilter?: string;
    branchFilter?: string;
    searchQuery?: string;
  }
): PlayerProfile[] {
  const { tierTab, rankFilter, branchFilter, searchQuery } = options;
  return players.filter((p) => {
    if (tierTab && tierTab !== 'All') {
      if (tierTab === 'Captains') {
        if (
          p.roleBadge !== 'Captain' &&
          p.roleBadge !== 'Alternate Captain' &&
          p.tierTab !== 'Captains'
        ) {
          return false;
        }
      } else if (p.tierTab.toLowerCase() !== tierTab.toLowerCase()) {
        return false;
      }
    }
    if (rankFilter && rankFilter !== 'All' && p.rank !== rankFilter && p.position !== rankFilter) {
      return false;
    }
    if (branchFilter && branchFilter !== 'All' && p.branch !== branchFilter) {
      return false;
    }
    if (searchQuery && searchQuery.trim() !== '') {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${p.name} ${stripMarkdownSyntax(p.name)} ${p.jerseyNumber} ${p.rank} ${p.branch} ${p.position} ${p.tierTab} ${p.hometown || ''} ${stripMarkdownSyntax(p.hometown || '')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface DynamicSyncResult {
  players: PlayerProfile[];
  staff: StaffMember[];
  events: ClubEvent[];
  pastEvents?: ClubEvent[];
  homeSlides?: HomeSlide[];
  eventsTabPresent?: boolean;
  fans: FanItem[];
  sponsors: SponsorItem[];
  detectedTabs: string[];
}

/**
 * Merges two sync results (Apps Script + Direct gviz/tq) without EVER resurrecting removed rows:
 * - `gvizRes` (direct live query to Google Sheets) is the authoritative source of which rows currently exist in the sheet.
 * - `appsScriptRes` enriches matching existing rows with any in-cell `CellImage.getContentUrl()` URLs that `gviz/tq` cannot see.
 * - If `appsScriptRes` failed/timed out on a background poll, `fallbackCache` preserves previously loaded in-cell images
 *   for rows that still exist in `gvizRes` so transient timeouts never cause images to disappear.
 */
export function mergeDynamicSyncResults(
  appsScriptRes: DynamicSyncResult | null,
  gvizRes: DynamicSyncResult | null,
  fallbackCache: DynamicSyncResult | null = null
): DynamicSyncResult | null {
  if (!gvizRes) {
    return appsScriptRes || fallbackCache || null;
  }

  const hasLiveAppsScript = Boolean(appsScriptRes);
  const enrichmentSource = appsScriptRes || fallbackCache;
  if (!enrichmentSource) return gvizRes;

  const a = enrichmentSource;
  const g = gvizRes;
  const aPlayers = Array.isArray(a.players) ? a.players : [];
  const gPlayers = Array.isArray(g.players) ? g.players : [];
  const aStaff = Array.isArray(a.staff) ? a.staff : [];
  const gStaff = Array.isArray(g.staff) ? g.staff : [];
  const aEvents = Array.isArray(a.events) ? a.events : [];
  const gEvents = Array.isArray(g.events) ? g.events : [];
  const aPastEvents = Array.isArray(a.pastEvents) ? a.pastEvents : [];
  const gPastEvents = Array.isArray(g.pastEvents) ? g.pastEvents : [];
  const aFans = Array.isArray(a.fans) ? a.fans : [];
  const gFans = Array.isArray(g.fans) ? g.fans : [];
  const aSponsors = Array.isArray(a.sponsors) ? a.sponsors : [];
  const gSponsors = Array.isArray(g.sponsors) ? g.sponsors : [];
  const aDetectedTabs = Array.isArray(a.detectedTabs) ? a.detectedTabs : [];
  const gDetectedTabs = Array.isArray(g.detectedTabs) ? g.detectedTabs : [];
  const aSlides = Array.isArray(a.homeSlides) ? a.homeSlides : [];
  const gSlides = Array.isArray(g.homeSlides) ? g.homeSlides : [];

  const usedAIndices = new Set<number>();
  const players: PlayerProfile[] = gPlayers.map((gp, idx) => {
    const gpName = normalizeForSyncMatch(gp.name);
    let matchIdx = -1;

    // 1. Exact index match when name also matches
    const sameIdxPlayer = aPlayers[idx];
    if (
      sameIdxPlayer &&
      !usedAIndices.has(idx) &&
      normalizeForSyncMatch(sameIdxPlayer.name) === gpName
    ) {
      matchIdx = idx;
    }

    // 2. Unclaimed player with matching name (and matching jersey number if present)
    if (matchIdx === -1 && gpName) {
      matchIdx = aPlayers.findIndex(
        (ap, i) =>
          !usedAIndices.has(i) &&
          normalizeForSyncMatch(ap.name) === gpName &&
          (!gp.jerseyNumber || !ap.jerseyNumber || ap.jerseyNumber === gp.jerseyNumber)
      );
      if (matchIdx === -1) {
        matchIdx = aPlayers.findIndex(
          (ap, i) => !usedAIndices.has(i) && normalizeForSyncMatch(ap.name) === gpName
        );
      }
    }

    if (matchIdx === -1) return gp;
    usedAIndices.add(matchIdx);
    const ap = aPlayers[matchIdx];
    const gpMedia = Array.isArray(gp.mediaGallery) ? gp.mediaGallery : [];
    const apMedia = Array.isArray(ap.mediaGallery) ? ap.mediaGallery : [];

    const name = preferRichSheetText(gp.name, ap.name, hasLiveAppsScript);
    const firstName = preferRichSheetText(gp.firstName, ap.firstName, hasLiveAppsScript) || undefined;
    const lastName = preferRichSheetText(gp.lastName, ap.lastName, hasLiveAppsScript) || undefined;
    const rank = preferRichSheetText(gp.rank, ap.rank, hasLiveAppsScript);
    const branch = preferRichSheetText(gp.branch, ap.branch, hasLiveAppsScript);
    const position = preferRichSheetText(gp.position, ap.position, hasLiveAppsScript);
    const tierTab = preferRichSheetText(gp.tierTab, ap.tierTab, hasLiveAppsScript);
    const hometown = preferRichSheetText(gp.hometown, ap.hometown, hasLiveAppsScript) || undefined;
    const yearsOfService = preferRichSheetText(gp.yearsOfService, ap.yearsOfService, hasLiveAppsScript);
    const bio = preferRichSheetText(gp.bio, ap.bio, hasLiveAppsScript);
    const whatWarriorsMeans = preferRichSheetText(
      gp.whatWarriorsMeans,
      ap.whatWarriorsMeans,
      hasLiveAppsScript
    );
    const experience = preferRichSheetText(gp.experience, ap.experience, hasLiveAppsScript) || undefined;
    const preferredContact =
      preferRichSheetText(gp.preferredContact, ap.preferredContact, hasLiveAppsScript) || undefined;
    const questionsInfo =
      preferRichSheetText(gp.questionsInfo, ap.questionsInfo, hasLiveAppsScript) || undefined;
    const phone = preferRichSheetText(gp.phone, ap.phone, hasLiveAppsScript) || undefined;
    const email = preferRichSheetText(gp.email, ap.email, hasLiveAppsScript) || undefined;
    const shortCaption = [
      rank,
      branch,
      gp.jerseyNumber ? `#${gp.jerseyNumber}` : '',
      position,
      hometown || '',
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      ...gp,
      name,
      firstName,
      lastName,
      rank,
      branch,
      position,
      tierTab,
      hometown,
      yearsOfService,
      shortCaption,
      bio,
      whatWarriorsMeans,
      isTestimonyFeatured: Boolean(whatWarriorsMeans),
      jerseyPhotoUrl: gp.jerseyPhotoUrl || ap.jerseyPhotoUrl,
      profilePictureUrl: gp.profilePictureUrl || ap.profilePictureUrl,
      militaryPhotoUrl: gp.militaryPhotoUrl || ap.militaryPhotoUrl,
      preferredContact,
      questionsInfo,
      experience,
      phone,
      email,
      mediaGallery: gpMedia.length > 0 ? gpMedia : apMedia,
    };
  });

  const mergeStaffCategory = (category: 'Board' | 'Coach'): StaffMember[] => {
    const gList = gStaff.filter((s) => s.category === category);
    const aList = aStaff.filter((s) => s.category === category);
    if (gList.length === 0 && aList.length > 0 && !gDetectedTabs.includes(category)) {
      return aList;
    }
    return gList.map((gs, idx) => {
      const sameIdx = aList[idx];
      const gsKey = normalizeForSyncMatch(gs.name);
      const match =
        (sameIdx && normalizeForSyncMatch(sameIdx.name) === gsKey ? sameIdx : undefined) ||
        aList.find(
          (as) => gsKey && normalizeForSyncMatch(as.name) === gsKey
        ) ||
        aList[idx];
      if (!match) return gs;
      return {
        ...gs,
        name: preferRichSheetText(gs.name, match.name, hasLiveAppsScript),
        role: preferRichSheetText(gs.role, match.role, hasLiveAppsScript),
        caption: preferRichSheetText(gs.caption, match.caption, hasLiveAppsScript),
        branchOrBackground:
          preferRichSheetText(gs.branchOrBackground, match.branchOrBackground, hasLiveAppsScript) ||
          undefined,
        rank: preferRichSheetText(gs.rank, match.rank, hasLiveAppsScript) || undefined,
        serviceEra:
          preferRichSheetText(gs.serviceEra, match.serviceEra, hasLiveAppsScript) || undefined,
        hometown: preferRichSheetText(gs.hometown, match.hometown, hasLiveAppsScript) || undefined,
        whatWarriorMeans:
          preferRichSheetText(gs.whatWarriorMeans, match.whatWarriorMeans, hasLiveAppsScript) ||
          undefined,
        photoUrl: gs.photoUrl || match.photoUrl,
        militaryPhotoUrl: gs.militaryPhotoUrl || match.militaryPhotoUrl,
        mediaGallery:
          gs.mediaGallery && gs.mediaGallery.length > 0 ? gs.mediaGallery : match.mediaGallery,
      };
    });
  };

  const staff = [...mergeStaffCategory('Board'), ...mergeStaffCategory('Coach')];

  const allEnrichedEvents = [...aEvents, ...aPastEvents];
  const events = gEvents.map((ge, idx) => {
    const geKey = getEventCanonicalKey(ge);
    const geTitleKey = normalizeForSyncMatch(ge.title);
    const match =
      allEnrichedEvents.find(
        (ae) =>
          (geKey && getEventCanonicalKey(ae) === geKey) ||
          (geTitleKey && normalizeForSyncMatch(ae.title) === geTitleKey)
      ) || aEvents[idx];
    if (!match) return ge;
    return {
      ...ge,
      title: preferRichSheetText(ge.title, match.title, hasLiveAppsScript),
      date: preferRichSheetText(ge.date, match.date, hasLiveAppsScript),
      time: preferRichSheetText(ge.time, match.time, hasLiveAppsScript) || undefined,
      location: preferRichSheetText(ge.location, match.location, hasLiveAppsScript),
      category: preferRichSheetText(ge.category, match.category, hasLiveAppsScript),
      description: preferRichSheetText(ge.description, match.description, hasLiveAppsScript),
      status: preferRichSheetText(ge.status, match.status, hasLiveAppsScript) || undefined,
      externalUrl: preferResolvedUrl(ge.externalUrl, match.externalUrl, hasLiveAppsScript),
      imageUrl: ge.imageUrl || match.imageUrl,
    };
  });

  const fans = gFans.map((gf, idx) => {
    const gfKey = normalizeForSyncMatch(gf.title);
    const match =
      aFans.find((af) => gfKey && normalizeForSyncMatch(af.title) === gfKey) || aFans[idx];
    if (!match) return gf;
    return {
      ...gf,
      title: preferRichSheetText(gf.title, match.title, hasLiveAppsScript),
      roleLabel:
        preferRichSheetText(gf.roleLabel, match.roleLabel, hasLiveAppsScript) || undefined,
      relatedPlayer:
        preferRichSheetText(gf.relatedPlayer, match.relatedPlayer, hasLiveAppsScript) || undefined,
      caption: preferRichSheetText(gf.caption, match.caption, hasLiveAppsScript),
      photoUrl: gf.photoUrl || match.photoUrl,
    };
  });

  const sponsors = gSponsors.map((gs, idx) => {
    const sameIdx = aSponsors[idx];
    const gsKey = normalizeForSyncMatch(gs.name);
    const match =
      (sameIdx && normalizeForSyncMatch(sameIdx.name) === gsKey ? sameIdx : undefined) ||
      aSponsors.find((as) => gsKey && normalizeForSyncMatch(as.name) === gsKey) ||
      aSponsors[idx];
    if (!match) return gs;
    const message =
      preferRichSheetText(
        gs.message || gs.description,
        match.message || match.description,
        hasLiveAppsScript
      ) || undefined;
    return {
      ...gs,
      name: preferRichSheetText(gs.name, match.name, hasLiveAppsScript),
      tier: preferRichSheetText(gs.tier, match.tier, hasLiveAppsScript),
      description: message || '',
      message,
      website: preferResolvedUrl(gs.website, match.website, hasLiveAppsScript),
      logoUrl: gs.logoUrl || match.logoUrl,
    };
  });

  const detectedTabs = Array.from(new Set([...gDetectedTabs, ...aDetectedTabs]));

  // Any event currently active with Past Event unchecked in live g.events must NOT remain in pastEvents
  const liveUpcomingKeys = new Set(
    events
      .filter((ev) => ev.isPast === false)
      .map((ev) => getEventCanonicalKey(ev) || ev.id)
  );

  // Merge server/archived pastEvents without ever keeping unchecked events in pastEvents
  const mergedPastMap = new Map<string, ClubEvent>();
  const addPastCandidate = (ev: ClubEvent) => {
    const key = getEventCanonicalKey(ev);
    if (!key || liveUpcomingKeys.has(key)) return;
    const existing = mergedPastMap.get(key);
    if (!existing) {
      mergedPastMap.set(key, { ...ev, isPast: true });
    } else {
      mergedPastMap.set(key, {
        ...existing,
        ...ev,
        title: preferRichSheetText(existing.title, ev.title, hasLiveAppsScript),
        date: preferRichSheetText(existing.date, ev.date, hasLiveAppsScript),
        time: preferRichSheetText(existing.time, ev.time, hasLiveAppsScript) || undefined,
        location: preferRichSheetText(existing.location, ev.location, hasLiveAppsScript),
        category: preferRichSheetText(existing.category, ev.category, hasLiveAppsScript),
        description: preferRichSheetText(existing.description, ev.description, hasLiveAppsScript),
        status: preferRichSheetText(existing.status, ev.status, hasLiveAppsScript) || undefined,
        externalUrl: preferResolvedUrl(existing.externalUrl, ev.externalUrl, hasLiveAppsScript),
        imageUrl: ev.imageUrl || existing.imageUrl,
        archivedAt: ev.archivedAt || existing.archivedAt,
        isPast: true,
      });
    }
  };
  gPastEvents.forEach(addPastCandidate);
  aPastEvents.forEach(addPastCandidate);

  // Home Slides: Apps Script sees in-cell CellImage photos even when gviz/tq omits them
  let homeSlides: HomeSlide[] = [];
  if (appsScriptRes && aSlides.length > 0 && gSlides.length === 0) {
    homeSlides = aSlides;
  } else if (gSlides.length > 0) {
    homeSlides = gSlides.map((gs, idx) => {
      const gsKey = normalizeForSyncMatch(gs.title);
      const match =
        aSlides.find((as) => gsKey && normalizeForSyncMatch(as.title) === gsKey) || aSlides[idx];
      if (!match) return gs;
      return {
        ...gs,
        title: preferRichSheetText(gs.title, match.title, hasLiveAppsScript),
        caption: preferRichSheetText(gs.caption, match.caption, hasLiveAppsScript),
        tag: preferRichSheetText(gs.tag, match.tag, hasLiveAppsScript) || undefined,
        dateLabel: preferRichSheetText(gs.dateLabel, match.dateLabel, hasLiveAppsScript) || undefined,
        imageUrl: gs.imageUrl || match.imageUrl,
      };
    });
  } else {
    homeSlides = aSlides;
  }

  return {
    players,
    staff,
    events,
    pastEvents: Array.from(mergedPastMap.values()),
    homeSlides,
    eventsTabPresent: Boolean(g.eventsTabPresent || a.eventsTabPresent),
    fans,
    sponsors,
    detectedTabs,
  };
}

const MONTH_INDEX_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

/**
 * Normalizes an event into a canonical key (`title|date|location`) for deduplicating
 * live and archived/deleted events across syncs.
 */
export function getEventCanonicalKey(ev: Pick<ClubEvent, 'title' | 'date' | 'location'>): string {
  const title = stripMarkdownSyntax(ev.title).toLowerCase().replace(/\s+/g, ' ');
  const date = stripMarkdownSyntax(ev.date).toLowerCase().replace(/\s+/g, ' ');
  const location = stripMarkdownSyntax(ev.location).toLowerCase().replace(/\s+/g, ' ');
  if (!title && !date && !location) return '';
  return `${title}|${date}|${location}`;
}

function parseSingleEventDate(
  part: string,
  fallbackYear: number,
  fallbackMonth?: number
): Date | null {
  const cleaned = part
    .replace(/\b(\d+)(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;

  // 1. YYYY-MM-DD
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]) - 1;
    const d = Number(isoMatch[3]);
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // 2. MM/DD/YYYY or MM/DD/YY or MM/DD
  const slashMatch = cleaned.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?$/);
  if (slashMatch) {
    const m = Number(slashMatch[1]) - 1;
    const d = Number(slashMatch[2]);
    let y = fallbackYear;
    if (slashMatch[3]) {
      const rawY = Number(slashMatch[3]);
      y = rawY < 100 ? 2000 + rawY : rawY;
    }
    const dt = new Date(y, m, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  // 3. "25 APR", "25 APR 2026"
  const dayMonthMatch = cleaned.match(/^(\d{1,2})\s+([a-zA-Z]+)(?:\s+(\d{2,4}))?$/);
  if (dayMonthMatch) {
    const d = Number(dayMonthMatch[1]);
    const m = MONTH_INDEX_MAP[dayMonthMatch[2].toLowerCase()];
    if (m !== undefined) {
      let y = fallbackYear;
      if (dayMonthMatch[3]) {
        const rawY = Number(dayMonthMatch[3]);
        y = rawY < 100 ? 2000 + rawY : rawY;
      }
      const dt = new Date(y, m, d);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
  }

  // 4. "APR 25", "April 25 2026"
  const monthDayMatch = cleaned.match(/^([a-zA-Z]+)\s+(\d{1,2})(?:\s+(\d{2,4}))?$/);
  if (monthDayMatch) {
    const m = MONTH_INDEX_MAP[monthDayMatch[1].toLowerCase()];
    const d = Number(monthDayMatch[2]);
    if (m !== undefined) {
      let y = fallbackYear;
      if (monthDayMatch[3]) {
        const rawY = Number(monthDayMatch[3]);
        y = rawY < 100 ? 2000 + rawY : rawY;
      }
      const dt = new Date(y, m, d);
      return Number.isNaN(dt.getTime()) ? null : dt;
    }
  }

  // 5. Day-only right side of a range like "Apr 22 - 25, 2026" -> "25 2026" or "25"
  const dayOnlyMatch = cleaned.match(/^(\d{1,2})(?:\s+(\d{4}))?$/);
  if (dayOnlyMatch && fallbackMonth !== undefined) {
    const d = Number(dayOnlyMatch[1]);
    const y = dayOnlyMatch[2] ? Number(dayOnlyMatch[2]) : fallbackYear;
    const dt = new Date(y, fallbackMonth, d);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  return null;
}

/**
 * Parses an event date string (including multi-day ranges like "22 APR - 25 APR",
 * "Apr 22 - 25, 2026", "11/25/2026", or "2026-11-25") into its end calendar date.
 */
export function parseEventEndDate(
  dateStr?: string,
  referenceNow: Date = new Date()
): Date | null {
  const raw = String(dateStr || '').trim();
  if (!raw || /^(tbd|tba|coming soon|to be announced)$/i.test(raw)) {
    return null;
  }

  const explicitYearMatch = raw.match(/\b(20\d{2})\b/);
  const fallbackYear = explicitYearMatch ? Number(explicitYearMatch[1]) : referenceNow.getFullYear();

  // Check if ISO single date first so YYYY-MM-DD isn't split on hyphen
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(raw)) {
    return parseSingleEventDate(raw, fallbackYear);
  }

  const rangeParts = raw.split(/\s*(?:–|—|\bto\b|\bthrough\b|-(?=\s*[a-zA-Z0-9]))\s*/i).filter(Boolean);
  if (rangeParts.length >= 2) {
    const startDate = parseSingleEventDate(rangeParts[0], fallbackYear);
    const endPart = rangeParts[rangeParts.length - 1];
    const endDate = parseSingleEventDate(
      endPart,
      fallbackYear,
      startDate ? startDate.getMonth() : undefined
    );
    if (endDate) return endDate;
    if (startDate) return startDate;
  }

  return parseSingleEventDate(raw, fallbackYear);
}

/**
 * Returns true if an event should appear under "Past Events":
 * - Explicitly flagged as past/deleted/archived/completed
 * - Or its parsed calendar end date is strictly before today
 */
export function isEventPast(
  event: ClubEvent,
  referenceNow: Date = new Date()
): boolean {
  if (event.isPast === true) return true;
  if (event.isPast === false) return false;
  if (/\b(past|completed|archived|deleted|ended|finished)\b/i.test(`${event.status || ''} ${event.category || ''}`)) {
    return true;
  }
  const endDate = parseEventEndDate(event.date, referenceNow);
  if (!endDate) return false;

  const startOfToday = new Date(
    referenceNow.getFullYear(),
    referenceNow.getMonth(),
    referenceNow.getDate()
  );
  return endDate.getTime() < startOfToday.getTime();
}

/**
 * Splits events into two distinct sorted lists:
 * - `upcoming`: active future/today/TBA events (soonest first)
 * - `past`: past or deleted/archived events (most recent first, capped at maxPastEvents = 3)
 */
export function splitAndSortEvents(
  activeEvents: ClubEvent[],
  archivedPastEvents: ClubEvent[] = [],
  referenceNow: Date = new Date(),
  maxPastEvents = 3
): { upcoming: ClubEvent[]; past: ClubEvent[] } {
  const upcoming: ClubEvent[] = [];
  const pastMap = new Map<string, ClubEvent>();

  const upsertPast = (ev: ClubEvent) => {
    const key = getEventCanonicalKey(ev) || ev.id;
    const normalized: ClubEvent = { ...ev, isPast: true };
    const existing = pastMap.get(key);
    if (!existing) {
      pastMap.set(key, normalized);
    } else {
      pastMap.set(key, {
        ...existing,
        ...normalized,
        imageUrl: normalized.imageUrl || existing.imageUrl,
        archivedAt: normalized.archivedAt || existing.archivedAt,
      });
    }
  };

  for (const ev of activeEvents || []) {
    if (isEventPast(ev, referenceNow)) {
      upsertPast(ev);
    } else {
      upcoming.push(ev);
    }
  }

  // Only include archived/deleted events that are not currently active & upcoming
  const upcomingKeys = new Set(
    upcoming.map((ev) => getEventCanonicalKey(ev) || ev.id)
  );
  for (const archived of archivedPastEvents || []) {
    const key = getEventCanonicalKey(archived) || archived.id;
    if (!upcomingKeys.has(key)) {
      upsertPast(archived);
    }
  }

  upcoming.sort((a, b) => {
    const da = parseEventEndDate(a.date, referenceNow);
    const db = parseEventEndDate(b.date, referenceNow);
    if (da && db) return da.getTime() - db.getTime();
    if (da) return -1;
    if (db) return 1;
    return 0;
  });

  const getPastSortTime = (ev: ClubEvent): number => {
    const parsed = parseEventEndDate(ev.date, referenceNow);
    if (parsed) return parsed.getTime();
    if (ev.archivedAt) {
      const archivedMs = Date.parse(ev.archivedAt);
      if (!Number.isNaN(archivedMs)) return archivedMs;
    }
    return 0;
  };

  const past = Array.from(pastMap.values())
    .sort((a, b) => getPastSortTime(b) - getPastSortTime(a))
    .slice(0, maxPastEvents);

  return { upcoming, past };
}


