// Takes the user-guide screenshots (docs/user-guide/<lang>/images/*.png) from a running S3Browser in server mode.
//
// Prerequisites (see sprints/sprint-07 and sprints/sprint-15):
//   1. A throw-away MinIO (empty, own port, removed after the shots), seeded with `node docs/seed/seed.mjs`
//      (demo-photos, demo-reports, demo-backups):
//        docker run -d --name s3b-shots-minio -p 10030:9000 -e MINIO_ROOT_USER=<user> -e MINIO_ROOT_PASSWORD=<password> \
//          quay.io/minio/minio server /data
//        ... run the shots ...
//        docker rm -f s3b-shots-minio
//   2. The app running in server mode with the portable tag so its DB stays next to the exe, e.g.
//        go build -tags server,production,portable -o <dir>/S3Browser-server.exe .
//        cd <dir> && WAILS_SERVER_PORT=8090 ./S3Browser-server.exe
//   3. Credentials in the environment only (never written to disk or to the screenshots):
//        SHOTS_URL=http://localhost:8090 S3_ENDPOINT=http://localhost:10030 \
//        S3_ACCESS_KEY=... S3_SECRET_KEY=... [SHOTS_LANGS=en,vi] bun run --cwd docs shots
//   SQL mode needs no MinIO: SHOTS_ONLY=sql SHOTS_URL=... [SHOTS_LANGS=en,vi] bun run --cwd docs shots
//   It needs one throw-away MongoDB without authentication, seeded by this script through `docker exec`
//   (SHOTS_MONGO_CONTAINER, default s3b-shots-mongo, published on SHOTS_MONGO_PORT, default 10041):
//        docker run -d --name s3b-shots-mongo -p 127.0.0.1:10041:27017 mongo:8.0.38
//        ... run the shots ...
//        docker rm -f -v s3b-shots-mongo
//   (SHOTS_ONLY=s3 runs only the S3 part). SHOTS_OUT=<dir> writes <dir>/<lang>/images/ instead of docs/user-guide.
//
// SHOTS_LANGS defaults to every app language (same order as LANGUAGES in frontend/src/common/cnst/settingConst.ts).
// Per language the script creates the "MinIO demo" profile, walks through the app and deletes the profile again.
// After the S3 shots, the SQL shots (sql-*.png) run per language on a throw-away SQLite file made by sql-demo.mjs
// (a temp file, deleted afterwards) and on the MongoDB above: the "Demo shop", "Demo reports" (never connected, only
// exported) and "Demo store" profiles are created, used and deleted again.
// The bucket shots create and delete the bucket "demo-new-bucket" for real; the update shots inject the
// `update:state-changed` event (the portable build has no updater, so nothing is downloaded or installed).
// Page size and annotations come from frontend/e2e (pageOptions.ts, annotate.ts), so these shots and the verify shots of
// the sprints look the same.
// Every shot is annotated (red frame, arrow and text drawn over the page just before the screenshot): the targets are
// in this file, the texts per language in docs/scripts/annotations.json. The script exits before starting when a
// shot or one of the SHOTS_LANGS has no text there.
// Not capturable in server mode: native dialogs (file picker, download destination, profile export/import file)
// and drag and drop from the file manager. The picker modal and the download window are therefore filled by
// dispatching the same Wails events the backend emits (window._wails.dispatchWailsEvent); the upload transfer
// itself is real. The import password modal opens after the file dialog, so the ChooseImportFile call is answered
// with a fake file (page.route); nothing is exported or imported.
import { execFileSync } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { drawAnnotations } from '../../frontend/e2e/annotate.ts';
import { pageOptions } from '../../frontend/e2e/pageOptions.ts';
import { createDemoDb } from './sql-demo.mjs';

const docsDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const localesDir = join(docsDir, '..', 'frontend', 'src', 'locales');
const { SHOTS_URL: url, S3_ENDPOINT: endpoint, S3_ACCESS_KEY: accessKey, S3_SECRET_KEY: secretKey } = process.env;
const ALL_LANGS = ['en', 'vi', 'ja', 'zh-CN', 'zh-TW', 'ru', 'de'];
const langs = process.env.SHOTS_LANGS?.split(',') ?? ALL_LANGS;
const ONLY = process.env.SHOTS_ONLY; // 's3' or 'sql' runs one part only
const RUN_S3 = ONLY !== 'sql';
const RUN_SQL = ONLY !== 's3';
const outDir = process.env.SHOTS_OUT ?? join(docsDir, 'user-guide');
const PROFILE = 'MinIO demo';
const SQL_PROFILE = 'Demo shop';
const EXPORT_PROFILE = 'Demo reports';
const MONGO_PROFILE = 'Demo store';
const MONGO_CONTAINER = process.env.SHOTS_MONGO_CONTAINER ?? 's3b-shots-mongo';
const MONGO_PORT = process.env.SHOTS_MONGO_PORT ?? '10041';
const MONGO_DB = 'demo_store';
/** Fixed documents with nested values, so "Expand all" has something to open. */
const MONGO_SEED = `
const d = db.getSiblingDB('${MONGO_DB}');
d.dropDatabase();
d.reviews.insertMany([
  { _id: 1, product: 'Keyboard', rating: 5, author: { name: 'Ava Adams', city: 'London' }, tags: ['verified', 'gift'] },
  { _id: 2, product: 'Monitor', rating: 4, author: { name: 'Ben Brown', city: 'Berlin' }, tags: ['verified'] },
  { _id: 3, product: 'Headset', rating: 3, author: { name: 'Chloe Clark', city: 'Tokyo' }, tags: ['returned'] },
]);
`;
const BIG_FILE = 'backup-full-2026-10-28.zip';
// Big enough that the upload is still running when shot 15 is taken, small enough that it ends in well under 30 s:
// the Wails server mode closes the HTTP connection of a request still unanswered after its WriteTimeout (30 s), the
// browser then repeats the upload call (ERR_EMPTY_RESPONSE, duplicate uploads). The desktop app has no such limit.
const BIG_FILE_MB = 400;
const TEMP_BUCKET = 'demo-new-bucket';

if (!url || (RUN_S3 && !(endpoint && accessKey && secretKey))) {
  console.error('Set SHOTS_URL, S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY (see the header of this file).');
  process.exit(1);
}

/** Language names shown in the Settings language select, parsed from LANGUAGE_LABELS so they never drift. */
const languageLabels = Object.fromEntries(
  [
    ...readFileSync(join(docsDir, '..', 'frontend', 'src', 'common', 'cnst', 'settingConst.ts'), 'utf8')
      .split('LANGUAGE_LABELS')[1]
      .split('};')[0]
      .matchAll(/^\s+'?([\w-]+)'?: '([^']+)',$/gm),
  ].map(([, code, name]) => [code, name])
);

/** Reads a label from the app's own locale files, so selectors always match the real UI text. */
function label(lang, namespace, key) {
  const json = JSON.parse(readFileSync(join(localesDir, lang, `${namespace}.json`), 'utf8'));
  return key.split('.').reduce((node, part) => node[part], json);
}

