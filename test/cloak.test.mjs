// 最初の翻訳が終わるまでページを見えなくする処理（cloak.js・cloak.css・content.js）のテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, loadPopup, readRepoFile } from './helpers.mjs';

const ATTRIBUTE = 'data-github-ui-translator-cloak';
const URL = 'https://github.com/octo/repo';
const DICT = { Code: 'コード' };
const BODY = '<nav><a id="a" href="/octo/repo">Code</a></nav>';

describe('翻訳前の表示を隠す', () => {
  let page;
  afterEach(() => page?.close());

  const load = (options) => loadPage({ url: URL, dict: DICT, body: BODY, cloak: {}, ...options });
  const isHidden = () => page.document.documentElement.hasAttribute(ATTRIBUTE);

  it('翻訳する前に隠し、翻訳が終わってから表示する', async () => {
    page = await load();
    assert.deepEqual(page.cloakChanges, [{ hidden: true, text: 'Code' }, { hidden: false, text: 'コード' }]);
  });

  for (const [name, options] of [
    ['翻訳をオフにしているとき', { settings: { enabled: false } }],
    ['除外したページ', { settings: { 'exclude:page:/octo/repo': { at: '2026-01-01T00:00:00.000Z' } } }],
    ['除外したリポジトリ', { settings: { 'exclude:repo:octo/repo': { at: '2026-01-01T00:00:00.000Z' } } }],
    ['対応する辞書のない言語', { uiLanguage: 'en' }]
  ]) {
    it(`${name}は隠さず、翻訳もしない`, async () => {
      page = await load(options);
      assert.deepEqual(page.cloakChanges, []);
      assert.equal(page.text('#a'), 'Code');
    });
  }

  it('ポップアップでオフにしていたら、隠さずに翻訳する', async () => {
    page = await load({ settings: { hideUntilTranslated: false } });
    assert.deepEqual(page.cloakChanges, []);
    assert.equal(page.text('#a'), 'コード');
  });

  it('ポップアップで切り替えても、開いているタブは再読み込みしない', async () => {
    page = await load();
    page.fireStorageChange({ hideUntilTranslated: { newValue: false } });
    await page.settle();
    assert.equal(page.reloads, 0);
  });

  it('すでに画面が描画されていたら、隠さずに翻訳する', async () => {
    page = await load({ cloak: { painted: true } });
    assert.deepEqual(page.cloakChanges, []);
    assert.equal(page.text('#a'), 'コード');
  });

  it('設定を読み込めなかったら、隠さずに翻訳する', async () => {
    page = await load({ failAllItemReads: 1 });
    assert.deepEqual(page.cloakChanges, []);
    assert.equal(page.text('#a'), 'コード');
  });

  it('辞書を読み込めなくても、英語のまま表示する', async () => {
    page = await load({ settings: { language: 'ja' }, fetchImpl: async () => ({ ok: false, status: 404 }) });
    assert.deepEqual(page.cloakChanges.map(({ hidden }) => hidden), [true, false]);
    assert.equal(page.text('#a'), 'Code');
  });

  it('時間切れで表示に戻ったら、属性も外す', async () => {
    // 辞書の読み込みが終わらない状態
    page = await load({ settings: { language: 'ja' }, fetchImpl: () => new Promise(() => {}) });
    const end = (animationName) => {
      const event = new page.window.Event('animationend', { bubbles: true });
      event.animationName = animationName;
      page.document.body.dispatchEvent(event);
    };
    end('other');
    assert.equal(isHidden(), true);
    end(readRepoFile('cloak.css').match(/@keyframes ([\w-]+)/)[1]);
    assert.equal(isHidden(), false);
  });

  // 翻訳が終わらず、隠したままのページを開く。jsdomはcloak.cssを読み込まないので、opacityは直接指定する
  async function loadHidden({ opacity = '0' } = {}) {
    page = await load({ settings: { language: 'ja' }, fetchImpl: () => new Promise(() => {}) });
    page.document.body.style.opacity = opacity;
  }
  function show() {
    page.window.GitHubUITranslatorCloak.reveal();
    page.document.body.style.opacity = '';
  }
  // jsdomではisTrustedがtrueのイベントを作れないので、登録されたリスナーに直接渡す。止めたらtrueを返す
  function fire(type, init = {}) {
    const calls = [];
    page.cloakListeners[type]({
      isTrusted: true,
      ...init,
      preventDefault: () => calls.push('preventDefault'),
      stopImmediatePropagation: () => calls.push('stopImmediatePropagation')
    });
    if (calls.length === 0) return false;
    assert.deepEqual(calls, ['preventDefault', 'stopImmediatePropagation']);
    return true;
  }
  const MOUSE = { pointerId: 1, detail: 1 };
  const KEYBOARD = { pointerId: -1, detail: 0 };

  for (const type of ['click', 'auxclick']) {
    it(`隠している間は、見えないリンクやボタンを押せない（${type}）`, async () => {
      await loadHidden();
      fire('pointerdown', MOUSE);
      assert.equal(fire(type, MOUSE), true);
    });

    it(`隠している間に押し始めたら、表示後に離しても押したことにならない（${type}）`, async () => {
      await loadHidden();
      fire('pointerdown', MOUSE);
      show();
      assert.equal(fire(type, MOUSE), true);
      // 表示後に押し直せば、ふつうに押せる
      fire('pointerdown', MOUSE);
      assert.equal(fire(type, MOUSE), false);
    });
  }

  it('隠している間に押し始めたポインターとは別の、表示後のタッチは止めない', async () => {
    await loadHidden();
    fire('pointerdown', { pointerId: 2 });
    show();
    fire('pointerdown', { pointerId: 3 });
    assert.equal(fire('click', { pointerId: 3, detail: 1 }), false);
    assert.equal(fire('click', { pointerId: 2, detail: 1 }), true);
  });

  // キーのイベントを届け、その処理の中で起きるクリックを止めたらtrueを返す。次の操作までに処理を終える
  const KEY = { Space: { key: ' ', code: 'Space' }, Enter: { key: 'Enter', code: 'Enter' }, Shift: { key: 'Shift', code: 'ShiftLeft' } };
  async function press(type, name, init = {}) {
    fire(type, { type, ...KEY[name], ...init });
    const blocked = fire('click', KEYBOARD);
    await page.settle();
    return blocked;
  }

  it('隠している間は、キーボードでも押せない', async () => {
    await loadHidden();
    assert.equal(await press('keydown', 'Enter'), true);
  });

  for (const between of [null, 'Shift']) {
    const name = between ? `間に${between}を押して離しても、` : '';
    it(`隠している間に押し始めたSpaceは、${name}表示後に離したときに押したことにならない`, async () => {
      await loadHidden();
      await press('keydown', 'Space');
      show();
      if (between) for (const type of ['keydown', 'keyup']) await press(type, between);
      assert.equal(await press('keydown', 'Space', { repeat: true }), true);
      assert.equal(await press('keyup', 'Space'), true);
      // 表示後に押し直せば、ふつうに押せる
      await press('keydown', 'Space');
      assert.equal(await press('keyup', 'Space'), false);
    });

    it(`隠している間に押し始めたEnterは、${name}押し続けても押したことにならない`, async () => {
      await loadHidden();
      await press('keydown', 'Enter');
      show();
      if (between) for (const type of ['keydown', 'keyup']) await press(type, between);
      assert.equal(await press('keydown', 'Enter', { repeat: true }), true);
      // Chromeでは、ボタンのクリックがkeydownの処理が終わってから起きる
      assert.equal(fire('click', KEYBOARD), true);
      assert.equal(await press('keydown', 'Enter'), false);
    });
  }

  it('隠している間に押し始めたSpaceを押したままでも、表示後に押したEnterは止めない', async () => {
    await loadHidden();
    await press('keydown', 'Space');
    show();
    assert.equal(await press('keydown', 'Enter'), false);
    await press('keyup', 'Enter');
    assert.equal(await press('keyup', 'Space'), true);
    // 離したあとは、キーを使わないクリックを止めない
    assert.equal(fire('click', KEYBOARD), false);
  });

  it('押したまま別のウィンドウへ移ってkeyupが届かなくても、キーを使わないクリックは止めない', async () => {
    await loadHidden();
    await press('keydown', 'Enter');
    show();
    fire('blur');
    // 読み上げソフトなどによるクリックは、キーボードと同じくdetailが0になる
    assert.equal(fire('click', KEYBOARD), false);
  });

  it('GitHubのスクリプトが作ったイベントでは、押し始めの記録を変えない', async () => {
    await loadHidden();
    fire('pointerdown', MOUSE);
    await press('keydown', 'Space');
    show();
    fire('pointerdown', { ...MOUSE, isTrusted: false });
    assert.equal(fire('click', MOUSE), true);
    fire('keydown', { type: 'keydown', ...KEY.Space, isTrusted: false });
    assert.equal(await press('keyup', 'Space'), true);
  });

  it('押し始めを記録していなくても、隠している間のクリックは止める', async () => {
    await loadHidden();
    assert.equal(fire('click', MOUSE), true);
    assert.equal(fire('click', KEYBOARD), true);
    show();
    assert.equal(fire('click', MOUSE), false);
    assert.equal(fire('click', KEYBOARD), false);
  });

  it('隠している間の文字の入力は止めない', async () => {
    await loadHidden();
    for (const key of ['a', ' ', 'Enter']) {
      for (const type of ['keydown', 'keyup']) assert.equal(fire(type, { type, key }), false);
    }
  });

  it('属性が残っていても、実際に見えていれば押せる', async () => {
    await loadHidden({ opacity: '1' });
    assert.equal(isHidden(), true);
    fire('pointerdown', MOUSE);
    assert.equal(fire('click', MOUSE), false);
  });

  it('GitHubのスクリプトによるクリックは止めない', async () => {
    await loadHidden();
    assert.equal(fire('click', { ...MOUSE, isTrusted: false }), false);
  });

  it('設定を読み込む前に翻訳が終わったら、あとから隠さない', async () => {
    page = await load({ cloak: undefined });
    page.window.performance.getEntriesByType = () => [];
    const held = page.holdAllItemReads();
    page.window.eval(readRepoFile('cloak.js'));
    page.window.GitHubUITranslatorCloak.reveal();
    held.forEach((respond) => respond());
    await page.settle();
    assert.equal(isHidden(), false);
  });
});

