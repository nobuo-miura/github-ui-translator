// 翻訳の協力者（languages.json の contributors）の検査。scripts/validate.mjs から使う。
// オプション画面はユーザー名からプロフィールへのリンクを作り、READMEの協力者の表は手で書くため、
// ユーザー名の形式と、READMEにプロフィールへのリンクがあることを確かめる

// GitHubのユーザー名の形式（英数字とハイフン、39文字以内、ハイフンは先頭・末尾・連続に使えない）
export const GITHUB_LOGIN_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/**
 * languages.json の1言語分の contributors の形式を検査する（READMEは見ない）。
 * @param {{ code: string, contributors?: unknown }} language
 * @returns {string[]} エラーメッセージ（問題がなければ空）
 */
export function contributorErrors(language) {
  if (language.contributors === undefined) return [];
  const label = `languages.json: contributors of ${language.code}`;
  if (!Array.isArray(language.contributors)) return [`${label} must be an array of GitHub usernames`];
  const errors = [];
  const seen = new Set();
  for (const login of language.contributors) {
    if (typeof login !== 'string' || !GITHUB_LOGIN_PATTERN.test(login)) {
      errors.push(`${label}: invalid GitHub username: ${JSON.stringify(login)}`);
      continue;
    }
    // GitHubのユーザー名は大文字・小文字を区別しない
    if (seen.has(login.toLowerCase())) errors.push(`${label}: duplicate GitHub username: ${login}`);
    seen.add(login.toLowerCase());
  }
  return errors;
}

// 表示されない部分（HTMLのコメント、コードブロック、インラインコード）。ここにあるURLはリンクにならない
const HIDDEN_PARTS = [/<!--[\s\S]*?-->/g, /^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1/gm, /`[^`\n]*`/g];

/**
 * READMEに、そのユーザーのプロフィールへのリンクがあるかを返す。
 * 次のどちらかで、リンク先の値全体がプロフィールのURL（末尾の / は許す）であるものだけを数える。
 * - HTMLの <a> 要素の href 属性（data-href 等のほかの属性は数えない）
 * - Markdownのリンク [文字](URL)。リンクの中身に画像 [![alt](画像)](URL) を置いてもよい。
 *   画像の記法 ![alt](URL) そのものはリンクではないので数えない
 * 別の名前への前方一致、リポジトリ等の下位のURL、アバター画像のURL、表示されない部分は数えない。
 * @param {string} text READMEの内容
 * @param {string} login GitHubのユーザー名
 * @returns {boolean}
 */
export function hasProfileLink(text, login) {
  // 形式を確かめた名前だけを正規表現に埋め込む
  if (!GITHUB_LOGIN_PATTERN.test(login)) return false;
  const visible = HIDDEN_PARTS.reduce((result, pattern) => result.replace(pattern, ''), text);
  const url = `https://github\\.com/${login}/?`;
  const htmlLink = `<a\\s(?:[^>]*\\s)?href=(["'])${url}\\1`;
  const markdownLink = `(?<!!)\\[(?:[^\\[\\]]*|!\\[[^\\[\\]]*\\]\\([^()\\s]*\\))\\]\\(${url}\\)`;
  return new RegExp(`${htmlLink}|${markdownLink}`, 'i').test(visible);
}
