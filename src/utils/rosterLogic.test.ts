import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXACT_SHEET_HEADERS,
  extractSpreadsheetId,
  formatReplaceTag,
  parseSheetRowsToPlayers,
  parseSheetRowsToSponsors,
  parseSheetRowsToHomeSlides,
  parseAppsScriptPayload,
  filterPlayers,
  isValidWebsiteUrl,
  normalizeWebsiteUrl,
  normalizeSheetImageUrl,
  splitMediaUrlsCell,
  mergeDynamicSyncResults,
  parseEventEndDate,
  isEventPast,
  splitAndSortEvents,
  unwrapHyperlinkOrMarkdownUrl,
  resolveSafeExternalHref,
} from './rosterLogic.ts';
import {
  sanitizeMarkdownHref,
  extractMarkdownPlainText,
} from '../components/SheetMarkdown.tsx';
import {
  validateWarriorApplicationInput,
  verifyAntiSpamSubmission,
  isValidEmailAddress,
  isValidPhoneNumber,
  containsSpamPatterns,
} from './formSecurity.ts';

const BECOME_WARRIOR_HEADERS = [
  'Verified',
  'FirstName',
  'LastName',
  'Branch',
  'Phone',
  'Email',
  'PreferredContact',
  'Experience',
  'QuestionsInfo',
] as const;

test('extractSpreadsheetId extracts exact user spreadsheet ID', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1-qP7fgEI1mvwjE8cplR9_Rn-9tnHFaBP3beH6ETZC7s/edit?usp=drivesdk'
    ),
    '1-qP7fgEI1mvwjE8cplR9_Rn-9tnHFaBP3beH6ETZC7s'
  );
});

test('parseSheetRowsToPlayers matches exact spaced headers from Garden_State_Warriors_Roster and WhatWarriorMeans', () => {
  assert.deepEqual(EXACT_SHEET_HEADERS, [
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
  ]);

  const rows = [
    [...EXACT_SHEET_HEADERS],
    [
      'Miller',
      'James',
      '21',
      'F',
      'Captains',
      'U.S. Army',
      'CPT',
      '2012-2020',
      'Morristown, NJ',
      'Captain',
      'https://example.com/jersey.jpg',
      '',
      'Verified bio from sheet.',
      'Verified WhatWarriorMeans testimony.',
      'https://example.com/media1.jpg',
      'Text, Email',
      'Available for all tournaments.',
      '10 years travel and college club hockey.',
      '(973) 555-0100',
      'jmiller@example.com',
      'https://example.com/profile-pic.jpg',
    ],
    // Partial row with only First Name and Profile Picture filled (no JerseyPhotoUrl yet)
    ['', 'Alex', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'https://example.com/alex-profile.jpg'],
  ];

  const players = parseSheetRowsToPlayers(rows, 'Sheet1');
  assert.equal(players.length, 2);
  assert.equal(players[0].name, 'James Miller');
  assert.equal(players[0].jerseyPhotoUrl, 'https://example.com/jersey.jpg');
  assert.equal(players[0].profilePictureUrl, 'https://example.com/profile-pic.jpg');
  assert.equal(players[0].whatWarriorsMeans, 'Verified WhatWarriorMeans testimony.');
  assert.equal(players[0].preferredContact, 'Text, Email');
  assert.equal(players[0].questionsInfo, 'Available for all tournaments.');
  assert.equal(players[0].experience, '10 years travel and college club hockey.');
  assert.equal(players[0].phone, '(973) 555-0100');
  assert.equal(players[0].email, 'jmiller@example.com');
  assert.equal(players[0].roleBadge, 'Captain');
  assert.equal(players[1].name, 'Alex');
  assert.equal(players[1].jerseyPhotoUrl, undefined);
  assert.equal(players[1].profilePictureUrl, 'https://example.com/alex-profile.jpg');
});

test('parseAppsScriptPayload returns empty arrays when sheet only has header row so temporary placeholders are shown', () => {
  const emptySheetPayload = {
    title: 'Garden State Warriors Roster',
    tabs: ['Sheet1'],
    sheets: {
      Sheet1: [[...EXACT_SHEET_HEADERS]],
    },
  };

  const parsed = parseAppsScriptPayload(emptySheetPayload);
  assert.equal(parsed.players.length, 0);
  assert.equal(parsed.staff.length, 0);
});