describe('*.ghe.com で翻訳前の表示を隠す', () => {
  let page;
  afterEach(() => page?.close());

  const load = (options) => loadPage({ url: 'https://octo.ghe.com/octo/repo', dict: DICT, body: BODY, cloak: {}, ...options });

  it('権限を確認して翻訳が終わってから表示する', async () => {
    page = await load();
    await page.settle();
    assert.deepEqual(page.cloakChanges, [{ hidden: true, text: 'Code' }, { hidden: false, text: 'コード' }]);
  });

  it('権限がなければ、英語のまま表示する', async () => {
    page = await load({ settings: { language: 'ja' }, onRuntimeMessage: async () => ({ allowed: false }) });
    await page.settle();
    assert.deepEqual(page.cloakChanges, [{ hidden: true, text: 'Code' }, { hidden: false, text: 'Code' }]);
  });

  it('除外はホストごとに判定する', async () => {
    const at = '2026-01-01T00:00:00.000Z';
    page = await load({ settings: { 'exclude@octo.ghe.com:repo:octo/repo': { at } } });
    assert.deepEqual(page.cloakChanges, []);
    page.close();
    page = await load({ settings: { 'exclude:repo:octo/repo': { at } } });
    assert.equal(page.cloakChanges[0]?.hidden, true);
  });

  it('content.jsが翻訳しないホストでは隠さない', async () => {
    page = await load({ url: 'https://octo.ghe.com:8443/octo/repo' });
    assert.deepEqual(page.cloakChanges, []);
  });
});

