// テストヘルパー自体が、ページ内の非同期な未捕捉例外を検出できることの確認
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage } from './helpers.mjs';

const URL = 'https://github.com/octo/repo';

describe('loadPageの未捕捉例外の検出', () => {
  for (const [name, source] of [
    ['setTimeout', 'setTimeout(() => { throw new Error("boom"); }, 0);'],
    ['requestAnimationFrame', 'requestAnimationFrame(() => { throw new Error("boom"); });'],
    [
      'MutationObserver',
      'new MutationObserver(() => { throw new Error("boom"); }).observe(document.body, { childList: true });' +
        'document.body.append("x");'
    ]
  ]) {
    it(`${name}のコールバック内の例外でsettle()が失敗する`, async () => {
      const page = await loadPage({ url: URL, body: '' });
      page.window.eval(source);
      await assert.rejects(page.settle(), /Unhandled exception in page: boom/);
      page.exceptions.length = 0;
      page.close();
    });
  }

  it('settle()を呼ばなくてもclose()で例外を検出する', async () => {
    const page = await loadPage({ url: URL, body: '' });
    page.window.eval('setTimeout(() => { throw new Error("boom"); }, 0);');
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.throws(() => page.close(), /Unhandled exception in page: boom/);
  });

  it('console.errorは例外として扱わずconsoleErrorsに記録する', async () => {
    const page = await loadPage({ url: URL, body: '' });
    page.window.eval('console.error("expected");');
    await page.settle();
    assert.equal(page.consoleErrors.length, 1);
    page.close();
  });
});

describe('長いセレクターの評価', () => {
  let page;
  // 失敗したときも閉じる。開いたままだとプロセスが終わらない
  afterEach(() => page?.close());

  // 長いセレクターだけが、分けて評価する経路を通る。どの要素にも一致しない分を足して長くする
  const pad = Array.from({ length: 100 }, (_, i) => `[data-never-used="${i}"] > span`).join(', ');
  const BODY = `<header id="top" class="a b" role="banner"><nav data-x="1 > 2"><a class="b" href="/x(y)">x</a><button disabled>b</button></nav></header>
    <main class="Foo-module__bar__x"><p><span class="a"><b id="deep" aria-label="] c">y</b></span></p><svg><linearGradient class="g"></linearGradient></svg></main>
    <i class="a日本 w:x" id="b日本" data-値="1" title="日本 [x"></i>
    <div class="c, c,b p( p) s[ q&quot;" title="x\\,y"></div><u id="x "></u>`;

  for (const selector of [
    'a', 'A', 'linearGradient', '*', '#top', '.a.b', 'header.a#top', '[disabled]', '[data-x="1 > 2"]', "a[href='/x(y)']", '[aria-label="] c"]', '[ role = "banner" ]',
    'header a', 'nav > button', 'a + button', 'a ~ button', 'main b', ':is(a, b)', 'nav :is(.b, [disabled])', ':not(.a)', 'span:not(:is(.b, #x))', '[class*="Foo-module"]:not([id])',
    'p:has(> span b)', 'header:has(a[href="/x(y)"]) button', ':first-child', 'button:disabled', '.a:not([data-x=")"]) b', '.\\61', '.w\\:x',
    '.c\\,', '.c\\,b', '#x\\ ', '.p\\(', '.p\\)', '.s\\[', '.q\\"', 'div:not(.c\\,x)', '[title="x\\\\,y"]',
    '.a日本', '#b日本', '[data-値]', 'i.a日本[title]', '[title="日本 [x"]', 'main ~ [data-値="1"]'
  ]) {
    it(`${selector} の判定は、短いセレクターとして評価したときと同じ`, async () => {
      page = await loadPage({ url: URL, body: BODY });
      const long = `${pad}, ${selector}`;
      const elements = [...page.document.querySelectorAll('*')];
      // 要素そのものを比べると、別の要素でも中身が同じなら等しいとみなされるので、何番目の要素かで比べる
      const indexes = (list) => [...list].map((el) => elements.indexOf(el));
      const matched = indexes(elements.filter((el) => el.matches(selector)));
      assert.ok(matched.length > 0);
      assert.deepEqual(indexes(elements.filter((el) => el.matches(long))), matched);
      assert.deepEqual(indexes(elements.map((el) => el.closest(long))), indexes(elements.map((el) => el.closest(selector))));
      assert.deepEqual(indexes(page.document.querySelectorAll(long)), matched);
    });
  }

  for (const selector of ['nosuch:unknown', 'nosuch[', 'nosuch >', '#never..x', 'a, , b', 'a,', ', a']) {
    it(`構文の誤り（${selector}）は、どの要素にも一致しなくても、短いセレクターと同じくエラーにする`, async () => {
      page = await loadPage({ url: URL, body: BODY });
      const el = page.document.querySelector('#deep');
      for (const text of [selector, `${pad}, ${selector}`, `${selector}, ${pad}`]) {
        // 誤りのあるセレクターは、2回目以降もエラーにする
        for (const evaluate of [() => el.matches(text), () => el.closest(text), () => page.document.querySelectorAll(text), () => el.querySelectorAll(text), () => el.matches(text)]) {
          assert.throws(evaluate, { name: 'SyntaxError' }, text);
        }
      }
    });
  }
});