test('filterPlayers filters by tierTab, rankFilter, and searchQuery', () => {
  const rows = [
    [...EXACT_SHEET_HEADERS],
    ['One', 'Player', '21', 'F', 'Alpha', 'U.S. Army', 'CPT', '', '', '', '', '', '', '', '', '', ''],
    ['Two', 'Player', '82', 'D', 'Bravo', 'U.S. Navy', 'PO1', '', '', '', '', '', '', '', '', '', ''],
  ];
  const players = parseSheetRowsToPlayers(rows);
  assert.equal(filterPlayers(players, { rankFilter: 'PO1' }).length, 1);
  assert.equal(filterPlayers(players, { tierTab: 'Alpha' }).length, 1);
  assert.equal(filterPlayers(players, { searchQuery: '82' }).length, 1);
});

test('parseSheetRowsToSponsors only returns sponsors where Verified checkbox is checked (TRUE) and parses Website & Message', () => {
  const rows = [
    ['Verified', 'Timestamp', 'Submitted', 'Name', 'Phone', 'Email', 'Preferred Contact', 'Website', 'Message', 'LogoUrl', 'Tier'],
    ['FALSE', '11/5/2026, 9:30 AM', '11/5/2026, 9:30 AM', 'Pending Sponsor', '555-1111', 'pending@example.com', 'Email', 'https://pending.com', 'Pending message', 'data:image/png;base64,abc', 'Bronze Sponsor'],
    ['TRUE', '11/5/2026, 9:35 AM', '11/5/2026, 9:35 AM', 'Approved Sponsor', '555-2222', 'approved@example.com', 'Text, Call', 'www.approved.org', 'Proud to support NJ veterans!', 'https://example.com/logo.png', 'Gold Sponsor'],
  ];
  const sponsors = parseSheetRowsToSponsors(rows);
  assert.equal(sponsors.length, 1);
  assert.equal(sponsors[0].name, 'Approved Sponsor');
  assert.equal(sponsors[0].website, 'www.approved.org');
  assert.equal(sponsors[0].message, 'Proud to support NJ veterans!');
  assert.equal(sponsors[0].logoUrl, 'https://example.com/logo.png');
  assert.equal(sponsors[0].tier, 'Gold Sponsor');
});

