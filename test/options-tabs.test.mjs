// オプションページのタブ（自分の訳・翻訳しないページ・辞書の情報）のテスト
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadOptions } from './helpers.mjs';

describe('オプションページのタブ', () => {
  let options;
  afterEach(() => options?.close());

  const $ = (selector) => options.document.querySelector(selector);
  // 表示中のパネルのidと、選択中のタブ
  const state = () => ({
    panels: [...options.document.querySelectorAll('[role="tabpanel"]')].filter((panel) => !panel.hidden).map((panel) => panel.id),
    selected: [...options.document.querySelectorAll('[role="tab"]')].filter((tab) => tab.getAttribute('aria-selected') === 'true').map((tab) => tab.id)
  });
  const key = (target, name) => target.dispatchEvent(new options.window.KeyboardEvent('keydown', { key: name, bubbles: true }));

  it('最初は「自分の訳」のタブだけを表示する', async () => {
    options = await loadOptions();
    assert.deepEqual(state(), { panels: ['panel-translations'], selected: ['tab-translations'] });
    assert.equal($('#tab-translations').tabIndex, 0);
    assert.equal($('#tab-exclusions').tabIndex, -1);
  });

  it('タブをクリックするとパネルを切り替え、URLのハッシュに残す', async () => {
    options = await loadOptions();
    $('#tab-exclusions').click();
    assert.deepEqual(state(), { panels: ['panel-exclusions'], selected: ['tab-exclusions'] });
    assert.equal(options.window.location.hash, '#exclusions');
  });

  it('URLのハッシュで指定したタブを開く', async () => {
    options = await loadOptions({ hash: '#dictionaries' });
    assert.deepEqual(state(), { panels: ['panel-dictionaries'], selected: ['tab-dictionaries'] });
  });

  it('知らないハッシュでは「自分の訳」のタブを開く', async () => {
    options = await loadOptions({ hash: '#unknown' });
    assert.deepEqual(state(), { panels: ['panel-translations'], selected: ['tab-translations'] });
  });

  it('矢印キー・Home・Endでタブを移り、フォーカスも移す', async () => {
    options = await loadOptions();
    key($('#tab-translations'), 'ArrowRight');
    assert.deepEqual(state().selected, ['tab-exclusions']);
    assert.equal(options.document.activeElement, $('#tab-exclusions'));
    key($('#tab-exclusions'), 'End');
    assert.deepEqual(state().selected, ['tab-dictionaries']);
    key($('#tab-dictionaries'), 'ArrowRight');
    assert.deepEqual(state().selected, ['tab-translations']);
    key($('#tab-translations'), 'ArrowLeft');
    assert.deepEqual(state().selected, ['tab-dictionaries']);
    key($('#tab-dictionaries'), 'Home');
    assert.deepEqual(state(), { panels: ['panel-translations'], selected: ['tab-translations'] });
  });

  it('フォーカスできる要素がないパネルにも入れるよう、パネル自体をTabキーで選べるようにする', async () => {
    options = await loadOptions();
    for (const panel of options.document.querySelectorAll('[role="tabpanel"]')) assert.equal(panel.tabIndex, 0, panel.id);
  });

  it('タブの名前を、各セクションの見出しと同じ文言にする', async () => {
    options = await loadOptions();
    assert.equal($('#tab-translations').textContent, 'userDictionaryHeading');
    assert.equal($('#tab-exclusions').textContent, 'exclusionsHeading');
    assert.equal($('#tab-dictionaries').textContent, 'dictionaryInfoHeading');
  });
});