/** Every screenshot name; each one must have annotations (docs/scripts/annotations.json). */
const IMAGE_NAMES = [
  '01-main-window',
  '02-settings',
  '03-connect-modal',
  '04-profile-created',
  '05-profile-menu',
  '06-bucket-list',
  '07-bucket-search',
  '08-object-list',
  '09-object-folder',
  '10-object-detail',
  '11-object-selection',
  '12-object-search',
  '13-upload-modal',
  '14-upload-modal-files',
  '15-upload-progress',
  '16-object-uploaded',
  '17-delete-confirm',
  '18-profile-delete-confirm',
  '19-download-progress',
  '21-error-invalid-credentials',
  '22-error-endpoint',
  '23-auth-types',
  '24-auth-assume-role',
  '25-auth-minio-sts',
  '26-auth-ldap',
  '27-auth-oidc',
  '28-auth-certificate',
  '29-bucket-menu',
  '30-bucket-detail',
  '31-bucket-create',
  '32-bucket-policy',
  '33-bucket-delete',
  '34-settings-update',
  '35-update-downloading',
  '36-update-ready',
  '37-profile-export-menu',
  '38-profile-export-modal',
  '39-profile-import-button',
  '40-profile-import-password',
  'sql-workspace',
  'sql-profile-modal',
  'sql-editor',
  'sql-table-data',
  'sql-erd',
  'sql-export-profile',
  'sql-mongo-expanded',
];

/** { image: { noteId: { lang: text } } }; a text may hold {{namespace:key}}, replaced by the app's own label. */
const annotations = JSON.parse(readFileSync(join(docsDir, 'scripts', 'annotations.json'), 'utf8'));
const PLACEHOLDER = /\{\{([^:}]+):([^}]+)\}\}/g;
const noteText = (lang, image, id) =>
  annotations[image][id][lang].replace(PLACEHOLDER, (_, namespace, key) => {
    const text = label(lang, namespace, key);
    if (typeof text !== 'string') throw new Error(`${namespace}:${key} is not a text`);
    return text;
  });