test('parseAppsScriptPayload ignores Become Warrior tab directly and reads verified players appended into Garden State Warriors Roster tab', () => {
  const payload = {
    title: 'Garden State Warriors Roster',
    tabs: ['Garden State Warriors Roster', 'Become Warrior'],
    sheets: {
      'Garden State Warriors Roster': [
        [...EXACT_SHEET_HEADERS],
        ['Miller', 'James', '21', 'F', 'Alpha', 'U.S. Army', 'CPT', '2012-2020', 'Morristown, NJ', 'Captain', '', '', 'Existing roster player.', '', '', 'Email', '', 'College Hockey', '(973) 555-0100', 'jmiller@example.com'],
        // Row written by Apps Script into the last available row of Garden State Warriors Roster
        [
          'Rivera',
          'Carlos',
          '',
          '',
          '',
          'U.S. Navy',
          'PO1',
          '2014-2022',
          'Hoboken, NJ',
          'Purple Heart',
          '',
          'https://firestore.googleapis.com/v1/projects/gen-lang-client-0103247541/databases/ai-studio-1d56a7c8-3851-4214-ae04-c41254eeb012/documents/sponsor_assets/wr_carlos_mil',
          'Served 8 years aboard USS New Jersey.',
          'Brotherhood on and off the ice.',
          'https://firestore.googleapis.com/v1/projects/gen-lang-client-0103247541/databases/ai-studio-1d56a7c8-3851-4214-ae04-c41254eeb012/documents/sponsor_assets/wr_carlos_m1, https://firestore.googleapis.com/v1/projects/gen-lang-client-0103247541/databases/ai-studio-1d56a7c8-3851-4214-ae04-c41254eeb012/documents/sponsor_assets/wr_carlos_m2',
          'Text, Call',
          'Needs right-handed sticks.',
          'Played 5 years adult league defense.',
          '(973) 555-0199',
          'carlos@gardenstatewarriors.org',
        ],
      ],
      'Become Warrior': [
        [...BECOME_WARRIOR_HEADERS],
        [
          'TRUE',
          'Applicant',
          'Unmerged',
          'U.S. Marine Corps',
          '(973) 555-0199',
          'applicant@example.com',
          'Text, Email',
          'Played adult rec league defense for 4 years.',
          'Looking forward to skating with the team.',
        ],
      ],
      Roster: [
        [...EXACT_SHEET_HEADERS],
        [
          'Doe',
          'John',
          '',
          '',
          'Alpha',
          'U.S. Army',
          'SGT',
          '2012-2016',
          'Newark, NJ',
          'Veteran',
          '',
          '',
          'Leftover duplicate Roster tab player should be ignored',
          'Quote',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
      ],
    },
  };

  const parsed = parseAppsScriptPayload(payload);
  assert.equal(parsed.players.length, 2);
  const johnDoe = parsed.players.find((p) => p.name === 'John Doe');
  assert.equal(johnDoe, undefined, 'Leftover duplicate Roster tab should be ignored when Garden State Warriors Roster tab exists');
  const carlos = parsed.players.find((p) => p.name === 'Carlos Rivera');
  assert.ok(carlos, 'Player row in Garden State Warriors Roster tab should be parsed');
  assert.equal(carlos.jerseyNumber, '');
  assert.equal(carlos.position, '');
  assert.equal(carlos.tierTab, '');
  assert.equal(carlos.jerseyPhotoUrl, undefined);
  assert.equal(carlos.branch, 'U.S. Navy');
  assert.equal(carlos.rank, 'PO1');
  assert.equal(carlos.preferredContact, 'Text, Call');
  assert.equal(carlos.questionsInfo, 'Needs right-handed sticks.');
  assert.equal(carlos.experience, 'Played 5 years adult league defense.');
  assert.equal(carlos.phone, '(973) 555-0199');
  assert.equal(carlos.email, 'carlos@gardenstatewarriors.org');
  assert.equal(carlos.militaryPhotoUrl, '/api/firebase-image?id=wr_carlos_mil');
  assert.equal(carlos.mediaGallery.length, 2);
});

test('formSecurity validates non-empty fields, email/phone formats, honeypot, fill-time, and math challenge', () => {
  assert.equal(isValidEmailAddress('warrior@gardenstatewarriors.org'), true);
  assert.equal(isValidEmailAddress('bad-email'), false);
  assert.equal(isValidPhoneNumber('(973) 555-0199'), true);
  assert.equal(isValidPhoneNumber('123'), false);
  assert.equal(containsSpamPatterns('Normal veteran hockey inquiry message.'), false);
  assert.equal(containsSpamPatterns('<script>alert(1)</script>'), true);

  // Reject empty Become a Warrior form
  const emptyCheck = validateWarriorApplicationInput({
    firstName: '',
    lastName: '',
    branch: '',
    phone: '',
    email: '',
    preferredContact: [],
    experience: '',
    questionsInfo: '',
  });
  assert.equal(emptyCheck.ok, false);

  // Accept valid Become a Warrior form
  const validCheck = validateWarriorApplicationInput({
    firstName: 'Carlos',
    lastName: 'Rivera',
    branch: 'U.S. Navy',
    phone: '(973) 555-0199',
    email: 'carlos@gardenstatewarriors.org',
    preferredContact: ['Text', 'Email'],
    experience: 'Played 5 years of adult league hockey as defenseman.',
    questionsInfo: 'Available for weekend practices.',
  });
  assert.equal(validCheck.ok, true);

  // Reject honeypot bot fill
  const honeypotCheck = verifyAntiSpamSubmission({
    formKey: 'warrior',
    honeypotValue: 'http://spambot.ru',
    formLoadedAt: Date.now() - 10000,
    captchaToken: 'google-recaptcha-token-xyz',
    payloadFingerprint: 'fp1',
  });
  assert.equal(honeypotCheck.ok, false);

  // Reject missing Google reCAPTCHA token
  const missingCaptchaCheck = verifyAntiSpamSubmission({
    formKey: 'warrior',
    honeypotValue: '',
    formLoadedAt: Date.now() - 10000,
    captchaToken: '',
    payloadFingerprint: 'fp1',
  });
  assert.equal(missingCaptchaCheck.ok, false);
});

test('isValidWebsiteUrl validates valid website URLs via regex and rejects invalid strings', () => {
  assert.equal(isValidWebsiteUrl('https://www.gardenstatewarriors.org'), true);
  assert.equal(isValidWebsiteUrl('www.example.com/sponsors'), true);
  assert.equal(isValidWebsiteUrl('example.org'), true);
  assert.equal(isValidWebsiteUrl('not a website'), false);
  assert.equal(isValidWebsiteUrl('http://invalid'), false);
  assert.equal(normalizeWebsiteUrl('www.example.com'), 'https://www.example.com');
  assert.equal(normalizeWebsiteUrl('https://example.com'), 'https://example.com');
});

test('normalizeSheetImageUrl and splitMediaUrlsCell handle Firebase server URLs, in-cell IMAGE formulas, Drive URLs, and reject local base64', () => {
  assert.equal(
    normalizeSheetImageUrl('=IMAGE("https://lh3.googleusercontent.com/d/abc123")'),
    'https://lh3.googleusercontent.com/d/abc123'
  );
  assert.equal(
    normalizeSheetImageUrl('https://drive.google.com/file/d/1xyz987/view?usp=sharing'),
    'https://lh3.googleusercontent.com/d/1xyz987'
  );
  assert.equal(
    normalizeSheetImageUrl('https://ais-dev-example.run.app/api/firebase-image?id=sp_1730829500_logo'),
    '/api/firebase-image?id=sp_1730829500_logo'
  );
  assert.equal(
    normalizeSheetImageUrl(
      'https://firestore.googleapis.com/v1/projects/gen-lang-client-0103247541/databases/ai-studio-1d56a7c8-3851-4214-ae04-c41254eeb012/documents/sponsor_assets/sp_1730829500_logo'
    ),
    '/api/firebase-image?id=sp_1730829500_logo'
  );
  assert.equal(normalizeSheetImageUrl('data:image/png;base64,iVBORw0KGgo='), '');
  assert.deepEqual(
    splitMediaUrlsCell('=IMAGE("https://lh3.googleusercontent.com/d/singlePhoto")'),
    ['https://lh3.googleusercontent.com/d/singlePhoto']
  );
  assert.deepEqual(
    splitMediaUrlsCell('https://example.com/one.jpg, https://drive.google.com/file/d/2abc/view'),
    ['https://example.com/one.jpg', 'https://lh3.googleusercontent.com/d/2abc']
  );
  assert.equal(
    normalizeSheetImageUrl('https://docs.google.com/sheets-images-rt/ADdU-xyz=s2048?key=abc123'),
    'https://docs.google.com/sheets-images-rt/ADdU-xyz=s900?key=abc123'
  );
});

test('formatReplaceTag formats missing media and text instructions accurately', () => {
  assert.equal(
    formatReplaceTag('team photos from their social media page(s)', 'images'),
    '[Replace with team photos from their social media page(s) - images]'
  );
});

test('parseAppsScriptPayload preserves Board and Staff bio captions including bracketed text from Google Sheets', () => {
  const payload = {
    title: 'Garden State Warriors Roster',
    tabs: ['Board', 'Coaches'],
    sheets: {
      Board: [
        ['Role', 'Name', 'Caption', 'PhotoUrl', 'Military Branch', 'Military Rank'],
        ['President', 'Scott Dadain', '[Bio Inserted Here]', 'https://drive.google.com/file/d/1w7k-6g7ck2bCFvySTVrLTYfti5J6O56r/view', 'Navy', ''],
        ['Treasurer', 'Matthew Burg', 'Dedicated veteran leader and treasurer.', 'https://drive.google.com/file/d/1HIYjjrhtQhuiPZoXxY91ee85G-1FlQMM/view', 'Air Force', 'SMSgt/E-8'],
      ],
      Coaches: [
        ['Role', 'Name', 'Caption', 'PhotoUrl', 'Military Branch', 'Military Rank'],
        ['Head Coach', '[Insert Name]', 'Head coaching bio caption.', 'https://drive.google.com/file/d/1w7k-6g7ck2bCFvySTVrLTYfti5J6O56r/view', 'Army', ''],
      ],
    },
  };

  const parsed = parseAppsScriptPayload(payload);
  assert.equal(parsed.staff.length, 3);
  const president = parsed.staff.find((s) => s.role === 'President');
  assert.ok(president);
  assert.equal(president.name, 'Scott Dadain');
  assert.equal(president.caption, '[Bio Inserted Here]');
  assert.equal(president.branchOrBackground, 'Navy');

  const treasurer = parsed.staff.find((s) => s.role === 'Treasurer');
  assert.ok(treasurer);
  assert.equal(treasurer.caption, 'Dedicated veteran leader and treasurer.');
  assert.equal(treasurer.rank, 'SMSgt/E-8');

  const coach = parsed.staff.find((s) => s.category === 'Coach');
  assert.ok(coach);
  assert.equal(coach.name, '[Insert Name]');
  assert.equal(coach.caption, 'Head coaching bio caption.');
});

test('mergeDynamicSyncResults preserves in-cell sheets-images-rt URLs across Apps Script timeouts and duplicate names without resurrecting deleted rows', () => {
  const gvizRes = parseAppsScriptPayload({
    sheets: {
      'Garden State Warriors Roster': [
        [...EXACT_SHEET_HEADERS],
        ['Smith', 'John', '11', 'F', '', 'Army', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
        ['Smith', 'John', '22', 'D', '', 'Navy', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ],
      Sponsors: [
        ['Verified', 'Timestamp', 'Submitted', 'Name', 'Phone', 'Email', 'Preferred Contact', 'Website', 'Message', 'LogoUrl', 'Tier'],
        ['TRUE', '11/5/2026', '11/5/2026', 'Sponsor Five', '', '', 'Email', '', 'Support!', '', ''],
      ],
    },
  });

  const appsScriptRes = parseAppsScriptPayload({
    sheets: {
      'Garden State Warriors Roster': [
        [...EXACT_SHEET_HEADERS],
        ['Smith', 'John', '11', 'F', '', 'Army', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'https://docs.google.com/sheets-images-rt/john11'],
        ['Smith', 'John', '22', 'D', '', 'Navy', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'https://docs.google.com/sheets-images-rt/john22'],
        ['Deleted', 'Player', '99', 'G', '', 'USMC', '', '', '', '', '', '', '', '', '', '', '', '', '', '', 'https://docs.google.com/sheets-images-rt/deleted99'],
      ],
      Sponsors: [
        ['Verified', 'Timestamp', 'Submitted', 'Name', 'Phone', 'Email', 'Preferred Contact', 'Website', 'Message', 'LogoUrl', 'Tier'],
        ['TRUE', '11/5/2026', '11/5/2026', 'Sponsor Five', '', '', 'Email', '', 'Support!', 'https://docs.google.com/sheets-images-rt/sponsor5', ''],
      ],
    },
  });

  const merged = mergeDynamicSyncResults(appsScriptRes, gvizRes);
  assert.ok(merged);
  assert.equal(merged.players.length, 2, 'Deleted player absent from gviz should not be resurrected');
  assert.equal(merged.players[0].profilePictureUrl, 'https://docs.google.com/sheets-images-rt/john11');
  assert.equal(merged.players[1].profilePictureUrl, 'https://docs.google.com/sheets-images-rt/john22');
  assert.equal(merged.sponsors[0].logoUrl, 'https://docs.google.com/sheets-images-rt/sponsor5');

  // Simulate a temporary Apps Script timeout (appsScriptRes === null) with cached previous state
  const timeoutMerged = mergeDynamicSyncResults(null, gvizRes, merged);
  assert.ok(timeoutMerged);
  assert.equal(timeoutMerged.players[0].profilePictureUrl, 'https://docs.google.com/sheets-images-rt/john11');
  assert.equal(timeoutMerged.players[1].profilePictureUrl, 'https://docs.google.com/sheets-images-rt/john22');
  assert.equal(timeoutMerged.sponsors[0].logoUrl, 'https://docs.google.com/sheets-images-rt/sponsor5');
});

test('parseEventEndDate, isEventPast, and splitAndSortEvents separate Upcoming vs top-3 Past/Deleted events', () => {
  const refNow = new Date(2026, 10, 18, 8, 0, 0); // Nov 18, 2026

  const parsedApr = parseEventEndDate('22 APR - 25 APR', refNow);
  assert.ok(parsedApr);
  assert.equal(parsedApr.getFullYear(), 2026);
  assert.equal(parsedApr.getMonth(), 3); // April
  assert.equal(parsedApr.getDate(), 25);

  const parsed = parseAppsScriptPayload({
    sheets: {
      Events: [
        ['Title', 'Date', 'Time', 'Location', 'Category', 'Description', 'FlyerUrl', 'ExternalUrl', 'Status'],
        ['USA Hockey National Warrior Tournament', '22 APR - 25 APR', '', 'Marlborough, MA', 'Tournament', '', '', '', ''],
        ['Winter Classic Scrimmage', '12/12/2026', '7:00 PM', 'Mennen Arena', 'Game', 'Home ice scrimmage.', '', '', ''],
        ['Summer Skate', '07/04/2026', '', 'Bridgewater, NJ', 'Practice', '', '', '', ''],
        ['Fall Kickoff', '09/15/2026', '', 'Newark, NJ', 'Event', '', '', '', ''],
        ['Deleted Flagged Event', '12/30/2026', '', 'Trenton, NJ', 'Event', '', '', '', 'Deleted'],
      ],
    },
    pastEvents: [
      {
        id: 'archived-deleted-1',
        title: 'Spring Charity Skate',
        date: '03/10/2026',
        location: 'Morristown, NJ',
        category: 'Fundraiser',
        description: 'Deleted from Events sheet after completion.',
        archivedAt: '2026-10-01T12:00:00.000Z',
        isPast: true,
      },
    ],
  });

  const { upcoming, past } = splitAndSortEvents(parsed.events, parsed.pastEvents, refNow, 3);
  assert.equal(upcoming.length, 1);
  assert.equal(upcoming[0].title, 'Winter Classic Scrimmage');
  assert.equal(isEventPast(upcoming[0], refNow), false);

  assert.equal(past.length, 3, 'Past Events should show at most 3 items');
  // Most recent past events come first (12/30/2026 marked Deleted -> 09/15/2026 -> 07/04/2026)
  assert.deepEqual(
    past.map((e) => e.title),
    ['Deleted Flagged Event', 'Fall Kickoff', 'Summer Skate']
  );
});

test('Past Event checkbox moves checked event to Past Events and Home Slides parses Google Sheet slide photos', () => {
  const refNow = new Date(2026, 10, 25, 8, 0, 0); // Nov 25, 2026

  const parsed = parseAppsScriptPayload({
    sheets: {
      Events: [
        ['Title', 'Date', 'Time', 'Location', 'Category', 'Description', 'FlyerUrl', 'ExternalUrl', 'Past Event'],
        ['Future Tournament', '01/15/2027', '6:00 PM', 'Newark, NJ', 'Tournament', 'Upcoming.', '', '', 'FALSE'],
        ['Checked Past Game', '12/15/2026', '8:00 PM', 'Morristown, NJ', 'Game', 'Checked manually via checkbox.', '', '', 'TRUE'],
      ],
      'Home Slides': [
        ['Title', 'Caption', 'ImageUrl', 'Tag', 'DateLabel'],
        ['Utica Warrior Classic', 'Team Championship Photo', 'https://docs.google.com/sheets-images-rt/slide1', '@njveteranhockey', 'Sep 2026'],
        ['', '', 'https://docs.google.com/sheets-images-rt/slide2', '', ''],
      ],
    },
  });

  const { upcoming, past } = splitAndSortEvents(parsed.events, parsed.pastEvents, refNow, 3);
  assert.deepEqual(upcoming.map((e) => e.title), ['Future Tournament']);
  assert.deepEqual(past.map((e) => e.title), ['Checked Past Game']);

  assert.equal(parsed.homeSlides.length, 2);
  assert.equal(parsed.homeSlides[0].title, 'Utica Warrior Classic');
  assert.equal(parsed.homeSlides[0].imageUrl, 'https://docs.google.com/sheets-images-rt/slide1');
  assert.equal(parsed.homeSlides[1].imageUrl, 'https://docs.google.com/sheets-images-rt/slide2');

  const rawSlides = parseSheetRowsToHomeSlides([
    ['Title', 'Caption', 'ImageUrl'],
    ['Slide A', 'Caption A', '=IMAGE("https://example.com/a.jpg")'],
  ]);
  assert.equal(rawSlides.length, 1);
  assert.equal(rawSlides[0].imageUrl, 'https://example.com/a.jpg');
});

test('Unchecking Past Event puts event back in Upcoming Events even if previously in Past Events or dated earlier', () => {
  const refNow = new Date(2026, 10, 25, 8, 0, 0); // Nov 25, 2026

  const stalePastCache = parseAppsScriptPayload({
    sheets: {
      Events: [
        ['Title', 'Date', 'Time', 'Location', 'Category', 'Description', 'FlyerUrl', 'ExternalUrl', 'Past Event'],
        ['Toy Drive Game', '09/15/2026', '6:00 PM', 'Toms River, NJ', 'Charity Game', 'Desc', 'https://docs.google.com/sheets-images-rt/toydrive', '', 'TRUE'],
      ],
    },
    pastEvents: [
      {
        id: 'event-0',
        title: 'Toy Drive Game',
        date: '09/15/2026',
        location: 'Toms River, NJ',
        imageUrl: 'https://docs.google.com/sheets-images-rt/toydrive',
        isPast: true,
      },
    ],
  });

  // Live gviz sees Past Event unchecked (FALSE)
  const liveUncheckedGviz = parseAppsScriptPayload({
    sheets: {
      Events: [
        ['Title', 'Date', 'Time', 'Location', 'Category', 'Description', 'FlyerUrl', 'ExternalUrl', 'Past Event'],
        ['Toy Drive Game', '09/15/2026', '6:00 PM', 'Toms River, NJ', 'Charity Game', 'Desc', '', '', 'FALSE'],
      ],
    },
  });

  const merged = mergeDynamicSyncResults(null, liveUncheckedGviz, stalePastCache);
  assert.ok(merged);
  assert.equal(merged.pastEvents?.length || 0, 0, 'Unchecked event must be removed from stale pastEvents');

  const { upcoming, past } = splitAndSortEvents(merged.events, merged.pastEvents, refNow, 3);
  assert.deepEqual(upcoming.map((e) => e.title), ['Toy Drive Game']);
  assert.equal(upcoming[0].imageUrl, 'https://docs.google.com/sheets-images-rt/toydrive');
  assert.equal(past.length, 0);
});

test('mergeDynamicSyncResults safely handles null gvizRes when fallbackCache is present or inputs have missing arrays', () => {
  const cached = parseAppsScriptPayload({
    sheets: {
      'Garden State Warriors Roster': [
        [...EXACT_SHEET_HEADERS],
        ['Miller', 'James', '21', 'F', '', 'Army', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
      ],
    },
  });

  // Both appsScriptRes and gvizRes failed (null) while warm cache exists: must not throw Cannot read properties of null
  const fallbackMerged = mergeDynamicSyncResults(null, null, cached);
  assert.ok(fallbackMerged);
  assert.equal(fallbackMerged.players.length, 1);
  assert.equal(fallbackMerged.players[0].name, 'James Miller');

  // All inputs null
  assert.equal(mergeDynamicSyncResults(null, null, null), null);

  // Partial/malformed objects with missing array fields
  const partialMerged = mergeDynamicSyncResults(
    { players: undefined as any } as any,
    { players: undefined as any, detectedTabs: undefined as any } as any
  );
  assert.ok(partialMerged);
  assert.deepEqual(partialMerged.players, []);
  assert.deepEqual(partialMerged.staff, []);
  assert.deepEqual(partialMerged.events, []);
  assert.deepEqual(partialMerged.fans, []);
  assert.deepEqual(partialMerged.sponsors, []);
});

test('Hyperlink unwrapping, safe markdown href sanitization, and markdown plain text extraction work cleanly', () => {
  assert.equal(
    unwrapHyperlinkOrMarkdownUrl('=HYPERLINK("https://gswarriorshockey.com", "Official Site")'),
    'https://gswarriorshockey.com'
  );
  assert.equal(
    unwrapHyperlinkOrMarkdownUrl('[Sponsor Website](https://example.org/support)'),
    'https://example.org/support'
  );
  assert.equal(
    normalizeWebsiteUrl('[Visit Sponsor](www.example.org/hockey)'),
    'https://www.example.org/hockey'
  );
  assert.equal(
    normalizeSheetImageUrl('=HYPERLINK("https://lh3.googleusercontent.com/d/photo123", "Photo")'),
    'https://lh3.googleusercontent.com/d/photo123'
  );

  // Security: safe protocols allowed, javascript:/data: rejected
  assert.equal(sanitizeMarkdownHref('https://njveterans.org/tickets'), 'https://njveterans.org/tickets');
  assert.equal(sanitizeMarkdownHref('www.usahockey.com'), 'https://www.usahockey.com');
  assert.equal(sanitizeMarkdownHref('matthew@gswarriorshockey.com'), 'mailto:matthew@gswarriorshockey.com');
  assert.equal(sanitizeMarkdownHref('javascript:alert(1)'), '');
  assert.equal(sanitizeMarkdownHref('data:text/html,<script>alert(1)</script>'), '');

  // Plain-text stripping preserves readable content
  assert.equal(
    extractMarkdownPlainText('**USMC Veteran** · Check [Devils Night](https://example.com) and *more*'),
    'USMC Veteran · Check Devils Night and more'
  );
});

test('mergeDynamicSyncResults preserves Apps Script hyperlinks-with-text-name and Markdown formatting when gviz only sees plain display text', () => {
  // gviz/tq strips Ctrl+K rich-text links and Bold/Italic formatting to plain display words
  const gvizRes = parseAppsScriptPayload({
    sheets: {
      'Garden State Warriors Roster': [
        [...EXACT_SHEET_HEADERS],
        [
          'Miller',
          'James',
          '21',
          'F',
          'Captains',
          'U.S. Army',
          'CPT',
          '2012-2020',
          'Morristown, NJ',
          'Captain',
          '',
          '',
          'Plays with USA Hockey and supports NJ Veterans.',
          'Proud to skate with the Warriors.',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
      ],
      Board: [
        ['Role', 'Name', 'Caption', 'PhotoUrl', 'Military Branch', 'Military Rank'],
        ['President', 'Scott Dadain', 'Visit Team Site for updates.', '', 'Navy', ''],
      ],
      Events: [
        ['Title', 'Date', 'Time', 'Location', 'Category', 'Description', 'FlyerUrl', 'ExternalUrl', 'Past Event'],
        ['Devils Game', '12/20/2026', '7:00 PM', 'Prudential Center', 'Game', 'Get Tickets Here now.', '', 'Buy Tickets', 'FALSE'],
      ],
      Sponsors: [
        ['Verified', 'Timestamp', 'Submitted', 'Name', 'Phone', 'Email', 'Preferred Contact', 'Website', 'Message', 'LogoUrl', 'Tier'],
        ['TRUE', '11/5/2026', '11/5/2026', 'Acme Veterans Fund', '', '', 'Email', 'Official Website', 'Thank you Warriors!', '', 'Gold Sponsor'],
      ],
      'Home Slides': [
        ['Title', 'Caption', 'ImageUrl', 'Tag', 'DateLabel'],
        ['Championship Game', 'Watch Full Highlights on Instagram', 'https://example.com/slide.jpg', '@njveteranhockey', 'Nov 2026'],
      ],
    },
  });

  // Apps Script extracts [Text Name](url) and **bold**/*italic* from RichTextValues and Formulas
  const appsScriptRes = parseAppsScriptPayload({
    sheets: {
      'Garden State Warriors Roster': [
        [...EXACT_SHEET_HEADERS],
        [
          'Miller',
          '**James**',
          '21',
          'F',
          'Captains',
          'U.S. Army',
          'CPT',
          '2012-2020',
          'Morristown, NJ',
          'Captain',
          '',
          '',
          'Plays with [USA Hockey](https://www.usahockey.com) and supports **NJ Veterans**.',
          '*Proud* to skate with [the Warriors](https://gswarriorshockey.com).',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
      ],
      Board: [
        ['Role', 'Name', 'Caption', 'PhotoUrl', 'Military Branch', 'Military Rank'],
        ['**President**', 'Scott Dadain', 'Visit [Team Site](https://gswarriorshockey.com) for updates.', '', 'Navy', ''],
      ],
      Events: [
        ['Title', 'Date', 'Time', 'Location', 'Category', 'Description', 'FlyerUrl', 'ExternalUrl', 'Past Event'],
        ['**Devils Game**', '12/20/2026', '7:00 PM', '[Prudential Center](https://prucenter.com)', 'Game', 'Get [Tickets Here](https://tickets.example.com) now.', '', '[Buy Tickets](https://tickets.example.com/buy)', 'FALSE'],
      ],
      Sponsors: [
        ['Verified', 'Timestamp', 'Submitted', 'Name', 'Phone', 'Email', 'Preferred Contact', 'Website', 'Message', 'LogoUrl', 'Tier'],
        ['TRUE', '11/5/2026', '11/5/2026', '**Acme Veterans Fund**', '', '', 'Email', '[Official Website](https://acmeveterans.org)', 'Thank you **Warriors**!', '', 'Gold Sponsor'],
      ],
      'Home Slides': [
        ['Title', 'Caption', 'ImageUrl', 'Tag', 'DateLabel'],
        ['Championship Game', 'Watch [Full Highlights](https://instagram.com/njveteranhockey) on Instagram', 'https://example.com/slide.jpg', '@njveteranhockey', 'Nov 2026'],
      ],
    },
  });

  const merged = mergeDynamicSyncResults(appsScriptRes, gvizRes);
  assert.ok(merged);
  assert.equal(merged.players[0].name, '**James** Miller');
  assert.equal(
    merged.players[0].bio,
    'Plays with [USA Hockey](https://www.usahockey.com) and supports **NJ Veterans**.'
  );
  assert.equal(
    merged.players[0].whatWarriorsMeans,
    '*Proud* to skate with [the Warriors](https://gswarriorshockey.com).'
  );
  assert.equal(merged.staff[0].role, '**President**');
  assert.equal(
    merged.staff[0].caption,
    'Visit [Team Site](https://gswarriorshockey.com) for updates.'
  );
  assert.equal(merged.events[0].title, '**Devils Game**');
  assert.equal(merged.events[0].location, '[Prudential Center](https://prucenter.com)');
  assert.equal(merged.events[0].description, 'Get [Tickets Here](https://tickets.example.com) now.');
  assert.equal(merged.events[0].externalUrl, 'https://tickets.example.com/buy');
  assert.equal(merged.sponsors[0].name, '**Acme Veterans Fund**');
  assert.equal(merged.sponsors[0].message, 'Thank you **Warriors**!');
  assert.equal(merged.sponsors[0].website, 'https://acmeveterans.org');
  assert.equal(
    merged.homeSlides?.[0].caption,
    'Watch [Full Highlights](https://instagram.com/njveteranhockey) on Instagram'
  );

  // resolveSafeExternalHref rejects unresolved plain display labels but allows real URLs
  assert.equal(resolveSafeExternalHref('Buy Tickets'), '');
  assert.equal(resolveSafeExternalHref('https://tickets.example.com/buy'), 'https://tickets.example.com/buy');
  assert.equal(resolveSafeExternalHref('[Official Site](https://acmeveterans.org)'), 'https://acmeveterans.org');

  // If live gviz shows the user actually changed the wording in a cell, live gviz wins over stale cache
  const editedGviz = parseAppsScriptPayload({
    sheets: {
      Board: [
        ['Role', 'Name', 'Caption', 'PhotoUrl', 'Military Branch', 'Military Rank'],
        ['President', 'Scott Dadain', 'Brand new updated board bio.', '', 'Navy', ''],
      ],
    },
  });
  const editedMerged = mergeDynamicSyncResults(null, editedGviz, merged);
  assert.equal(editedMerged?.staff[0].caption, 'Brand new updated board bio.');
});