describe('ポップアップの「英語のちらつきを軽減」の設定', () => {
  let popup;
  afterEach(() => popup?.close());

  it('既定でオンになっており、切り替えると保存する', async () => {
    popup = await loadPopup();
    const toggle = popup.document.querySelector('#hide-until-translated-toggle');
    assert.equal(toggle.checked, true);
    toggle.click();
    toggle.click();
    assert.deepEqual(popup.storageCalls, [
      { method: 'set', items: { hideUntilTranslated: false } },
      { method: 'set', items: { hideUntilTranslated: true } }
    ]);
  });

  it('オフにした設定を表示する', async () => {
    popup = await loadPopup({ settings: { hideUntilTranslated: false } });
    assert.equal(popup.document.querySelector('#hide-until-translated-toggle').checked, false);
  });
});

describe('翻訳前の表示を隠すための登録', () => {
  const manifest = JSON.parse(readRepoFile('manifest.json'));
  const entry = manifest.content_scripts.find(({ js }) => js.includes('cloak.js'));

  it('ページの読み込み開始時に、shared.jsのあとで実行する', () => {
    assert.equal(entry.run_at, 'document_start');
    assert.deepEqual(entry.js, ['shared.js', 'cloak.js']);
    assert.deepEqual(entry.css, ['cloak.css']);
  });

  it('スクリプトが止まっても表示に戻るよう、アニメーションの間だけ隠す', () => {
    const css = readRepoFile('cloak.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = css.match(/html\[([^\]]+)\] > body \{([^}]*)\}/);
    assert.equal(rule[1], ATTRIBUTE);
    assert.match(rule[2], /^\s*animation: github-ui-translator-cloak \d+ms linear 1 !important;\s*$/);
  });

  it('manifest.jsonに登録したファイルを、すべて配布用のzipに入れる', () => {
    const files = readRepoFile('build.sh').match(/files=\(([\s\S]*?)\n\)/)[1].split(/\s+/);
    for (const { js = [], css = [] } of manifest.content_scripts) {
      for (const file of [...js, ...css]) assert.ok(files.includes(file), file);
    }
  });
});