/** Exits before anything slow starts when a shot has no note or a note lacks a text for any of the 7 languages. */
function checkAnnotations() {
  const problems = Object.keys(annotations)
    .filter(name => !IMAGE_NAMES.includes(name))
    .map(name => `${name}: unknown image`);
  for (const image of IMAGE_NAMES) {
    const notes = Object.entries(annotations[image] ?? {});
    if (!notes.length) problems.push(`${image}: no note`);
    for (const [id, texts] of notes) {
      for (const lang of ALL_LANGS) {
        try {
          if (!texts[lang]?.trim()) problems.push(`${image}/${id}: no text for ${lang}`);
          else noteText(lang, image, id);
        } catch (error) {
          problems.push(`${image}/${id}/${lang}: label not found (${error.message})`);
        }
      }
    }
  }
  if (problems.length) {
    console.error(`annotations.json is incomplete:\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
}
checkAnnotations();

const OVERLAY_ID = 'shots-annotation';

/** Boxes of the notes' targets (all matches of a locator, merged), failing with the image name when one is missing. */
async function resolveNotes(page, lang, image, notes) {
  if (!notes?.length) throw new Error(`${image}: shot without notes`);
  return Promise.all(
    notes.map(async ({ id, target, ...layout }) => {
      if (!annotations[image]?.[id]) throw new Error(`${image}: note "${id}" is not in annotations.json`);
      await target
        .first()
        .waitFor({ state: 'visible', timeout: 10000 })
        .catch(() => {
          throw new Error(`${image}: target of note "${id}" not found`);
        });
      const boxes = (await Promise.all((await target.all()).map(match => match.boundingBox()))).filter(Boolean);
      const x = Math.min(...boxes.map(b => b.x));
      const y = Math.min(...boxes.map(b => b.y));
      const right = Math.max(...boxes.map(b => b.x + b.width));
      const bottom = Math.max(...boxes.map(b => b.y + b.height));
      return { ...layout, text: noteText(lang, image, id), box: { x, y, width: right - x, height: bottom - y } };
    })
  );
}

/** Creates a ~1.5 GB zero-filled file so the upload lasts long enough to be photographed. */
async function createBigFile(path) {
  const chunk = Buffer.alloc(1024 * 1024 * 50);
  const out = createWriteStream(path);
  for (let i = 0; i < BIG_FILE_MB / 50; i++) {
    if (!out.write(chunk)) await new Promise(resolve => out.once('drain', resolve));
  }
  await new Promise(resolve => out.end(resolve));
}

/**
 * Returns shot(name, options) for a page: draws the notes (`notes` = [{ id, target, place }], see drawAnnotations),
 * saves <dir>/<name>.png and removes the notes again. Toasts are hidden unless the shot is about them (`toast`); the
 * mouse is parked so no tooltip stays open, unless `hover` (a locator) is set: the mouse then rests on it.
 */
function makeShot(page, lang, dir) {
  return async (name, { toast = false, notes, hover, ...options } = {}) => {
    await page.mouse.move(960, 1060);
    await hover?.hover();
    await page.evaluate(show => {
      const toaster = document.querySelector('[data-sonner-toaster]');
      if (toaster) toaster.style.display = show ? '' : 'none';
    }, toast);
    await page.waitForTimeout(500);
    const items = await resolveNotes(page, lang, name, notes);
    try {
      await page.evaluate(drawAnnotations, { items, overlayId: OVERLAY_ID, lang });
      await page.screenshot({ path: join(dir, `${name}.png`), ...options });
    } finally {
      await page.evaluate(id => document.getElementById(id)?.remove(), OVERLAY_ID).catch(() => {});
    }
    console.log(`[shot] ${lang}/${name}.png`);
  };
}

const SETTING = 'components/modals/settingModal';
/** Opens the Settings modal (still in English), picks the language and applies it to this page only (not saved). */
async function applyLanguage(page, lang) {
  await page.getByRole('button', { name: label('en', SETTING, 'title'), exact: true }).click();
  await page.getByText(label('en', SETTING, 'label.language'), { exact: true }).waitFor();
  if (lang === 'en') return;
  await page.getByRole('combobox', { name: label('en', SETTING, 'label.language'), exact: true }).click();
  await page.getByRole('option', { name: languageLabels[lang], exact: true }).click();
  await page.getByRole('button', { name: label(lang, SETTING, 'button.apply'), exact: true }).click();
  await page.getByText(label(lang, SETTING, 'label.language'), { exact: true }).waitFor();
}

/** Removes the demo bucket and profile of the language in progress; set by runLang, used when it fails. */
let cleanupLang = null;

async function runLang(browser, lang, bigFilePath) {
  const L = (ns, key) => label(lang, ns, key);
  const dir = join(outDir, lang, 'images');
  mkdirSync(dir, { recursive: true });

  const page = await browser.newPage(pageOptions);
  const pause = (ms = 700) => page.waitForTimeout(ms);
  const shot = makeShot(page, lang, dir);

  // Last connectionId the app sent to the backend; needed for the direct upload call below.
  let connectionId = '';
  page.on('request', request => {
    const id = request.url().endsWith('/wails/runtime') && request.postData()?.match(/"connectionId":"([^"]+)"/)?.[1];
    if (id) connectionId = id;
  });

  /** Calls a bound backend method the same way the generated bindings do. */
  const callBackend = (methodName, ...args) =>
    page.evaluate(
      async ({ methodName, args }) => {
        const body = { object: 0, method: 0, args: { 'call-id': crypto.randomUUID(), methodName, args } };
        const res = await fetch('/wails/runtime', {
          method: 'POST',
          headers: { 'x-wails-client-id': 'shots', 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        return res.json();
      },
      { methodName, args }
    );

  const dispatchEvent = (name, data) =>
    page.evaluate(({ name, data }) => window._wails.dispatchWailsEvent({ name, data }), { name, data });

  const createProfileButton = () =>
    page.getByRole('button', {
      name: L('pages/s3/connectionProfiles', 'tooltip.createProfile'),
      exact: true,
    });
  /** The side panel whose header text is the title of the given drawer namespace. */
  const drawer = namespace => page.getByText(L(namespace, 'title'), { exact: true }).locator('xpath=../..');
  const okButton = () => page.getByRole('button', { name: L('common', 'button.OK'), exact: true });
  const profileItem = () => page.getByText(PROFILE, { exact: true }).first();
  const profileCard = () => page.locator('.mantine-Card-root', { hasText: PROFILE });
  /** The floating upload/download window (its header text is the window title). */
  const transferWindow = namespace =>
    page
      .locator('.mantine-Paper-root')
      .filter({ has: page.getByText(L(namespace, 'title'), { exact: true }) })
      .last();
  const toastBox = () => page.locator('[data-sonner-toast]').first();
  const tabConnect = () =>
    page.getByRole('button', { name: L('pages/s3/tabLayout', 'tooltip.connect'), exact: true }).last();
  const openProfileMenu = async () => {
    await page.getByText(PROFILE, { exact: true }).first().click({ button: 'right' });
    await page.getByRole('menuitem').first().waitFor();
  };
  const clickMenuItem = key =>
    page.getByRole('menuitem', { name: L('pages/s3/connectionProfiles', key), exact: true }).click();

  /** Disconnects (when connected) and deletes the demo profile; `withShot` photographs the confirmation. */
  async function deleteProfile(withShot) {
    if (!(await page.getByText(PROFILE, { exact: true }).count())) return;
    await openProfileMenu();
    const disconnect = page.getByRole('menuitem', {
      name: L('pages/s3/connectionProfiles', 'contextMenu.disconnect'),
      exact: true,
    });
    if (await disconnect.count()) {
      await disconnect.click();
      await pause();
      await openProfileMenu();
    }
    await clickMenuItem('contextMenu.delete');
    await pause();
    if (withShot)
      await shot('18-profile-delete-confirm', {
        notes: [{ id: 'confirm', target: okButton(), place: 'bottom', gap: 40 }],
      });
    await page.getByRole('button', { name: L('common', 'button.OK'), exact: true }).click();
    await pause(1000);
  }

  const BUCKET_PAGE = 'pages/s3/bucket/page';
  const CREATE_BUCKET = 'pages/s3/modals/createBucketModal';
  const DELETE_BUCKET = 'pages/s3/modals/deleteBucketModal';
  const POLICY_MODAL = 'pages/s3/modals/bucketPolicyModal';
  const CONNECT = 'pages/s3/modals/connectModal';
  const closeModal = () =>
    page
      .getByRole('button', { name: L('common', 'button.close'), exact: true })
      .last()
      .click();
  const bucketRow = name => page.locator('.mantine-Card-root', { hasText: name });
  const openBucketMenu = async name => {
    await bucketRow(name)
      .getByRole('button', { name: L(BUCKET_PAGE, 'tooltip.moreActions') })
      .click();
    await page.getByRole('menuitem').first().waitFor();
  };
  const clickBucketMenu = key =>
    page.getByRole('menuitem', { name: L(BUCKET_PAGE, `menu.${key}`), exact: true }).click();

  /** Deletes the temporary bucket through the real delete modal (typing its name); `withShot` photographs it. */
  async function deleteTempBucket(withShot) {
    if (!(await page.getByText(TEMP_BUCKET, { exact: true }).count())) return;
    await openBucketMenu(TEMP_BUCKET);
    await clickBucketMenu('delete');
    await page.getByPlaceholder(L(DELETE_BUCKET, 'placeholder.confirmName')).fill(TEMP_BUCKET);
    await pause(900);
    if (withShot)
      await shot('33-bucket-delete', {
        notes: [
          {
            id: 'confirmName',
            target: page.getByPlaceholder(L(DELETE_BUCKET, 'placeholder.confirmName')),
            place: 'right',
          },
        ],
      });
    await page
      .getByRole('button', { name: L(DELETE_BUCKET, 'delete'), exact: true })
      .last()
      .click();
    await page.getByText(TEMP_BUCKET, { exact: true }).waitFor({ state: 'detached', timeout: 60000 });
    await pause();
  }

  cleanupLang = async () => {
    await page.keyboard.press('Escape'); // close a modal or menu left open by a failed shot
    await deleteTempBucket(false);
    await deleteProfile(false);
  };

  /** Opens an empty profile form for the provider (AWS or MinIO); nothing is typed, nothing is connected. */
  async function openEmptyProfileForm(provider) {
    await page
      .getByRole('button', {
        name: L('pages/s3/connectionProfiles', 'tooltip.createProfile'),
        exact: true,
      })
      .click();
    await page.getByText(provider, { exact: true }).click();
    await pause(500);
  }
  const authCombobox = () => page.getByRole('combobox', { name: L(CONNECT, 'form.label.authType'), exact: true });
  /** Picks an authentication method and scrolls the form so the method's fields are in view. */
  async function pickAuthType(type) {
    await authCombobox().click();
    await page.getByRole('option', { name: L(CONNECT, `authType.${type}.label`), exact: true }).click();
    await authCombobox().evaluate(select => select.scrollIntoView({ block: 'start' }));
    await pause();
  }

  await page.goto(url, { waitUntil: 'networkidle' });
  // The app starts in English (default setting); the language is switched in the Settings modal and only
  // applied for this page (Apply, not Save), so every language starts from the same state after a reload.
  await applyLanguage(page, lang);
  await pause();
  await shot('02-settings', {
    notes: [
      {
        id: 'language',
        target: page.getByRole('combobox', { name: L(SETTING, 'label.language'), exact: true }),
        place: 'right',
      },
    ],
  });
  await page.getByRole('button', { name: L(SETTING, 'button.cancel'), exact: true }).click();
  await pause();
  await deleteProfile(false);

  // 01 main window
  await shot('01-main-window', {
    notes: [{ id: 'createProfile', target: createProfileButton(), place: 'bottom', gap: 150, width: 200 }],
  });

  // 03 connection profile form (fake key values; the real ones are typed only after the shot)
  const form = key => L('pages/s3/modals/connectModal', `form.label.${key}`);
  await page
    .getByRole('button', {
      name: L('pages/s3/connectionProfiles', 'tooltip.createProfile'),
      exact: true,
    })
    .click();
  await page.getByText('MinIO', { exact: true }).click();
  await page.getByRole('textbox', { name: form('name'), exact: true }).fill(PROFILE);
  await page.getByRole('textbox', { name: form('endpoint') }).fill('http://localhost:9000');
  await page.locator('button', { hasText: L('pages/s3/components/inputs', 'regionCombobox.placeholder') }).click();
  await page.getByRole('option', { name: /us-east-1/ }).click();
  await page.getByRole('textbox', { name: form('accessKey') }).fill('demo-access-key');
  await page.getByLabel(form('secretKey'), { exact: true }).fill('demo-secret-key');
  await page.getByLabel(form('savePassword')).check();
  await shot('03-connect-modal', {
    notes: [
      { id: 'endpoint', target: page.getByRole('textbox', { name: form('endpoint') }), place: 'bottom' },
      {
        id: 'save',
        target: page.getByRole('button', {
          name: L('pages/s3/modals/connectModal', 'form.button.createProfile'),
          exact: true,
        }),
        place: 'left',
      },
    ],
  });

  // 04 profile created and listed
  await page.getByRole('textbox', { name: form('endpoint') }).fill(endpoint);
  await page.getByRole('textbox', { name: form('accessKey') }).fill(accessKey);
  await page.getByLabel(form('secretKey'), { exact: true }).fill(secretKey);
  await page
    .getByRole('button', { name: L('pages/s3/modals/connectModal', 'form.button.createProfile'), exact: true })
    .click();
  await pause(900);
  await shot('04-profile-created', {
    toast: true,
    notes: [{ id: 'profile', target: profileCard(), place: 'right', gap: 80, dy: 60 }],
  });
  await openProfileMenu();
  await shot('05-profile-menu', {
    notes: [{ id: 'rightClick', target: profileItem(), place: 'right', gap: 80, dy: 60 }],
  });
  await page.keyboard.press('Escape');

  // 37-40 export and import a profile (nothing is written: the export modal is canceled, the file is faked)
  const CP = 'pages/s3/connectionProfiles';
  const EXPORT_MODAL = 'pages/s3/modals/exportProfileModal';
  const IMPORT_MODAL = 'pages/s3/modals/importPasswordModal';
  await openProfileMenu();
  await shot('37-profile-export-menu', {
    notes: [
      {
        id: 'menu',
        target: page.getByRole('menuitem', { name: L(CP, 'contextMenu.export'), exact: true }),
        place: 'right',
        gap: 80,
        dy: 60,
      },
    ],
  });
  await clickMenuItem('contextMenu.export');
  await page.getByLabel(L(EXPORT_MODAL, 'label.includeSecret')).check();
  await page.locator('input[type="password"]').first().waitFor();
  await page.locator('input[type="password"]').nth(0).fill('demo-password');
  await page.locator('input[type="password"]').nth(1).fill('demo-password');
  await shot('38-profile-export-modal', {
    notes: [
      {
        id: 'secret',
        target: page.getByLabel(L(EXPORT_MODAL, 'label.includeSecret')),
        place: 'left',
        gap: 40,
        dy: -30,
        width: 330,
      },
      { id: 'password', target: page.locator('input[type="password"]'), place: 'right', width: 250 },
    ],
  });
  await page.getByRole('button', { name: L('common', 'button.cancel'), exact: true }).click();
  await pause();
  const importButton = page.getByRole('button', { name: L(CP, 'tooltip.importProfile'), exact: true });
  await shot('39-profile-import-button', {
    hover: importButton,
    notes: [{ id: 'import', target: importButton, place: 'right', gap: 130, dy: 140, width: 280 }],
  });
  // The file dialog is native: answer the ChooseImportFile call with an encrypted demo file.
  const chooseImportId = readFileSync(
    join(docsDir, '..', 'frontend', 'bindings', 'S3Browser', 'internal', 'handlers', 'profilehandler.ts'),
    'utf8'
  ).match(/ChooseImportFile\(\)[^]*?ByID\((\d+)\)/)[1];
  await page.route('**/wails/runtime', route => {
    if (!route.request().postData()?.includes(`"methodID":${chooseImportId}`)) return route.fallback();
    return route.fulfill({
      json: {
        result: true,
        messageList: [],
        body: { path: 'C:\\Users\\demo\\Documents\\minio_demo.json', name: 'minio_demo.json', encrypted: true },
      },
    });
  });
  await importButton.click();
  await page.getByText(L(IMPORT_MODAL, 'title'), { exact: true }).waitFor();
  await shot('40-profile-import-password', {
    notes: [{ id: 'password', target: page.locator('input[type="password"]'), place: 'right', width: 250 }],
  });
  await page.getByRole('button', { name: L('common', 'button.cancel'), exact: true }).click();
  await page.unroute('**/wails/runtime');
  await pause();

  // 06 bucket list
  await page.locator('[aria-haspopup="listbox"]').first().click();
  await page.getByRole('option', { name: PROFILE }).click();
  await tabConnect().click();
  await page.getByText('demo-photos', { exact: true }).waitFor();
  await deleteTempBucket(false); // left over by an interrupted run
  await pause(1500);
  const tabPanel = page.getByRole('tabpanel');
  await shot('06-bucket-list', {
    notes: [
      {
        id: 'profile',
        target: tabPanel
          .locator('[aria-haspopup="listbox"]')
          .first()
          .or(tabPanel.getByRole('button', { name: L('pages/s3/tabLayout', 'tooltip.connect'), exact: true })),
        place: 'left',
        gap: 25,
        dy: 110,
        width: 200,
      },
    ],
  });

  // 07 bucket search
  const bucketSearch = page.getByPlaceholder(L('pages/s3/tabLayout', 'search.placeholderBucket'));
  await bucketSearch.fill('reports');
  await bucketSearch.press('Enter');
  await page.getByText('demo-reports', { exact: true }).waitFor();
  await pause(1000);
  await shot('07-bucket-search', { notes: [{ id: 'search', target: bucketSearch, place: 'bottom', gap: 130 }] });
  await page.getByRole('button', { name: L('pages/s3/tabLayout', 'tooltip.clearSearch') }).click();
  await pause();

  // 29 bucket menu, 30 bucket details drawer, 31 create bucket (real), 32 bucket permission (custom policy)
  await openBucketMenu('demo-photos');
  await shot('29-bucket-menu', { notes: [{ id: 'menu', target: page.getByRole('menu'), place: 'right' }] });
  await clickBucketMenu('detail');
  await page.getByText(L('pages/s3/bucketDetailDrawer', 'label.rootCount')).waitFor();
  await pause(1500);
  await shot('30-bucket-detail', {
    notes: [{ id: 'detail', target: drawer('pages/s3/bucketDetailDrawer'), place: 'left' }],
  });
  await page
    .getByRole('button', { name: L('pages/s3/bucketDetailDrawer', 'tooltip.close'), exact: true })
    .last()
    .click();
  await pause();
  await page.getByRole('button', { name: L('pages/s3/tabLayout', 'tooltip.createBucket'), exact: true }).click();
  await page.getByPlaceholder(L(CREATE_BUCKET, 'placeholder.name')).fill(TEMP_BUCKET);
  await page.getByText(L(POLICY_MODAL, 'mode.public'), { exact: true }).click();
  await pause();
  await shot('31-bucket-create', {
    notes: [
      { id: 'name', target: page.getByPlaceholder(L(CREATE_BUCKET, 'placeholder.name')), place: 'right' },
      { id: 'permission', target: page.getByRole('dialog').locator('.mantine-SegmentedControl-root'), place: 'right' },
    ],
  });
  await page.getByRole('button', { name: L(CREATE_BUCKET, 'create'), exact: true }).click();
  await page.getByText(TEMP_BUCKET, { exact: true }).waitFor();
  await pause(1000);
  await openBucketMenu('demo-reports');
  await clickBucketMenu('editPolicy');
  await page.getByText(L(POLICY_MODAL, 'label.policy')).waitFor();
  await pause(1000);
  const policyDialog = page.getByRole('dialog');
  await shot('32-bucket-policy', {
    notes: [
      {
        id: 'policy',
        target: policyDialog.getByText(L(POLICY_MODAL, 'label.policy')).or(policyDialog.getByRole('textbox')),
        place: 'right',
      },
    ],
  });
  await closeModal();
  await pause();
  await deleteTempBucket(true);

  // 08 objects of a bucket, 09 inside a folder, 10 object details
  await page.getByText('demo-photos', { exact: true }).click();
  await page.getByText('travel', { exact: true }).waitFor();
  await pause(1000);
  await shot('08-object-list', {
    notes: [{ id: 'folder', target: page.getByText('travel', { exact: true }), place: 'right' }],
  });
  await page.getByText('travel', { exact: true }).click();
  await page.getByText('2026', { exact: true }).click();
  await page.getByText('paris.png').waitFor();
  await shot('09-object-folder', { notes: [{ id: 'file', target: page.getByText('paris.png'), place: 'right' }] });
  await page.getByText('paris.png').click();
  await page.getByText(L('pages/s3/objectDetailDrawer', 'label.contentType')).waitFor();
  await shot('10-object-detail', {
    notes: [{ id: 'detail', target: drawer('pages/s3/objectDetailDrawer'), place: 'left' }],
  });
  await page
    .getByRole('button', { name: L('pages/s3/objectDetailDrawer', 'tooltip.close'), exact: true })
    .last()
    .click();
  await pause();

  // 11 selecting several objects
  const checkboxes = page.getByRole('checkbox');
  await checkboxes.nth(0).check();
  await checkboxes.nth(2).check();
  await shot('11-object-selection', {
    notes: [
      { id: 'selected', target: page.getByRole('checkbox', { checked: true }), place: 'bottom', gap: 30, dx: 130 },
    ],
  });
  await page.getByRole('button', { name: L('pages/s3/object/page', 'tooltip.clearSelected') }).click();

  // 12 object search (keys containing the keyword in the current folder)
  const objectSearch = page.getByPlaceholder(L('pages/s3/tabLayout', 'search.placeholderObject'));
  await objectSearch.fill('tokyo');
  await objectSearch.press('Enter');
  await page.getByText('tokyo.png').waitFor();
  await pause(1000);
  await shot('12-object-search', { notes: [{ id: 'search', target: objectSearch, place: 'bottom' }] });
  await page.getByRole('button', { name: L('pages/s3/tabLayout', 'tooltip.clearSearch') }).click();

  // 13 upload picker (empty, then filled by the drop event the backend would send)
  await page.getByRole('button', { name: L('pages/s3/tabLayout', 'tooltip.upload') }).click();
  await page.getByText(L('pages/s3/modals/uploadPickerModal', 'dropHint')).waitFor();
  await shot('13-upload-modal', {
    notes: [
      { id: 'drop', target: page.getByText(L('pages/s3/modals/uploadPickerModal', 'dropHint')), place: 'bottom' },
    ],
  });
  const tabId = await page.evaluate(() => document.querySelector('[data-tab-id]')?.getAttribute('data-tab-id'));
  const file = (name, size) => ({ path: `C:\\Users\\demo\\Pictures\\${name}`, relKey: name, size, isLarge: false });
  const files = [
    ['holiday-01.jpg', 2400000],
    ['holiday-02.jpg', 3100000],
    ['holiday-03.jpg', 2800000],
    ['report-2026.pdf', 540000],
  ].map(([name, size]) => file(name, size));
  await dispatchEvent('uploader:picker-files-dropped', {
    tabId,
    groups: [{ name: '', files, totalFiles: files.length, largeCount: 0, overMaxFiles: false, overLargeCount: false }],
    skipped: 0,
    totalFiles: files.length,
    overMaxTotal: false,
    capped: false,
    maxFilesPerFolder: 50,
    largeFileSize: 10 * 1024 ** 3,
    largeFileMaxCount: 4,
    maxTotalFiles: 1000,
  });
  await pause(800);
  await shot('14-upload-modal-files', {
    notes: [{ id: 'files', target: page.getByText(/holiday-0|report-2026/), place: 'right' }],
  });
  await page
    .getByRole('button', { name: L('common', 'button.close'), exact: true })
    .last()
    .click();
  await pause();

  // 15 real upload with progress, 16 the new object, 17 delete confirmation
  await page.getByText('demo-photos', { exact: true }).first().click();
  await page.getByRole('button', { name: L('pages/s3/object/page', 'tooltip.backToBucket') }).click();
  await page.getByText('demo-backups', { exact: true }).click();
  await page.getByText('db', { exact: true }).click();
  await page.getByText('backup-2026-10-28.zip').waitFor();
  const upload = callBackend('S3Browser/internal/handlers.BucketHandler.UploadObject', {
    connectionId,
    profileName: PROFILE,
    bucket: 'demo-backups',
    prefix: 'db/',
    objList: [{ path: bigFilePath, relKey: BIG_FILE }],
  });
  await page.getByText(L('pages/s3/transfer/uploaderWindow', 'label.uploadedLbl')).first().waitFor();
  await pause(200);
  await shot('15-upload-progress', {
    notes: [{ id: 'progress', target: transferWindow('pages/s3/transfer/uploaderWindow'), place: 'left' }],
  });
  await upload;
  await pause(500);
  await page
    .getByRole('button', {
      name: L('pages/s3/tabLayout', 'tooltip.refresh').replace(
        '{target}',
        L('pages/s3/object/page', 'tooltip.objectList')
      ),
    })
    .click();
  await page.getByText(BIG_FILE, { exact: true }).waitFor();
  await shot('16-object-uploaded', {
    notes: [{ id: 'file', target: page.getByText(BIG_FILE, { exact: true }), place: 'bottom' }],
  });
  await page
    .getByRole('button', { name: L('pages/s3/object/page', 'tooltip.moreActions') })
    .last()
    .click();
  await page.getByRole('menuitem', { name: L('pages/s3/object/page', 'action.delete') }).click();
  await pause();
  await shot('17-delete-confirm', {
    notes: [
      {
        id: 'confirm',
        target: page.getByRole('button', {
          name: `${L('pages/s3/modals/deleteConfirmModal', 'delete')} (1)`,
          exact: true,
        }),
        place: 'left',
      },
    ],
  });
  await page
    .getByRole('button', { name: `${L('pages/s3/modals/deleteConfirmModal', 'delete')} (1)`, exact: true })
    .click();
  await page.getByText(L('pages/s3/modals/deleteResultModal', 'title'), { exact: true }).waitFor();
  await page.getByRole('button', { name: L('common', 'button.OK'), exact: true }).click();
  await page.getByRole('tabpanel').getByText(BIG_FILE, { exact: true }).waitFor({ state: 'detached' });
  await pause(600);

  // 19 download window (no history shot: the modal is empty in a demo run) (events as the backend emits them; the native destination dialog cannot be driven here)
  const downloads = [
    { id: 'demo-1', fileName: 'summary-2026.pdf', size: 52428800, downloaded: 31457280 },
    { id: 'demo-2', fileName: 'sales.csv', size: 8388608, downloaded: 2097152 },
  ];
  for (const { id, fileName, size, downloaded } of downloads) {
    await dispatchEvent('downloader:load-download-history', {
      id,
      fileName,
      destPath: `C:\\Users\\demo\\Downloads\\${fileName}`,
      status: 'DOWNLOADING',
      size,
      updatedAt: new Date().toISOString(),
      version: 1,
    });
    await dispatchEvent('downloader:download-progress-batch', { items: [{ downloadId: id, downloaded, total: size }] });
  }
  await pause(800);
  await shot('19-download-progress', {
    notes: [{ id: 'progress', target: transferWindow('pages/s3/transfer/downloaderWindow'), place: 'left' }],
  });
  // Finish the fake downloads (newer version, status DONE) so the window is not in shots 21 onwards
  for (const { id, fileName } of downloads) {
    await dispatchEvent('downloader:load-download-history', { id, fileName, status: 'DONE', version: 2 });
  }
  await pause(500);

  // 21-22 common errors, reproduced with "Test connection" in the profile form
  await page
    .getByRole('button', {
      name: L('pages/s3/connectionProfiles', 'tooltip.createProfile'),
      exact: true,
    })
    .click();
  await page.getByText('MinIO', { exact: true }).click();
  await page.getByRole('textbox', { name: form('name'), exact: true }).fill('Wrong credentials');
  await page.getByRole('textbox', { name: form('endpoint') }).fill(endpoint);
  await page.locator('button', { hasText: L('pages/s3/components/inputs', 'regionCombobox.placeholder') }).click();
  await page.getByRole('option', { name: /us-east-1/ }).click();
  await page.getByRole('textbox', { name: form('accessKey') }).fill('wrong-access-key');
  await page.getByLabel(form('secretKey'), { exact: true }).fill('wrong-secret-key');
  const testButton = page.getByRole('button', {
    name: L('pages/s3/modals/connectModal', 'form.button.testConnection'),
  });
  await page.locator('[data-sonner-toast]').first().waitFor({ state: 'detached', timeout: 15000 });
  await testButton.click();
  await page.locator('[data-sonner-toast]').first().waitFor({ state: 'attached' });
  await shot('21-error-invalid-credentials', {
    toast: true,
    notes: [{ id: 'cause', target: toastBox(), place: 'left', gap: 245, dy: 40 }],
  });
  await page.locator('[data-sonner-toast]').first().waitFor({ state: 'detached', timeout: 15000 });
  await page.getByRole('textbox', { name: form('endpoint') }).fill('http://localhost:1');
  await testButton.click();
  await page.locator('[data-sonner-toast]').first().waitFor({ state: 'attached', timeout: 40000 });
  await shot('22-error-endpoint', {
    toast: true,
    notes: [{ id: 'cause', target: toastBox(), place: 'left', gap: 245, dy: 40 }],
  });
  await page
    .getByRole('button', { name: L('common', 'button.close'), exact: true })
    .last()
    .click();
  await pause();

  // 23-28 authentication methods: empty forms, nothing is connected
  await openEmptyProfileForm('AWS');
  await authCombobox().click();
  await shot('23-auth-types', {
    notes: [{ id: 'types', target: page.getByRole('listbox'), place: 'left', gap: 25 }],
  });
  await page.keyboard.press('Escape');
  await pickAuthType('assumeRole');
  await shot('24-auth-assume-role', {
    notes: [{ id: 'type', target: authCombobox(), place: 'left', gap: 50 }],
  });
  await page.getByText('MinIO', { exact: true }).click();
  const minioAuth = [
    ['25-auth-minio-sts', 'minioAssumeRole'],
    ['26-auth-ldap', 'minioLdap'],
    ['27-auth-oidc', 'minioOidc'],
    ['28-auth-certificate', 'minioCert'],
  ];
  for (const [name, type] of minioAuth) {
    await pickAuthType(type);
    await shot(name, { notes: [{ id: 'type', target: authCombobox(), place: 'left', gap: 50 }] });
  }
  await closeModal();
  await pause();

  // 34-36 update: Settings section, then the toast while downloading and when ready (injected events)
  const update = (state, extra = {}) =>
    dispatchEvent('update:state-changed', {
      supported: true,
      state,
      currentVersion: '0.1.0',
      version: '0.2.0',
      releaseUrl: 'https://github.com/TranMinhTruyen/s3-browser/releases/tag/v0.2.0',
      written: 0,
      total: 0,
      ...extra,
    });
  await update('available');
  await page.getByRole('button', { name: L(SETTING, 'title'), exact: true }).click();
  await page.getByText(L(SETTING, 'update.title'), { exact: true }).waitFor();
  await pause();
  await shot('34-settings-update', {
    notes: [{ id: 'update', target: page.getByText(L(SETTING, 'update.title'), { exact: true }), place: 'right' }],
  });
  await page.getByRole('button', { name: L(SETTING, 'button.cancel'), exact: true }).click();
  await pause();
  await update('downloading', { written: 31457280, total: 52428800 });
  await pause(900);
  await shot('35-update-downloading', { toast: true, notes: [{ id: 'toast', target: toastBox(), place: 'right' }] });
  await update('ready');
  await pause(900);
  await shot('36-update-ready', { toast: true, notes: [{ id: 'toast', target: toastBox(), place: 'right' }] });
  await update('idle', { supported: false });
  await pause();

  // 18 deleting the profile (also leaves the app clean for the next language)
  await deleteProfile(true);
  cleanupLang = null;
  await page.close();
}

/** Removes the SQL demo profile (and the SQL tabs the app keeps) of the language in progress; set by runSqlLang. */
let cleanupSql = null;

/** SQL mode shots: profile modal, export, tree, SQL tab, table data and ERD (demo SQLite file), MongoDB documents. */
async function runSqlLang(browser, lang, demoFile) {
  const L = (ns, key) => label(lang, ns, key);
  const NAV = 'pages/sql/sqlNavbar';
  const MODAL = 'pages/sql/modals/dbProfileModal';
  const TAB = 'pages/sql/sqlTab';
  const TS = 'pages/sql/tableStructure';
  const ERD = 'pages/erd/erd';
  const dir = join(outDir, lang, 'images');
  mkdirSync(dir, { recursive: true });

  // The ERD window is a second page of the same browser context (it shares settings with the main page through
  // broadcast events), opened empty first: View ERD in the main window then reaches it as a live request.
  const context = await browser.newContext(pageOptions);
  const page = await context.newPage();
  const erd = await context.newPage();
  const shot = makeShot(page, lang, dir);
  const erdShot = makeShot(erd, lang, dir);
  const pause = (ms = 700) => page.waitForTimeout(ms);
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const button = (scope, namespace, key) => scope.getByRole('button', { name: L(namespace, key), exact: true });
  const profileCard = (name = SQL_PROFILE) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
  const menuItem = key => page.getByRole('menuitem', { name: L(NAV, `contextMenu.${key}`), exact: true });
  const treeRow = name => page.locator('div[class*="_row_"]').filter({ hasText: new RegExp(`^${escape(name)}$`) });
  const editor = () => page.locator('.cm-editor').filter({ visible: true }).first();

  const addTab = button(page, 'common', 'tab.add');

  /** Leaves one new, empty SQL tab (the app restores the tabs of the last run) and deletes the demo profile. */
  async function cleanSql() {
    await page.keyboard.press('Escape');
    await addTab.click();
    const close = button(page, 'common', 'tab.close');
    while ((await close.count()) > 1) {
      await close.first().click();
      // a tab with unsaved text asks first
      await button(page, TAB, 'fileChoice.dontSave')
        .click({ timeout: 1000 })
        .catch(() => {});
    }
    for (const name of [SQL_PROFILE, EXPORT_PROFILE, MONGO_PROFILE]) await deleteSqlProfile(name);
  }

  async function deleteSqlProfile(name) {
    const card = profileCard(name);
    if (!(await card.count())) return;
    await card.click({ button: 'right' });
    await menuItem('delete').waitFor();
    if (await menuItem('disconnect').count()) {
      await menuItem('disconnect').click();
      await pause();
      await card.click({ button: 'right' });
    }
    await menuItem('delete').click();
    await button(page, 'common', 'button.OK').click();
    await card.waitFor({ state: 'detached' });
  }
  cleanupSql = cleanSql;

  await page.goto(url, { waitUntil: 'networkidle' });
  await erd.goto(`${url}/?window=erd`, { waitUntil: 'networkidle' });
  await applyLanguage(page, lang);
  await button(page, SETTING, 'button.cancel').click();
  await page.getByText(L('common', 'appMode.sql'), { exact: true }).first().click();
  await button(page, NAV, 'tooltip.createProfile').waitFor();
  await cleanSql();

  // sql-profile-modal: the list of the 7 database types.
  await button(page, NAV, 'tooltip.createProfile').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: L(MODAL, 'form.label.dbType'), exact: true }).click();
  // the list is a scrolling popover (220 px, the last type is cut): shown in full for the shot only
  const fullList = await page.addStyleTag({
    content:
      '.mantine-Select-options, .mantine-Select-options *, .mantine-Popover-dropdown { max-height: none !important; height: auto !important }',
  });
  await shot('sql-profile-modal', {
    notes: [
      { id: 'type', target: page.getByRole('listbox'), place: 'right', gap: 40, width: 260 },
      { id: 'create', target: button(dialog, MODAL, 'form.button.create'), place: 'right', gap: 40, width: 400 },
    ],
  });
  await fullList.evaluate(style => style.remove());
  await page.getByRole('option', { name: L(MODAL, 'form.dbType.sqlite'), exact: true }).click();
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.name'), exact: true }).fill(SQL_PROFILE);
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.filePath'), exact: true }).fill(demoFile);
  await button(dialog, MODAL, 'form.button.create').click();
  await dialog.waitFor({ state: 'hidden' });

  // sql-export-profile: a profile with a saved password (never connected, so no server is needed)
  const EXPORT_MODAL = 'pages/s3/modals/exportProfileModal';
  const openCreateDbProfile = async (type, name) => {
    await button(page, NAV, 'tooltip.createProfile').click();
    await dialog.getByRole('combobox', { name: L(MODAL, 'form.label.dbType'), exact: true }).click();
    await page.getByRole('option', { name: L(MODAL, `form.dbType.${type}`), exact: true }).click();
    await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.name'), exact: true }).fill(name);
  };
  const createDbProfile = async () => {
    await button(dialog, MODAL, 'form.button.create').click();
    await dialog.waitFor({ state: 'hidden' });
  };
  await openCreateDbProfile('postgresql', EXPORT_PROFILE);
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.host'), exact: true }).fill('db.example.com');
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.username'), exact: true }).fill('report');
  await dialog.getByLabel(L(MODAL, 'form.label.password'), { exact: true }).fill('demo-password');
  await createDbProfile();
  await profileCard(EXPORT_PROFILE).click({ button: 'right' });
  await menuItem('export').click();
  await page.getByLabel(L(EXPORT_MODAL, 'label.includeSecret')).check();
  const passwords = dialog.locator('input[type="password"]');
  await passwords.nth(0).fill('demo-password');
  await passwords.nth(1).fill('demo-password');
  await shot('sql-export-profile', {
    notes: [
      {
        id: 'secret',
        target: page.getByLabel(L(EXPORT_MODAL, 'label.includeSecret')),
        place: 'left',
        gap: 40,
        dy: -30,
        width: 330,
      },
      { id: 'password', target: passwords, place: 'right', width: 250 },
    ],
  });
  await button(dialog, 'common', 'button.cancel').click();
  await dialog.waitFor({ state: 'hidden' });
  await deleteSqlProfile(EXPORT_PROFILE);

  // Connect, open the tree (Tables and Views expanded) and start with an empty SQL tab
  const pid = await profileCard().getAttribute('data-profile-key');
  await profileCard().dblclick();
  const expand = profileCard().getByRole('button', { name: L(NAV, 'tree.expand'), exact: true });
  const collapse = profileCard().getByRole('button', { name: L(NAV, 'tree.collapse'), exact: true });
  await expand.or(collapse).waitFor({ timeout: 30000 });
  if (await expand.isVisible()) await expand.click();
  for (const group of ['tables', 'views'])
    await treeRow(L(NAV, `tree.${group}`))
      .locator('[class*="_chevron_"]')
      .click();
  await treeRow('order_totals').waitFor();
  await pause(1000);
  const treeNames = [L(NAV, 'tree.tables'), 'customers', 'order_items', 'orders'];
  const tree = page
    .locator('div[class*="_row_"]')
    .filter({ hasText: new RegExp(`^(${treeNames.map(escape).join('|')})$`) });
  await shot('sql-workspace', {
    notes: [
      { id: 'profile', target: profileCard(), place: 'right', gap: 90, dy: 90, width: 260 },
      { id: 'tree', target: tree, place: 'right', gap: 70, dy: 60, width: 260 },
      { id: 'newTab', target: addTab, place: 'right', gap: 40, width: 700 },
    ],
  });

  // sql-editor: run a query (Ctrl+E), then start a new condition so the column hints open over the result
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: SQL_PROFILE }).first().click();
  await editor().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText("SELECT o.id, o.total, o.status\nFROM orders o\nWHERE o.status = 'paid'");
  await page.keyboard.press('Control+e');
  const resultRows = page.locator('[data-row]').filter({ visible: true });
  await resultRows.first().waitFor({ timeout: 30000 });
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' AND o.', { delay: 80 });
  const hints = page.locator('.cm-tooltip-autocomplete').filter({ visible: true }).first();
  await hints.waitFor({ timeout: 15000 });
  await shot('sql-editor', {
    notes: [
      {
        id: 'editor',
        target: page.locator('.cm-line > span').filter({ visible: true }),
        place: 'right',
        gap: 60,
        dy: -5,
        width: 800,
      },
      { id: 'hint', target: hints, place: 'right', gap: 40, width: 300 },
      { id: 'result', target: resultRows, place: 'right', gap: 60, width: 330 },
    ],
  });
  await page.keyboard.press('Escape');

  // sql-table-data: a changed cell and a new row, not committed
  await treeRow('orders').dblclick();
  const data = page.getByRole('tabpanel', { name: L(TS, 'tab.data'), exact: true }).filter({ visible: true });
  await data.getByText(L(TS, 'loadedRows').replace('{{total}}', '200')).waitFor({ timeout: 30000 });
  const cell = (row, col) => data.locator(`[data-row="${row}"] [data-col="${col}"]`);
  const edit = async (row, col, value) => {
    await cell(row, col).dblclick();
    const input = data.locator('[data-editing] input');
    await input.fill(value);
    await input.press('Enter');
  };
  await edit(1, 3, 'shipped');
  await button(data, TS, 'edit.addRow').click();
  await page.keyboard.press('Escape');
  for (const [col, value] of [
    [0, '201'],
    [1, '12'],
    [2, '149.9'],
    [3, 'pending'],
  ])
    await edit(0, col, value);
  await data.getByText(L(TS, 'edit.changedRows').replace('{{total}}', '2'), { exact: true }).waitFor();
  // the toolbar (Refresh ... Commit, Rollback, Changed rows): the nearest ancestor holding all its buttons
  const toolbar = button(data, TS, 'edit.refresh').locator('xpath=ancestor::*[count(.//button) >= 5][1]');
  await shot('sql-table-data', {
    notes: [
      {
        id: 'edited',
        target: data.locator('[data-row="0"]').or(cell(2, 3)),
        place: 'right',
        gap: 70,
        dy: 200,
        width: 260,
      },
      { id: 'commit', target: toolbar, place: 'bottom', gap: 30, dx: 335, width: 320 },
    ],
  });
  await button(data, TS, 'edit.rollback').click();

  // sql-erd: View ERD on the schema opens the diagram in the ERD window
  await page.locator(`[data-profile-key="${pid}"][data-schema="main"]`).click({ button: 'right' });
  await menuItem('viewErd').click();
  const nodes = erd.locator('.react-flow__node');
  await nodes.nth(2).waitFor({ timeout: 30000 });
  await erd.locator('button.ds-row', { hasText: /^orders$/ }).click();
  await erd.getByRole('button', { name: L(ERD, 'erd.fitView'), exact: true }).click();
  await erd.waitForTimeout(1500);
  await erdShot('sql-erd', {
    notes: [
      { id: 'diagram', target: nodes, place: 'bottom', gap: 60, width: 300 },
      { id: 'list', target: erd.locator('button.ds-row'), place: 'right', gap: 60, width: 260 },
      {
        id: 'properties',
        target: erd.getByText(L(ERD, 'erd.schema'), { exact: true }).locator('xpath=../..'),
        place: 'left',
        gap: 60,
        width: 260,
      },
    ],
  });

  // sql-mongo-expanded: the documents of a collection in the Tree view, after "Expand all"
  await cleanSql(); // only the MongoDB profile in the list and no SQL tab left
  execFileSync('docker', ['exec', MONGO_CONTAINER, 'mongosh', '--quiet', '--eval', MONGO_SEED]);
  await openCreateDbProfile('mongodb', MONGO_PROFILE);
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.host'), exact: true }).fill('localhost');
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.port'), exact: true }).fill(MONGO_PORT);
  await dialog.getByRole('textbox', { name: L(MODAL, 'form.label.database'), exact: true }).fill(MONGO_DB);
  await createDbProfile();
  // connect and open the tree; the database of the profile opens by itself
  await profileCard(MONGO_PROFILE).dblclick();
  await button(dialog, 'common', 'button.connect').click(); // saved without a password: the window asks, left empty
  const mongoCard = profileCard(MONGO_PROFILE);
  const mongoExpand = mongoCard.getByRole('button', { name: L(NAV, 'tree.expand'), exact: true });
  await mongoExpand
    .or(mongoCard.getByRole('button', { name: L(NAV, 'tree.collapse'), exact: true }))
    .waitFor({ timeout: 30000 });
  if (await mongoExpand.isVisible()) await mongoExpand.click();
  await treeRow(L(NAV, 'tree.collections'))
    .locator('[class*="_chevron_"]')
    .click();
  await treeRow('reviews').dblclick();
  await data.locator('[data-mongo-view]').waitFor({ timeout: 30000 });
  await data.locator('[data-mongo-switch]').getByText(L(TS, 'mongo.view.tree'), { exact: true }).click();
  const expandAll = button(data, TS, 'mongo.expandAll');
  await expandAll.click();
  const nested = data.locator('[role="treeitem"][data-doc="0"][data-path="author.city"]');
  await nested.waitFor();
  await shot('sql-mongo-expanded', {
    notes: [
      { id: 'expandAll', target: expandAll, place: 'top', gap: 60, width: 330 },
      { id: 'nested', target: nested, place: 'bottom', gap: 50, width: 420 },
    ],
  });

  await cleanSql();
  cleanupSql = null;
  await context.close();
}

// At the drive root, not in the user's temp folder: the demo file path shows on the profile card.
const tempDir = join(parse(tmpdir()).root, 's3browser-shots');
mkdirSync(tempDir, { recursive: true });
const bigFilePath = join(tempDir, BIG_FILE);
const demoFile = join(tempDir, 'shop.sqlite');
if (RUN_S3) await createBigFile(bigFilePath);
if (RUN_SQL) createDemoDb(demoFile);
const browser = await chromium.launch();
const failed = [];
try {
  // A run that fails is reported at the end and does not stop the others; rerun it with SHOTS_LANGS=<lang>.
  const runs = [
    ...(RUN_S3 ? langs.map(lang => ['S3', lang, () => runLang(browser, lang, bigFilePath)]) : []),
    ...(RUN_SQL ? langs.map(lang => ['SQL', lang, () => runSqlLang(browser, lang, demoFile)]) : []),
  ];
  for (const [part, lang, run] of runs) {
    try {
      await run();
    } catch (error) {
      const where = error.stack.split('\n').find(line => line.includes('shots.mjs:'));
      console.error(`[fail] ${part} ${lang}: ${error.message.split('\n')[0]} (${where?.trim()})`);
      failed.push(`${part} ${lang}`);
      // Best effort: leave no demo bucket or profile behind
      await cleanupLang?.().catch(() => {});
      cleanupLang = null;
      await cleanupSql?.().catch(() => {});
      cleanupSql = null;
      await Promise.all(
        browser
          .contexts()
          .flatMap(context => context.pages())
          .map(page => page.close())
      );
    }
  }
} finally {
  await browser.close();
  rmSync(tempDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
if (failed.length) {
  console.error(`Failed runs: ${failed.join(', ')}`);
  process.exitCode = 1;
}
